#include <windows.h>
#include <avrt.h>
#include <d3d11.h>
#include <dxgi.h>
#include <mfapi.h>
#include <winrt/base.h>
#include <wrl/client.h>

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <fstream>
#include <iostream>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "json_io.h"
#include "mf_h264_encoder.h"
#include "webrtc_publisher.h"
#include "wgc_capture.h"

namespace {

using Microsoft::WRL::ComPtr;
using namespace mn_screen;

constexpr const char* kProtocolVersion = "1.0.0";

ComPtr<IDXGIAdapter1> findAdapterForMonitor(HMONITOR monitor) {
  if (!monitor) return nullptr;
  ComPtr<IDXGIFactory1> factory;
  if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory))) || !factory) return nullptr;
  for (UINT i = 0;; ++i) {
    ComPtr<IDXGIAdapter1> adapter;
    if (factory->EnumAdapters1(i, &adapter) == DXGI_ERROR_NOT_FOUND) break;
    if (!adapter) continue;
    for (UINT o = 0;; ++o) {
      ComPtr<IDXGIOutput> output;
      if (adapter->EnumOutputs(o, &output) == DXGI_ERROR_NOT_FOUND) break;
      if (!output) continue;
      DXGI_OUTPUT_DESC desc = {};
      if (SUCCEEDED(output->GetDesc(&desc)) && desc.Monitor == monitor) {
        return adapter;
      }
    }
  }
  return nullptr;
}

bool createD3D11Device(
    ComPtr<ID3D11Device>& device,
    ComPtr<ID3D11DeviceContext>& context,
    HMONITOR preferredMonitor = nullptr) {
  UINT flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT;
  const D3D_FEATURE_LEVEL levels[] = {
      D3D_FEATURE_LEVEL_11_1,
      D3D_FEATURE_LEVEL_11_0,
  };
  D3D_FEATURE_LEVEL achieved = D3D_FEATURE_LEVEL_11_0;
  HRESULT hr = E_FAIL;

  ComPtr<IDXGIAdapter1> adapter = findAdapterForMonitor(preferredMonitor);
  if (adapter) {
    hr = D3D11CreateDevice(
        adapter.Get(),
        D3D_DRIVER_TYPE_UNKNOWN,
        nullptr,
        flags,
        levels,
        static_cast<UINT>(sizeof(levels) / sizeof(levels[0])),
        D3D11_SDK_VERSION,
        &device,
        &achieved,
        &context);
  }
  if (FAILED(hr) || !device || !context) {
    device.Reset();
    context.Reset();
    hr = D3D11CreateDevice(
        nullptr,
        D3D_DRIVER_TYPE_HARDWARE,
        nullptr,
        flags,
        levels,
        static_cast<UINT>(sizeof(levels) / sizeof(levels[0])),
        D3D11_SDK_VERSION,
        &device,
        &achieved,
        &context);
  }
  if (FAILED(hr) || !device || !context) return false;

  // Elevate GPU scheduling priority so BGRA->NV12 blits preempt heavy DX12 games (OBS technique).
  ComPtr<IDXGIDevice> dxgiDevice;
  if (SUCCEEDED(device.As(&dxgiDevice)) && dxgiDevice) {
    dxgiDevice->SetGPUThreadPriority(7);
  }
  return true;
}

BOOL CALLBACK enumMonitorsProc(HMONITOR mon, HDC, LPRECT, LPARAM lParam) {
  auto* list = reinterpret_cast<std::vector<HMONITOR>*>(lParam);
  if (list) list->push_back(mon);
  return TRUE;
}

HMONITOR resolveMonitorById(const std::string& id) {
  if (id.empty() || id == "primary") {
    return MonitorFromPoint(POINT{0, 0}, MONITOR_DEFAULTTOPRIMARY);
  }
  char* end = nullptr;
  long idx = std::strtol(id.c_str(), &end, 10);
  if (end && *end == '\0' && idx >= 0) {
    std::vector<HMONITOR> monitors;
    EnumDisplayMonitors(
        nullptr,
        nullptr,
        enumMonitorsProc,
        reinterpret_cast<LPARAM>(&monitors));
    if (static_cast<size_t>(idx) < monitors.size()) {
      return monitors[static_cast<size_t>(idx)];
    }
  }
  return MonitorFromPoint(POINT{0, 0}, MONITOR_DEFAULTTOPRIMARY);
}

