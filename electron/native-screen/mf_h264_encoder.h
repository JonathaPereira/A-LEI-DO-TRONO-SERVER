#pragma once

#include <avrt.h>
#include <strmif.h>
#include <codecapi.h>
#include <d3d11.h>
#include <d3d11_4.h>
#include <dxgi.h>
#include <mfapi.h>
#include <mferror.h>
#include <mfidl.h>
#include <mftransform.h>
#include <oleauto.h>
#include <wrl/client.h>

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdint>
#include <deque>
#include <functional>
#include <mutex>
#include <string>
#include <thread>
#include <utility>
#include <vector>

#include "json_io.h"

namespace mn_screen {

using Microsoft::WRL::ComPtr;

struct EncodedPacket {
  const uint8_t* data = nullptr;
  size_t size = 0;
  int64_t timestampHns = 0;
  bool isKeyFrame = false;
  double encodeMs = 0.0;
};

struct EncoderConfig {
  uint32_t width = 1920;
  uint32_t height = 1080;
  uint32_t fps = 60;
  uint32_t bitrateBps = 8000000;
};

inline std::vector<std::string> probeHardwareH264Encoders() {
  std::vector<std::string> names;
  MFT_REGISTER_TYPE_INFO outputType = {MFMediaType_Video, MFVideoFormat_H264};
  IMFActivate** activates = nullptr;
  UINT32 count = 0;
  HRESULT hr = MFTEnumEx(
      MFT_CATEGORY_VIDEO_ENCODER,
      MFT_ENUM_FLAG_HARDWARE | MFT_ENUM_FLAG_ASYNCMFT | MFT_ENUM_FLAG_SORTANDFILTER,
      nullptr,
      &outputType,
      &activates,
      &count);
  if (FAILED(hr) || !activates) return names;

  for (UINT32 i = 0; i < count; ++i) {
    WCHAR* friendly = nullptr;
    UINT32 len = 0;
    if (SUCCEEDED(activates[i]->GetAllocatedString(MFT_FRIENDLY_NAME_Attribute, &friendly, &len)) &&
        friendly) {
      names.push_back(wideToUtf8(std::wstring(friendly, len)));
      CoTaskMemFree(friendly);
    }
    activates[i]->Release();
  }
  CoTaskMemFree(activates);
  return names;
}

class HardwareH264Encoder {
 public:
  using PacketCallback = std::function<void(const EncodedPacket&)>;

  ~HardwareH264Encoder() { shutdown(); }

  bool initialize(
      ID3D11Device* device,
      ID3D11DeviceContext* context,
      const EncoderConfig& cfg,
      PacketCallback callback,
      std::string& errorOut) {
    if (!device || !context) {
      errorOut = "Dispositivo D3D11 inválido.";
      return false;
    }
    device_ = device;
    context_ = context;
    config_ = cfg;
    callback_ = std::move(callback);

    // Enable D3D11 multithread protection (required when sharing device with WGC + MFT).
    ComPtr<ID3D11Multithread> mt;
    if (SUCCEEDED(device_.As(&mt)) && mt) {
      mt->SetMultithreadProtected(TRUE);
    }

    if (!initVideoProcessor(errorOut)) return false;
    if (!initHardwareMft(errorOut)) return false;

    running_.store(true);
    eventThread_ = std::thread([this]() { runEventLoop(); });
    return true;
  }

