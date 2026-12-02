#include <windows.h>
#include <avrt.h>
#include <d3d11.h>
#include <mfapi.h>
#include <winrt/base.h>
#include <wrl/client.h>

#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "json_io.h"
#include "mf_h264_encoder.h"
#include "wgc_capture.h"

namespace {

using Microsoft::WRL::ComPtr;
using namespace mn_screen;

constexpr const char* kProtocolVersion = "1.0.0";

bool createD3D11Device(ComPtr<ID3D11Device>& device, ComPtr<ID3D11DeviceContext>& context) {
  UINT flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT;
  const D3D_FEATURE_LEVEL levels[] = {
      D3D_FEATURE_LEVEL_11_1,
      D3D_FEATURE_LEVEL_11_0,
  };
  D3D_FEATURE_LEVEL achieved = D3D_FEATURE_LEVEL_11_0;
  HRESULT hr = D3D11CreateDevice(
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
  return SUCCEEDED(hr) && device && context;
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

struct StatsAccumulator {
  std::mutex mutex;
  uint64_t frames = 0;
  uint64_t bytes = 0;
  uint64_t keyFrames = 0;
  double encodeMsSum = 0.0;
};

int runCaptureSession(
    const CaptureTarget& target,
    const EncoderConfig& config,
    int durationSeconds,
    const std::string& outputPath,
    std::atomic<bool>& stopFlag) {
  ComPtr<ID3D11Device> device;
  ComPtr<ID3D11DeviceContext> context;
  if (!createD3D11Device(device, context)) {
    emitError("D3D11_INIT_FAILED", "Falha ao inicializar D3D11 com suporte de vídeo.", true);
    return 1;
  }

  std::ofstream outFile;
  if (!outputPath.empty()) {
    outFile.open(outputPath, std::ios::binary | std::ios::trunc);
    if (!outFile.is_open()) {
      emitError("OUTPUT_OPEN_FAILED", "Não foi possível abrir o arquivo .h264 de saída.", true);
      return 1;
    }
  }

  StatsAccumulator stats;
  HardwareH264Encoder encoder;
  std::string error;

  bool encOk = encoder.initialize(
      device.Get(),
      context.Get(),
      config,
      [&](const EncodedPacket& pkt) {
        if (outFile.is_open() && pkt.data && pkt.size > 0) {
          outFile.write(reinterpret_cast<const char*>(pkt.data), static_cast<std::streamsize>(pkt.size));
        }
        std::lock_guard<std::mutex> lock(stats.mutex);
        stats.frames += 1;
        stats.bytes += pkt.size;
        if (pkt.isKeyFrame) stats.keyFrames += 1;
        stats.encodeMsSum += pkt.encodeMs;
      },
      error);
  if (!encOk) {
    emitError("NO_HW_ENCODER", error, true);
    return 1;
  }

  std::atomic<bool> captureClosed{false};
  WgcCapturer capturer;
  bool capOk = capturer.start(
      device.Get(),
      target,
      [&](ID3D11Texture2D* tex, int64_t tsHns) { encoder.encodeBgraTexture(tex, tsHns); },
      [&]() {
        captureClosed.store(true);
        stopFlag.store(true);
      },
      error);
  if (!capOk) {
    encoder.shutdown();
    emitError("CAPTURE_INIT_FAILED", error, true);
    return 1;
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

  auto startedAt = std::chrono::steady_clock::now();
  auto lastTick = startedAt;
  uint64_t lastDropped = 0;

  while (!stopFlag.load()) {
    std::this_thread::sleep_for(std::chrono::milliseconds(100));
    auto now = std::chrono::steady_clock::now();
    double dtSec = std::chrono::duration<double>(now - lastTick).count();
    if (dtSec >= 1.0) {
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

    if (durationSeconds > 0) {
      double totalSec = std::chrono::duration<double>(now - startedAt).count();
      if (totalSec >= static_cast<double>(durationSeconds)) {
        break;
      }
    }
  }

  capturer.stop();
  encoder.shutdown();
  if (outFile.is_open()) outFile.close();
  emitStopped(captureClosed.load() ? "capture_closed" : "requested");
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
  } else if (probeMode || !benchmarkMode) {
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> context;
    bool d3d11Ok = createD3D11Device(device, context);
    bool wgcOk = isWgcSupported();
    auto encoders = probeHardwareH264Encoders();
    emitReady(d3d11Ok, wgcOk, encoders);
  } else {
    std::atomic<bool> stopFlag{false};
    exitCode = runCaptureSession(target, config, seconds, outputPath, stopFlag);
  }

  if (SUCCEEDED(mfHr)) MFShutdown();
  winrt::uninit_apartment();
  if (mmcssHandle) AvRevertMmThreadCharacteristics(mmcssHandle);
  return exitCode;
}