void emitReady(bool d3d11Ok, bool wgcOk, const std::vector<std::string>& encoders) {
  std::string json = "{\"event\":\"ready\",\"version\":\"";
  json += kProtocolVersion;
  json += "\",\"d3d11\":";
  json += d3d11Ok ? "true" : "false";
  json += ",\"wgc\":";
  json += wgcOk ? "true" : "false";
  json += ",\"encoders\":";
  json += formatStringArray(encoders);
  json += "}";
  emitJsonLine(json);
}

void emitError(const std::string& code, const std::string& message, bool fatal) {
  std::string json = "{\"event\":\"error\",\"code\":\"";
  json += escapeJson(code);
  json += "\",\"message\":\"";
  json += escapeJson(message);
  json += "\",\"fatal\":";
  json += fatal ? "true" : "false";
  json += "}";
  emitJsonLine(json);
}

void emitStopped(const std::string& reason) {
  emitJsonLine("{\"event\":\"stopped\",\"reason\":\"" + escapeJson(reason) + "\"}");
}

void emitSdpOffer(const std::string& sdp) {
  emitJsonLine("{\"event\":\"sdp_offer\",\"sdp\":\"" + escapeJson(sdp) + "\"}");
}

void emitWebRtcState(const std::string& state) {
  emitJsonLine("{\"event\":\"webrtc_state\",\"state\":\"" + escapeJson(state) + "\"}");
}

std::vector<IceServerConfig> parseIceServers(const std::string& line) {
  std::vector<IceServerConfig> servers;
  size_t pos = line.find("\"iceServers\"");
  if (pos == std::string::npos) return servers;
  size_t arrStart = line.find('[', pos);
  if (arrStart == std::string::npos) return servers;
  // Find the matching closing ']' for the iceServers array.
  int depth = 0;
  bool inStr = false;
  size_t arrEnd = std::string::npos;
  for (size_t i = arrStart; i < line.size(); ++i) {
    char c = line[i];
    if (c == '"' && (i == 0 || line[i - 1] != '\\')) inStr = !inStr;
    if (inStr) continue;
    if (c == '[') depth++;
    else if (c == ']') {
      depth--;
      if (depth == 0) {
        arrEnd = i;
        break;
      }
    }
  }
  if (arrEnd == std::string::npos) arrEnd = line.size();
  size_t cursor = arrStart;
  while (servers.size() < 16 && cursor < arrEnd) {
    size_t objStart = line.find('{', cursor);
    if (objStart == std::string::npos || objStart >= arrEnd) break;
    size_t objEnd = line.find('}', objStart);
    if (objEnd == std::string::npos || objEnd >= arrEnd) break;
    std::string obj = line.substr(objStart, objEnd - objStart + 1);
    std::string user, cred;
    extractJsonString(obj, "username", user);
    extractJsonString(obj, "credential", cred);
    size_t urlsPos = obj.find("\"urls\"");
    if (urlsPos != std::string::npos) {
      size_t uStart = obj.find('[', urlsPos);
      size_t uEnd = uStart != std::string::npos ? obj.find(']', uStart) : std::string::npos;
      if (uStart != std::string::npos && uEnd != std::string::npos) {
        size_t q = uStart;
        while (true) {
          size_t q1 = obj.find('"', q + 1);
          if (q1 == std::string::npos || q1 >= uEnd) break;
          size_t q2 = obj.find('"', q1 + 1);
          if (q2 == std::string::npos || q2 >= uEnd) break;
          std::string url = obj.substr(q1 + 1, q2 - q1 - 1);
          if (!url.empty()) servers.push_back({url, user, cred});
          q = q2;
        }
      }
    }
    cursor = objEnd + 1;
  }
  return servers;
}

struct StatsAccumulator {
  std::mutex mutex;
  uint64_t frames = 0;
  uint64_t bytes = 0;
  uint64_t keyFrames = 0;
  double encodeMsSum = 0.0;
};

struct PendingPacket {
  std::vector<uint8_t> data;
  int64_t timestampHns = 0;
  bool isKeyFrame = false;
};

struct ActiveSession {
  ComPtr<ID3D11Device> device;
  ComPtr<ID3D11DeviceContext> context;
  HardwareH264Encoder encoder;
  WgcCapturer capturer;
  WebRtcH264Publisher webrtc;
  StatsAccumulator stats;
  std::ofstream outFile;
  std::atomic<bool> running{false};
  std::atomic<bool> captureClosed{false};
  std::mutex sendMutex;
  std::condition_variable sendCv;
  std::deque<PendingPacket> sendQueue;
  std::thread sendThread;
  std::thread statsThread;