  bool encodeBgraTexture(ID3D11Texture2D* bgraTexture, int64_t timestampHns) {
    if (!running_.load() || !bgraTexture) return false;
    std::lock_guard<std::mutex> encodeLock(encodeMutex_);
    if (!running_.load()) return false;

    // Deadline-accumulator frame pacer: hits exact targetFps on 60/144/165/240Hz monitors
    // without locking 144Hz monitors to 48 FPS (144 / 3), and tolerates ~4ms DWM jitter on 60Hz.
    const int64_t targetIntervalHns = 10000000LL / static_cast<int64_t>(config_.fps);
    const int64_t earlyToleranceHns = targetIntervalHns / 4;
    if (nextFrameDeadlineHns_ == 0) {
      nextFrameDeadlineHns_ = timestampHns;
    }
    if (timestampHns + earlyToleranceHns < nextFrameDeadlineHns_) {
      return true;
    }
    nextFrameDeadlineHns_ += targetIntervalHns;
    if (timestampHns - nextFrameDeadlineHns_ > targetIntervalHns * 2) {
      nextFrameDeadlineHns_ = timestampHns + targetIntervalHns;
    }

    const size_t slot = poolCursor_++ % kNv12PoolSize;
    ID3D11Texture2D* nv12 = nv12Pool_[slot].Get();
    ID3D11VideoProcessorOutputView* outView = nv12Views_[slot].Get();
    if (!nv12 || !outView) return false;

    {
      D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC inViewDesc = {};
      inViewDesc.ViewDimension = D3D11_VPIV_DIMENSION_TEXTURE2D;
      ComPtr<ID3D11VideoProcessorInputView> inView;
      if (FAILED(videoDevice_->CreateVideoProcessorInputView(
              bgraTexture, vpEnum_.Get(), &inViewDesc, &inView))) {
        return false;
      }

      D3D11_TEXTURE2D_DESC srcDesc = {};
      bgraTexture->GetDesc(&srcDesc);
      RECT srcRect = {0, 0, static_cast<LONG>(srcDesc.Width), static_cast<LONG>(srcDesc.Height)};
      RECT dstRect = {0, 0, static_cast<LONG>(config_.width), static_cast<LONG>(config_.height)};
      videoContext_->VideoProcessorSetStreamSourceRect(vp_.Get(), 0, TRUE, &srcRect);
      videoContext_->VideoProcessorSetStreamDestRect(vp_.Get(), 0, TRUE, &dstRect);
      videoContext_->VideoProcessorSetOutputTargetRect(vp_.Get(), TRUE, &dstRect);

      D3D11_VIDEO_PROCESSOR_STREAM stream = {};
      stream.Enable = TRUE;
      stream.pInputSurface = inView.Get();

      if (FAILED(videoContext_->VideoProcessorBlt(vp_.Get(), outView, 0, 1, &stream))) {
        return false;
      }
      // Submit GPU BGRA->NV12 work immediately so NVENC/AMF does not wait on deferred D3D11 batching.
      context_->Flush();
    }

    if (!submitNv12Slot(nv12, timestampHns, targetIntervalHns)) return false;
    lastNv12Slot_ = slot;
    lastTimestampHns_ = timestampHns;
    lastSubmittedAt_ = std::chrono::steady_clock::now();
    hasLastFrame_ = true;
    return true;
  }

  // Re-emit the last GPU NV12 frame at ~4 FPS when WGC is idle (static menus/pauses)
  // so viewers never trigger 2s/10s presentation-frozen alarms.
  void pumpStaticKeepalive() {
    if (!running_.load()) return;
    std::lock_guard<std::mutex> encodeLock(encodeMutex_);
    if (!running_.load() || !hasLastFrame_) return;
    auto now = std::chrono::steady_clock::now();
    auto idleMs =
        std::chrono::duration_cast<std::chrono::milliseconds>(now - lastSubmittedAt_).count();
    if (idleMs < 250) return;

    ID3D11Texture2D* nv12 = nv12Pool_[lastNv12Slot_].Get();
    if (!nv12) return;
    const int64_t targetIntervalHns = 10000000LL / static_cast<int64_t>(config_.fps);
    const int64_t nextTsHns = lastTimestampHns_ + idleMs * 10000LL;
    if (submitNv12Slot(nv12, nextTsHns, targetIntervalHns)) {
      lastTimestampHns_ = nextTsHns;
      lastSubmittedAt_ = now;
    }
  }