  ~ActiveSession() { stop("requested"); }

  void enqueuePacket(const EncodedPacket& pkt) {
    if (!pkt.data || pkt.size == 0) return;
    PendingPacket item;
    item.data.assign(pkt.data, pkt.data + pkt.size);
    item.timestampHns = pkt.timestampHns;
    item.isKeyFrame = pkt.isKeyFrame;
    {
      std::lock_guard<std::mutex> lock(sendMutex);
      // Keep outbound latency bounded while preserving keyframes over stale delta frames.
      if (sendQueue.size() >= 4) {
        auto dropIt = sendQueue.begin();
        for (auto it = sendQueue.begin(); it != sendQueue.end(); ++it) {
          if (!it->isKeyFrame) {
            dropIt = it;
            break;
          }
        }
        sendQueue.erase(dropIt);
      }
      sendQueue.push_back(std::move(item));
    }
    sendCv.notify_one();
  }

  bool start(
      const CaptureTarget& target,
      const EncoderConfig& config,
      const std::vector<IceServerConfig>& iceServers,
      bool enableWebRtc,
      const std::string& outputPath) {
    HMONITOR targetMonitor = target.monitor;
    if (!targetMonitor && target.isWindow && target.hwnd) {
      targetMonitor = MonitorFromWindow(target.hwnd, MONITOR_DEFAULTTONEAREST);
    }
    if (!createD3D11Device(device, context, targetMonitor)) {
      emitError("D3D11_INIT_FAILED", "Falha ao inicializar D3D11 com suporte de vídeo.", true);
      return false;
    }

    if (!outputPath.empty()) {
      outFile.open(outputPath, std::ios::binary | std::ios::trunc);
      if (!outFile.is_open()) {
        emitError("OUTPUT_OPEN_FAILED", "Não foi possível abrir o arquivo .h264 de saída.", true);
        return false;
      }
    }

    std::string error;
    if (!encoder.initialize(
            device.Get(),
            context.Get(),
            config,
            [this, enableWebRtc](const EncodedPacket& pkt) {
              if (enableWebRtc) {
                enqueuePacket(pkt);
              }
              if (outFile.is_open() && pkt.data && pkt.size > 0) {
                outFile.write(
                    reinterpret_cast<const char*>(pkt.data),
                    static_cast<std::streamsize>(pkt.size));
              }
              std::lock_guard<std::mutex> lock(stats.mutex);
              stats.frames += 1;
              stats.bytes += pkt.size;
              if (pkt.isKeyFrame) stats.keyFrames += 1;
              stats.encodeMsSum += pkt.encodeMs;
            },
            error)) {
      emitError("NO_HW_ENCODER", error, true);
      return false;
    }

    if (enableWebRtc) {
      if (!webrtc.start(
              iceServers,
              [](const std::string& sdp) { emitSdpOffer(sdp); },
              [](const std::string& state) { emitWebRtcState(state); },
              [this]() { encoder.requestKeyFrame(); },
              error)) {
        encoder.shutdown();
        emitError("WEBRTC_INIT_FAILED", error, true);
        return false;
      }
    }

    running.store(true);
    if (enableWebRtc) {
      sendThread = std::thread([this]() {
        DWORD taskIndex = 0;
        HANDLE mmcss = AvSetMmThreadCharacteristicsW(L"Games", &taskIndex);
        while (running.load()) {
          PendingPacket pkt;
          {
            std::unique_lock<std::mutex> lock(sendMutex);
            sendCv.wait(lock, [this]() { return !running.load() || !sendQueue.empty(); });
            if (!running.load()) break;
            pkt = std::move(sendQueue.front());
            sendQueue.pop_front();
          }
          webrtc.sendH264Frame(pkt.data.data(), pkt.data.size(), pkt.timestampHns);
        }
        if (mmcss) AvRevertMmThreadCharacteristics(mmcss);
      });
    }

    if (!capturer.start(
            device.Get(),
            target,
            [this](ID3D11Texture2D* tex, int64_t tsHns) { encoder.encodeBgraTexture(tex, tsHns); },
            [this]() {
              captureClosed.store(true);
              running.store(false);
              sendCv.notify_all();
            },
            error)) {
      running.store(false);
      sendCv.notify_all();
      if (sendThread.joinable()) sendThread.join();
      webrtc.close();
      encoder.shutdown();
      emitError("CAPTURE_INIT_FAILED", error, true);
      return false;
    }

    {
      char buf[512];
      std::snprintf(
          buf,
          sizeof(buf),
          "{\"event\":\"started\",\"encoder\":\"%s\",\"hardware\":true,\"width\":%u,\"height\":%u,\"fps\":%u}",
          escapeJson(encoder.encoderName()).c_str(),
          config.width,
          config.height,
          config.fps);
      emitJsonLine(buf);
    }

    statsThread = std::thread([this]() {
      auto lastTick = std::chrono::steady_clock::now();
      uint64_t lastDropped = 0;
      while (running.load()) {
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
        encoder.pumpStaticKeepalive();
        auto now = std::chrono::steady_clock::now();
        double dtSec = std::chrono::duration<double>(now - lastTick).count();
        if (dtSec < 1.0) continue;

        uint64_t frames = 0;
        uint64_t bytes = 0;
        uint64_t keyFrames = 0;
        double encodeSum = 0.0;
        {
          std::lock_guard<std::mutex> lock(stats.mutex);
          frames = stats.frames;
          bytes = stats.bytes;
          keyFrames = stats.keyFrames;
          encodeSum = stats.encodeMsSum;
          stats.frames = 0;
          stats.bytes = 0;
          stats.keyFrames = 0;
          stats.encodeMsSum = 0.0;
        }
        uint64_t totalDropped = encoder.droppedFrames();
        uint64_t droppedDelta = totalDropped - lastDropped;
        lastDropped = totalDropped;

        double fps = dtSec > 0.0 ? static_cast<double>(frames) / dtSec : 0.0;
        double bitrateBps = dtSec > 0.0 ? (static_cast<double>(bytes) * 8.0) / dtSec : 0.0;
        double avgEncodeMs = frames > 0 ? encodeSum / static_cast<double>(frames) : 0.0;

        char buf[512];
        std::snprintf(
            buf,
            sizeof(buf),
            "{\"event\":\"stats\",\"fps\":%.2f,\"encodeMs\":%.2f,\"bitrateBps\":%.0f,\"framesEncoded\":%llu,\"droppedFrames\":%llu,\"keyFrames\":%llu}",
            fps,
            avgEncodeMs,
            bitrateBps,
            static_cast<unsigned long long>(frames),
            static_cast<unsigned long long>(droppedDelta),
            static_cast<unsigned long long>(keyFrames));
        emitJsonLine(buf);
        lastTick = now;
      }
    });
    return true;
  }