  void requestKeyFrame() {
    if (!codecApi_) return;
    VARIANT var;
    VariantInit(&var);
    var.vt = VT_UI4;
    var.ulVal = 1;
    codecApi_->SetValue(&CODECAPI_AVEncVideoForceKeyFrame, &var);
  }

  void setBitrate(uint32_t bitrateBps) {
    if (!codecApi_ || bitrateBps < 250000) return;
    applyRateControlLimits(bitrateBps);
    config_.bitrateBps = bitrateBps;
  }

  std::string encoderName() const { return encoderName_; }
  uint64_t droppedFrames() const { return droppedFrames_.load(); }

  void shutdown() {
    if (!running_.exchange(false)) return;
    std::lock_guard<std::mutex> encodeLock(encodeMutex_);
    queueCv_.notify_all();
    if (mft_) {
      mft_->ProcessMessage(MFT_MESSAGE_NOTIFY_END_OF_STREAM, 0);
      mft_->ProcessMessage(MFT_MESSAGE_COMMAND_FLUSH, 0);
    }
    if (eventThread_.joinable()) {
      eventThread_.join();
    }
    {
      std::lock_guard<std::mutex> lock(queueMutex_);
      inputQueue_.clear();
      pendingTimes_.clear();
    }
    eventGen_.Reset();
    codecApi_.Reset();
    mft_.Reset();
    dxgiManager_.Reset();
    for (size_t i = 0; i < kNv12PoolSize; ++i) {
      nv12Views_[i].Reset();
      nv12Pool_[i].Reset();
    }
    hasLastFrame_ = false;
    lastNv12Slot_ = 0;
    lastTimestampHns_ = 0;
    nextFrameDeadlineHns_ = 0;
    poolCursor_ = 0;
    vp_.Reset();
    vpEnum_.Reset();
    videoContext_.Reset();
    videoDevice_.Reset();
    context_.Reset();
    device_.Reset();
  }

 private:
  static constexpr size_t kNv12PoolSize = 8;

  struct QueuedFrame {
    ComPtr<IMFSample> sample;
    std::chrono::steady_clock::time_point submittedAt;
  };

  bool initVideoProcessor(std::string& errorOut) {
    if (FAILED(device_.As(&videoDevice_)) || FAILED(context_.As(&videoContext_))) {
      errorOut = "ID3D11VideoDevice não disponível.";
      return false;
    }
    D3D11_VIDEO_PROCESSOR_CONTENT_DESC contentDesc = {};
    contentDesc.InputFrameFormat = D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE;
    contentDesc.InputWidth = config_.width;
    contentDesc.InputHeight = config_.height;
    contentDesc.OutputWidth = config_.width;
    contentDesc.OutputHeight = config_.height;
    contentDesc.Usage = D3D11_VIDEO_USAGE_PLAYBACK_NORMAL;

    if (FAILED(videoDevice_->CreateVideoProcessorEnumerator(&contentDesc, &vpEnum_))) {
      errorOut = "Falha ao criar VideoProcessorEnumerator.";
      return false;
    }
    if (FAILED(videoDevice_->CreateVideoProcessor(vpEnum_.Get(), 0, &vp_))) {
      errorOut = "Falha ao criar VideoProcessor BGRA->NV12.";
      return false;
    }

    D3D11_TEXTURE2D_DESC dstDesc = {};
    dstDesc.Width = config_.width;
    dstDesc.Height = config_.height;
    dstDesc.MipLevels = 1;
    dstDesc.ArraySize = 1;
    dstDesc.Format = DXGI_FORMAT_NV12;
    dstDesc.SampleDesc.Count = 1;
    dstDesc.Usage = D3D11_USAGE_DEFAULT;
    // VideoProcessor output + MFT DXGI surface input only needs RENDER_TARGET;
    // requesting SHADER_RESOURCE on NV12 can fail on stricter drivers.
    dstDesc.BindFlags = D3D11_BIND_RENDER_TARGET;

    D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC outViewDesc = {};
    outViewDesc.ViewDimension = D3D11_VPOV_DIMENSION_TEXTURE2D;

    for (size_t i = 0; i < kNv12PoolSize; ++i) {
      HRESULT texHr = device_->CreateTexture2D(&dstDesc, nullptr, &nv12Pool_[i]);
      if (FAILED(texHr)) {
        errorOut = "Falha ao alocar textura NV12 na GPU (hr=" + hrHex(texHr) + ").";
        return false;
      }
      HRESULT viewHr = videoDevice_->CreateVideoProcessorOutputView(
          nv12Pool_[i].Get(), vpEnum_.Get(), &outViewDesc, &nv12Views_[i]);
      if (FAILED(viewHr)) {
        errorOut = "Falha ao criar OutputView NV12 na GPU (hr=" + hrHex(viewHr) + ").";
        return false;
      }
    }
    return true;
  }

  static std::string hrHex(HRESULT hr) {
    char buf[24];
    std::snprintf(buf, sizeof(buf), "0x%08X", static_cast<unsigned int>(hr));
    return std::string(buf);
  }

  static std::string toLowerAscii(std::string s) {
    for (char& c : s) {
      if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
    }
    return s;
  }

  uint32_t activeAdapterVendorId() const {
    ComPtr<IDXGIDevice> dxgiDev;
    if (!device_ || FAILED(device_.As(&dxgiDev)) || !dxgiDev) return 0;
    ComPtr<IDXGIAdapter> adapter;
    if (FAILED(dxgiDev->GetAdapter(&adapter)) || !adapter) return 0;
    DXGI_ADAPTER_DESC desc = {};
    if (FAILED(adapter->GetDesc(&desc))) return 0;
    return desc.VendorId;
  }

  static bool vendorMatchesName(uint32_t vendorId, const std::string& friendlyName) {
    std::string lower = toLowerAscii(friendlyName);
    if (vendorId == 0x10DE) return lower.find("nvidia") != std::string::npos || lower.find("nvenc") != std::string::npos;
    if (vendorId == 0x1002) return lower.find("amd") != std::string::npos || lower.find("amf") != std::string::npos;
    if (vendorId == 0x8086) return lower.find("intel") != std::string::npos || lower.find("qsv") != std::string::npos;
    return false;
  }