  void stop(const std::string& reason) {
    bool wasRunning = running.exchange(false);
    sendCv.notify_all();
    if (statsThread.joinable()) statsThread.join();
    capturer.stop();
    encoder.shutdown();
    if (sendThread.joinable()) sendThread.join();
    {
      std::lock_guard<std::mutex> lock(sendMutex);
      sendQueue.clear();
    }
    webrtc.close();
    if (outFile.is_open()) outFile.close();
    if (wasRunning) {
      emitStopped(captureClosed.load() ? "capture_closed" : reason);
    }
  }
};

int runIpcLoop() {
  bool d3d11Ok = false;
  {
    ComPtr<ID3D11Device> probeDev;
    ComPtr<ID3D11DeviceContext> probeCtx;
    d3d11Ok = createD3D11Device(probeDev, probeCtx);
  }
  bool wgcOk = isWgcSupported();
  auto encoders = probeHardwareH264Encoders();
  emitReady(d3d11Ok, wgcOk, encoders);

  std::unique_ptr<ActiveSession> active;
  std::string line;
  while (std::getline(std::cin, line)) {
    if (line.empty()) continue;
    std::string cmd;
    if (!extractJsonString(line, "cmd", cmd)) continue;

    if (cmd == "probe") {
      emitReady(d3d11Ok, wgcOk, probeHardwareH264Encoders());
    } else if (cmd == "start") {
      if (active) {
        active->stop("restarted");
        active.reset();
      }
      CaptureTarget target;
      std::string kind, id;
      extractJsonString(line, "kind", kind);
      extractJsonString(line, "id", id);
      if (kind == "window" && !id.empty()) {
        unsigned long long raw = std::strtoull(id.c_str(), nullptr, 0);
        if (raw != 0) {
          target.isWindow = true;
          target.hwnd = reinterpret_cast<HWND>(static_cast<uintptr_t>(raw));
        }
      } else {
        target.monitor = resolveMonitorById(id);
      }
      EncoderConfig cfg;
      extractJsonUint32(line, "width", cfg.width);
      extractJsonUint32(line, "height", cfg.height);
      extractJsonUint32(line, "fps", cfg.fps);
      extractJsonUint32(line, "bitrateBps", cfg.bitrateBps);
      auto iceServers = parseIceServers(line);

      auto session = std::make_unique<ActiveSession>();
      if (session->start(target, cfg, iceServers, true, "")) {
        active = std::move(session);
      }
    } else if (cmd == "sdp_answer") {
      std::string sdp;
      if (active && extractJsonString(line, "sdp", sdp)) {
        std::string err;
        if (!active->webrtc.setRemoteAnswer(sdp, err)) {
          emitError("SDP_ANSWER_FAILED", err, false);
        }
      }
    } else if (cmd == "keyframe") {
      if (active) active->encoder.requestKeyFrame();
    } else if (cmd == "bitrate") {
      uint32_t bps = 0;
      if (active && extractJsonUint32(line, "bitrateBps", bps)) {
        active->encoder.setBitrate(bps);
      }
    } else if (cmd == "stop") {
      if (active) {
        active->stop("requested");
        active.reset();
      }
    }
  }

  if (active) {
    active->stop("stdin_closed");
    active.reset();
  }
  return 0;
}

}  // namespace

int main(int argc, char** argv) {
  SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS);
  DWORD mmcssTaskIndex = 0;
  HANDLE mmcssHandle = AvSetMmThreadCharacteristicsW(L"Games", &mmcssTaskIndex);

  winrt::init_apartment(winrt::apartment_type::multi_threaded);
  HRESULT mfHr = MFStartup(MF_VERSION);

  bool probeMode = false;
  bool benchmarkMode = false;
  bool ipcMode = false;
  int seconds = 5;
  EncoderConfig config;
  CaptureTarget target;
  std::string outputPath;

  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--probe") {
      probeMode = true;
    } else if (arg == "--benchmark") {
      benchmarkMode = true;
    } else if (arg == "--ipc") {
      ipcMode = true;
    } else if (arg == "--seconds" && i + 1 < argc) {
      seconds = std::max(1, std::atoi(argv[++i]));
    } else if (arg == "--width" && i + 1 < argc) {
      config.width = static_cast<uint32_t>(std::max(320, std::atoi(argv[++i])));
    } else if (arg == "--height" && i + 1 < argc) {
      config.height = static_cast<uint32_t>(std::max(180, std::atoi(argv[++i])));
    } else if (arg == "--fps" && i + 1 < argc) {
      config.fps = static_cast<uint32_t>(std::max(10, std::min(120, std::atoi(argv[++i]))));
    } else if (arg == "--bitrate" && i + 1 < argc) {
      config.bitrateBps = static_cast<uint32_t>(std::max(250000, std::atoi(argv[++i])));
    } else if (arg == "--output" && i + 1 < argc) {
      outputPath = argv[++i];
    } else if (arg == "--hwnd" && i + 1 < argc) {
      unsigned long long raw = std::strtoull(argv[++i], nullptr, 0);
      if (raw != 0) {
        target.isWindow = true;
        target.hwnd = reinterpret_cast<HWND>(static_cast<uintptr_t>(raw));
      }
    }
  }

  int exitCode = 0;
  if (FAILED(mfHr)) {
    emitError("MF_STARTUP_FAILED", "Falha ao inicializar Media Foundation.", true);
    exitCode = 1;
  } else if (ipcMode) {
    exitCode = runIpcLoop();
  } else if (benchmarkMode) {
    ActiveSession session;
    if (session.start(target, config, {}, false, outputPath)) {
      std::this_thread::sleep_for(std::chrono::seconds(seconds));
      session.stop("requested");
    } else {
      exitCode = 1;
    }
  } else if (probeMode || true) {
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> context;
    bool d3d11Ok = createD3D11Device(device, context);
    bool wgcOk = isWgcSupported();
    auto encoders = probeHardwareH264Encoders();
    emitReady(d3d11Ok, wgcOk, encoders);
  }

  if (SUCCEEDED(mfHr)) MFShutdown();
  winrt::uninit_apartment();
  if (mmcssHandle) AvRevertMmThreadCharacteristics(mmcssHandle);
  return exitCode;
}