  ComPtr<IMFMediaType> buildH264OutputType(bool withProfile, bool withLevel) const {
    ComPtr<IMFMediaType> outType;
    if (FAILED(MFCreateMediaType(&outType)) || !outType) return nullptr;
    outType->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video);
    outType->SetGUID(MF_MT_SUBTYPE, MFVideoFormat_H264);
    outType->SetUINT32(MF_MT_AVG_BITRATE, config_.bitrateBps);
    outType->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive);
    if (withProfile) outType->SetUINT32(MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_Main);
    if (withLevel) outType->SetUINT32(MF_MT_MPEG2_LEVEL, eAVEncH264VLevel4_2);
    MFSetAttributeSize(outType.Get(), MF_MT_FRAME_SIZE, config_.width, config_.height);
    MFSetAttributeRatio(outType.Get(), MF_MT_FRAME_RATE, config_.fps, 1);
    MFSetAttributeRatio(outType.Get(), MF_MT_PIXEL_ASPECT_RATIO, 1, 1);
    return outType;
  }

  bool configureInputType(IMFTransform* mft, HRESULT& lastHr) const {
    ComPtr<IMFMediaType> inType;
    lastHr = MFCreateMediaType(&inType);
    if (FAILED(lastHr) || !inType) return false;
    inType->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video);
    inType->SetGUID(MF_MT_SUBTYPE, MFVideoFormat_NV12);
    inType->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive);
    MFSetAttributeSize(inType.Get(), MF_MT_FRAME_SIZE, config_.width, config_.height);
    MFSetAttributeRatio(inType.Get(), MF_MT_FRAME_RATE, config_.fps, 1);
    MFSetAttributeRatio(inType.Get(), MF_MT_PIXEL_ASPECT_RATIO, 1, 1);

    lastHr = mft->SetInputType(0, inType.Get(), 0);
    if (SUCCEEDED(lastHr)) return true;

    for (DWORD idx = 0; idx < 16; ++idx) {
      ComPtr<IMFMediaType> avail;
      HRESULT enumHr = mft->GetInputAvailableType(0, idx, &avail);
      if (FAILED(enumHr) || !avail) break;
      GUID subtype = GUID_NULL;
      if (SUCCEEDED(avail->GetGUID(MF_MT_SUBTYPE, &subtype)) && subtype == MFVideoFormat_NV12) {
        avail->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive);
        MFSetAttributeSize(avail.Get(), MF_MT_FRAME_SIZE, config_.width, config_.height);
        MFSetAttributeRatio(avail.Get(), MF_MT_FRAME_RATE, config_.fps, 1);
        MFSetAttributeRatio(avail.Get(), MF_MT_PIXEL_ASPECT_RATIO, 1, 1);
        lastHr = mft->SetInputType(0, avail.Get(), 0);
        if (SUCCEEDED(lastHr)) return true;
      }
    }
    return false;
  }

  void configureCodecApi(ICodecAPI* api) {
    if (!api) return;
    VARIANT v;
    VariantInit(&v);
    v.vt = VT_BOOL;
    v.boolVal = VARIANT_TRUE;
    api->SetValue(&CODECAPI_AVLowLatencyMode, &v);

    VariantInit(&v);
    v.vt = VT_UI4;
    v.ulVal = 0;  // 0 = max speed / lowest latency preset (critical on AMD AMF & NVENC).
    api->SetValue(&CODECAPI_AVEncCommonQualityVsSpeed, &v);

    v.ulVal = eAVEncCommonRateControlMode_CBR;
    api->SetValue(&CODECAPI_AVEncCommonRateControlMode, &v);

    applyRateControlLimits(config_.bitrateBps);

    // 4s GOP reduces periodic IDR burst spikes; PLI still triggers instant keyframes.
    v.ulVal = config_.fps * 4;
    api->SetValue(&CODECAPI_AVEncMPVGOPSize, &v);

    v.ulVal = 0;
    api->SetValue(&CODECAPI_AVEncMPVDefaultBPictureCount, &v);
  }

  bool tryActivateCandidate(
      IMFActivate* activate,
      const std::string& candidateName,
      std::string& candidateError) {
    ComPtr<IMFTransform> mft;
    HRESULT hr = activate->ActivateObject(IID_PPV_ARGS(&mft));
    if (FAILED(hr) || !mft) {
      candidateError = candidateName + ": ActivateObject falhou (hr=" + hrHex(hr) + ")";
      return false;
    }

    // Unlock async MFT before touching D3D manager or media types.
    ComPtr<IMFAttributes> attrs;
    if (SUCCEEDED(mft->GetAttributes(&attrs)) && attrs) {
      UINT32 isAsync = 0;
      if (SUCCEEDED(attrs->GetUINT32(MF_TRANSFORM_ASYNC, &isAsync)) && isAsync) {
        attrs->SetUINT32(MF_TRANSFORM_ASYNC_UNLOCK, TRUE);
      }
    }

    hr = mft->ProcessMessage(
        MFT_MESSAGE_SET_D3D_MANAGER, reinterpret_cast<ULONG_PTR>(dxgiManager_.Get()));
    if (FAILED(hr)) {
      activate->ShutdownObject();
      candidateError = candidateName + ": SET_D3D_MANAGER rejeitado (hr=" + hrHex(hr) + ")";
      return false;
    }

    // Configure output type BEFORE ICodecAPI with progressive fallbacks for driver quirks.
    HRESULT outHr = E_FAIL;
    const std::pair<bool, bool> attempts[] = {
        {true, true},
        {true, false},
        {false, false},
    };
    bool outSet = false;
    for (const auto& [withProfile, withLevel] : attempts) {
      ComPtr<IMFMediaType> outType = buildH264OutputType(withProfile, withLevel);
      if (!outType) continue;
      outHr = mft->SetOutputType(0, outType.Get(), 0);
      if (SUCCEEDED(outHr)) {
        outSet = true;
        break;
      }
    }
    if (!outSet) {
      activate->ShutdownObject();
      candidateError = candidateName + ": SetOutputType H.264 falhou (hr=" + hrHex(outHr) + ")";
      return false;
    }

    HRESULT inHr = E_FAIL;
    if (!configureInputType(mft.Get(), inHr)) {
      activate->ShutdownObject();
      candidateError = candidateName + ": SetInputType NV12 falhou (hr=" + hrHex(inHr) + ")";
      return false;
    }

    ComPtr<IMFMediaEventGenerator> eventGen;
    hr = mft.As(&eventGen);
    if (FAILED(hr) || !eventGen) {
      activate->ShutdownObject();
      candidateError = candidateName + ": sem IMFMediaEventGenerator (hr=" + hrHex(hr) + ")";
      return false;
    }

    ComPtr<ICodecAPI> api;
    if (SUCCEEDED(mft.As(&api)) && api) {
      codecApi_ = api;
      configureCodecApi(codecApi_.Get());
    }

    mft_ = mft;
    eventGen_ = eventGen;
    encoderName_ = candidateName;

    mft_->ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0);
    mft_->ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0);
    return true;
  }

  bool initHardwareMft(std::string& errorOut) {
    MFT_REGISTER_TYPE_INFO outputTypeInfo = {MFMediaType_Video, MFVideoFormat_H264};
    IMFActivate** activates = nullptr;
    UINT32 count = 0;
    HRESULT hr = MFTEnumEx(
        MFT_CATEGORY_VIDEO_ENCODER,
        MFT_ENUM_FLAG_HARDWARE | MFT_ENUM_FLAG_ASYNCMFT | MFT_ENUM_FLAG_SORTANDFILTER,
        nullptr,
        &outputTypeInfo,
        &activates,
        &count);
    if (FAILED(hr) || count == 0 || !activates) {
      errorOut =
          "Nenhum codificador H.264 por hardware (NVENC/AMF/QSV) encontrado (hr=" + hrHex(hr) + ").";
      return false;
    }

    UINT resetToken = 0;
    hr = MFCreateDXGIDeviceManager(&resetToken, &dxgiManager_);
    if (SUCCEEDED(hr) && dxgiManager_) {
      hr = dxgiManager_->ResetDevice(device_.Get(), resetToken);
    }
    if (FAILED(hr) || !dxgiManager_) {
      for (UINT32 i = 0; i < count; ++i) activates[i]->Release();
      CoTaskMemFree(activates);
      errorOut = "Falha ao vincular IMFDXGIDeviceManager ao dispositivo D3D11 (hr=" + hrHex(hr) + ").";
      return false;
    }

    struct Candidate {
      IMFActivate* activate;
      std::string name;
      bool matchesAdapter;
    };
    const uint32_t vendorId = activeAdapterVendorId();
    std::vector<Candidate> candidates;
    candidates.reserve(count);
    for (UINT32 i = 0; i < count; ++i) {
      std::string friendly = "HW-H264-" + std::to_string(i);
      WCHAR* rawName = nullptr;
      UINT32 len = 0;
      if (SUCCEEDED(activates[i]->GetAllocatedString(MFT_FRIENDLY_NAME_Attribute, &rawName, &len)) &&
          rawName) {
        friendly = wideToUtf8(std::wstring(rawName, len));
        CoTaskMemFree(rawName);
      }
      candidates.push_back({activates[i], friendly, vendorMatchesName(vendorId, friendly)});
    }

    // Try MFTs matching the captured monitor's GPU adapter first (critical on dual-GPU PCs).
    std::vector<size_t> order;
    order.reserve(candidates.size());
    for (size_t i = 0; i < candidates.size(); ++i) {
      if (candidates[i].matchesAdapter) order.push_back(i);
    }
    for (size_t i = 0; i < candidates.size(); ++i) {
      if (!candidates[i].matchesAdapter) order.push_back(i);
    }

    bool ok = false;
    std::string failures;
    for (size_t idx : order) {
      std::string reason;
      if (tryActivateCandidate(candidates[idx].activate, candidates[idx].name, reason)) {
        ok = true;
        break;
      }
      if (!failures.empty()) failures += "; ";
      failures += reason;
      codecApi_.Reset();
      eventGen_.Reset();
      mft_.Reset();
    }

    for (UINT32 i = 0; i < count; ++i) {
      activates[i]->Release();
    }
    CoTaskMemFree(activates);

    if (!ok) {
      errorOut = "Falha ao inicializar H.264 por hardware (" + failures + ").";
      return false;
    }
    return true;
  }

  void runEventLoop() {
    DWORD taskIndex = 0;
    HANDLE mmcss = AvSetMmThreadCharacteristicsW(L"Games", &taskIndex);
    while (running_.load()) {
      ComPtr<IMFMediaEvent> event;
      HRESULT hr = eventGen_->GetEvent(0, &event);
      if (FAILED(hr) || !event) break;

      MediaEventType eventType = MEUnknown;
      if (FAILED(event->GetType(&eventType))) continue;

      if (eventType == METransformNeedInput) {
        QueuedFrame frame;
        {
          std::unique_lock<std::mutex> lock(queueMutex_);
          queueCv_.wait(lock, [this]() { return !running_.load() || !inputQueue_.empty(); });
          if (!running_.load()) break;
          frame = std::move(inputQueue_.front());
          inputQueue_.pop_front();
          pendingTimes_.push_back(frame.submittedAt);
        }
        mft_->ProcessInput(0, frame.sample.Get(), 0);
      } else if (eventType == METransformHaveOutput) {
        drainOutput();
      } else if (eventType == METransformDrainComplete) {
        break;
      }
    }
    if (mmcss) AvRevertMmThreadCharacteristics(mmcss);
  }

  void drainOutput() {
    MFT_OUTPUT_DATA_BUFFER outputBuffer = {};
    DWORD status = 0;
    HRESULT hr = mft_->ProcessOutput(0, 1, &outputBuffer, &status);
    if (hr == MF_E_TRANSFORM_STREAM_CHANGE) {
      ComPtr<IMFMediaType> newType;
      if (SUCCEEDED(mft_->GetOutputAvailableType(0, 0, &newType)) && newType) {
        mft_->SetOutputType(0, newType.Get(), 0);
      }
      return;
    }
    if (FAILED(hr) || !outputBuffer.pSample) {
      if (outputBuffer.pEvents) outputBuffer.pEvents->Release();
      return;
    }

    ComPtr<IMFSample> sample;
    sample.Attach(outputBuffer.pSample);
    if (outputBuffer.pEvents) outputBuffer.pEvents->Release();

    double encodeMs = 0.0;
    {
      std::lock_guard<std::mutex> lock(queueMutex_);
      if (!pendingTimes_.empty()) {
        auto submittedAt = pendingTimes_.front();
        pendingTimes_.pop_front();
        encodeMs =
            std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - submittedAt)
                .count();
      }
    }

    UINT32 cleanPoint = 0;
    sample->GetUINT32(MFSampleExtension_CleanPoint, &cleanPoint);
    LONGLONG sampleTime = 0;
    sample->GetSampleTime(&sampleTime);

    ComPtr<IMFMediaBuffer> buffer;
    if (SUCCEEDED(sample->ConvertToContiguousBuffer(&buffer)) && buffer) {
      BYTE* data = nullptr;
      DWORD currentLen = 0;
      if (SUCCEEDED(buffer->Lock(&data, nullptr, &currentLen)) && data && currentLen > 0) {
        if (callback_) {
          EncodedPacket packet;
          packet.data = data;
          packet.size = currentLen;
          packet.timestampHns = sampleTime;
          packet.isKeyFrame = cleanPoint != 0;
          packet.encodeMs = encodeMs;
          callback_(packet);
        }
        buffer->Unlock();
      }
    }
  }

  bool submitNv12Slot(ID3D11Texture2D* nv12, int64_t timestampHns, int64_t durationHns) {
    ComPtr<IMFMediaBuffer> dxgiBuffer;
    if (FAILED(MFCreateDXGISurfaceBuffer(__uuidof(ID3D11Texture2D), nv12, 0, FALSE, &dxgiBuffer))) {
      return false;
    }
    ComPtr<IMFSample> sample;
    if (FAILED(MFCreateSample(&sample))) return false;
    if (FAILED(sample->AddBuffer(dxgiBuffer.Get()))) return false;
    sample->SetSampleTime(timestampHns);
    sample->SetSampleDuration(durationHns);

    auto nowSteady = std::chrono::steady_clock::now();
    {
      std::lock_guard<std::mutex> lock(queueMutex_);
      // Keep latency bounded: drop oldest queued frame if encoder falls behind.
      if (inputQueue_.size() >= 3) {
        inputQueue_.pop_front();
        droppedFrames_.fetch_add(1);
      }
      inputQueue_.push_back({sample, nowSteady});
    }
    queueCv_.notify_one();
    return true;
  }

  void applyRateControlLimits(uint32_t bitrateBps) {
    if (!codecApi_) return;
    VARIANT v;
    VariantInit(&v);
    v.vt = VT_UI4;
    v.ulVal = bitrateBps;
    codecApi_->SetValue(&CODECAPI_AVEncCommonMeanBitRate, &v);

    // Cap peak burst at 1.25x target bitrate and keep a 1.0s VBV buffer (in bytes)
    // so NVENC / AMD AMF never drop frames on dark high-grain scenes or IDR keyframes.
    v.ulVal = bitrateBps + bitrateBps / 4;
    codecApi_->SetValue(&CODECAPI_AVEncCommonMaxBitRate, &v);

    v.ulVal = bitrateBps / 8;
    codecApi_->SetValue(&CODECAPI_AVEncCommonBufferSize, &v);
  }

  ComPtr<ID3D11Device> device_;
  ComPtr<ID3D11DeviceContext> context_;
  ComPtr<ID3D11VideoDevice> videoDevice_;
  ComPtr<ID3D11VideoContext> videoContext_;
  ComPtr<ID3D11VideoProcessorEnumerator> vpEnum_;
  ComPtr<ID3D11VideoProcessor> vp_;
  ComPtr<ID3D11Texture2D> nv12Pool_[kNv12PoolSize];
  ComPtr<ID3D11VideoProcessorOutputView> nv12Views_[kNv12PoolSize];
  size_t poolCursor_ = 0;
  size_t lastNv12Slot_ = 0;
  int64_t lastTimestampHns_ = 0;
  std::chrono::steady_clock::time_point lastSubmittedAt_{};
  bool hasLastFrame_ = false;
  int64_t nextFrameDeadlineHns_ = 0;
  ComPtr<IMFDXGIDeviceManager> dxgiManager_;
  ComPtr<IMFTransform> mft_;
  ComPtr<ICodecAPI> codecApi_;
  ComPtr<IMFMediaEventGenerator> eventGen_;

  EncoderConfig config_;
  PacketCallback callback_;
  std::string encoderName_;

  std::atomic<bool> running_{false};
  std::atomic<uint64_t> droppedFrames_{0};
  std::mutex encodeMutex_;
  std::mutex queueMutex_;
  std::condition_variable queueCv_;
  std::deque<QueuedFrame> inputQueue_;
  std::deque<std::chrono::steady_clock::time_point> pendingTimes_;
  std::thread eventThread_;
};

}  // namespace mn_screen
