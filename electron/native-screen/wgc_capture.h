#pragma once

#include <avrt.h>
#include <d3d11.h>
#include <dxgi.h>
#include <windows.graphics.capture.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
#include <winrt/Windows.Foundation.Metadata.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <winrt/Windows.Graphics.DirectX.h>
#include <wrl/client.h>

#include <atomic>
#include <cstdio>
#include <cstdint>
#include <exception>
#include <functional>
#include <string>

#include "json_io.h"

namespace mn_screen {

using Microsoft::WRL::ComPtr;

constexpr int32_t kWgcFramePoolBuffers = 3;

struct CaptureTarget {
  bool isWindow = false;
  HWND hwnd = nullptr;
  HMONITOR monitor = nullptr;
};

inline std::string formatHresultHex(HRESULT hr) {
  char buf[24];
  std::snprintf(buf, sizeof(buf), "0x%08X", static_cast<unsigned int>(hr));
  return std::string(buf);
}

inline bool isWgcSupported() {
  try {
    return winrt::Windows::Graphics::Capture::GraphicsCaptureSession::IsSupported();
  } catch (...) {
    return false;
  }
}

class WgcCapturer {
 public:
  using FrameCallback = std::function<void(ID3D11Texture2D*, int64_t timestampHns)>;
  using ClosedCallback = std::function<void()>;

  ~WgcCapturer() { stop(); }

  bool start(
      ID3D11Device* d3dDevice,
      const CaptureTarget& target,
      FrameCallback onFrame,
      ClosedCallback onClosed,
      std::string& errorOut) {
    if (!d3dDevice) {
      errorOut = "ID3D11Device nulo para WGC.";
      return false;
    }
    if (!isWgcSupported()) {
      errorOut = "Windows.Graphics.Capture não suportado neste sistema.";
      return false;
    }

    onFrame_ = std::move(onFrame);
    onClosed_ = std::move(onClosed);

    try {
      ComPtr<IDXGIDevice> dxgiDevice;
      HRESULT hr = d3dDevice->QueryInterface(IID_PPV_ARGS(&dxgiDevice));
      if (FAILED(hr) || !dxgiDevice) {
        errorOut = "Falha ao obter IDXGIDevice para WGC (hr=" + formatHresultHex(hr) + ").";
        return false;
      }

      winrt::com_ptr<IInspectable> inspectable;
      hr = CreateDirect3D11DeviceFromDXGIDevice(dxgiDevice.Get(), inspectable.put());
      if (FAILED(hr)) {
        errorOut =
            "CreateDirect3D11DeviceFromDXGIDevice falhou (hr=" + formatHresultHex(hr) + ").";
        return false;
      }
      winrtDevice_ =
          inspectable.as<winrt::Windows::Graphics::DirectX::Direct3D11::IDirect3DDevice>();

      auto factory = winrt::get_activation_factory<
          winrt::Windows::Graphics::Capture::GraphicsCaptureItem,
          IGraphicsCaptureItemInterop>();

      winrt::Windows::Graphics::Capture::GraphicsCaptureItem item{nullptr};
      hr = E_FAIL;
      if (target.isWindow && target.hwnd) {
        hr = factory->CreateForWindow(
            target.hwnd,
            winrt::guid_of<ABI::Windows::Graphics::Capture::IGraphicsCaptureItem>(),
            winrt::put_abi(item));
      } else {
        HMONITOR monitor = target.monitor;
        if (!monitor) {
          monitor = MonitorFromPoint(POINT{0, 0}, MONITOR_DEFAULTTOPRIMARY);
        }
        hr = factory->CreateForMonitor(
            monitor,
            winrt::guid_of<ABI::Windows::Graphics::Capture::IGraphicsCaptureItem>(),
            winrt::put_abi(item));
      }

      if (FAILED(hr) || !item) {
        errorOut = "Falha ao criar GraphicsCaptureItem para a janela/monitor alvo (hr=" +
                   formatHresultHex(hr) + ").";
        stop();
        return false;
      }

      item_ = item;
      lastSize_ = item_.Size();
      if (lastSize_.Width <= 0 || lastSize_.Height <= 0) {
        errorOut = "Dimensões inválidas retornadas pelo alvo WGC.";
        stop();
        return false;
      }

      framePool_ =
          winrt::Windows::Graphics::Capture::Direct3D11CaptureFramePool::CreateFreeThreaded(
              winrtDevice_,
              winrt::Windows::Graphics::DirectX::DirectXPixelFormat::B8G8R8A8UIntNormalized,
              kWgcFramePoolBuffers,
              lastSize_);

      frameArrivedToken_ = framePool_.FrameArrived(
          [this](auto const& sender, auto const&) { handleFrameArrived(sender); });

      closedToken_ = item_.Closed([this](auto const&, auto const&) {
        if (active_.exchange(false) && onClosed_) {
          onClosed_();
        }
      });

      session_ = framePool_.CreateCaptureSession(item_);
      try {
        if (winrt::Windows::Foundation::Metadata::ApiInformation::IsPropertyPresent(
                L"Windows.Graphics.Capture.GraphicsCaptureSession", L"IsBorderRequired")) {
          session_.IsBorderRequired(false);
        }
      } catch (...) {
        // Optional on older Windows 10 builds.
      }
      try {
        if (winrt::Windows::Foundation::Metadata::ApiInformation::IsPropertyPresent(
                L"Windows.Graphics.Capture.GraphicsCaptureSession", L"IsCursorCaptureEnabled")) {
          session_.IsCursorCaptureEnabled(true);
        }
      } catch (...) {}

      active_.store(true);
      session_.StartCapture();
      return true;
    } catch (const winrt::hresult_error& ex) {
      errorOut = "Exceção WinRT na captura WGC (hr=" +
                 formatHresultHex(static_cast<HRESULT>(ex.code())) + "): " +
                 wideToUtf8(std::wstring(ex.message().c_str()));
      stop();
      return false;
    } catch (const std::exception& ex) {
      errorOut = std::string("Falha na captura WGC: ") + ex.what();
      stop();
      return false;
    } catch (...) {
      errorOut = "Exceção desconhecida ao iniciar captura WGC.";
      stop();
      return false;
    }
  }

  int width() const { return lastSize_.Width; }
  int height() const { return lastSize_.Height; }

  void stop() {
    active_.store(false);
    if (framePool_) {
      try {
        framePool_.FrameArrived(frameArrivedToken_);
      } catch (...) {}
    }
    if (item_) {
      try {
        item_.Closed(closedToken_);
      } catch (...) {}
    }
    if (session_) {
      try {
        session_.Close();
      } catch (...) {}
      session_ = nullptr;
    }
    if (framePool_) {
      try {
        framePool_.Close();
      } catch (...) {}
      framePool_ = nullptr;
    }
    item_ = nullptr;
    winrtDevice_ = nullptr;
  }

 private:
  struct ThreadMmcssGuard {
    HANDLE handle = nullptr;
    ThreadMmcssGuard() {
      DWORD taskIndex = 0;
      handle = AvSetMmThreadCharacteristicsW(L"Games", &taskIndex);
    }
    ~ThreadMmcssGuard() {
      if (handle) AvRevertMmThreadCharacteristics(handle);
    }
  };

  void handleFrameArrived(
      winrt::Windows::Graphics::Capture::Direct3D11CaptureFramePool const& sender) {
    if (!active_.load()) return;
    try {
      thread_local ThreadMmcssGuard mmcssGuard;

      // Drain any queued older WGC frames so heavy DX12 games never stall the 3-buffer pool.
      winrt::Windows::Graphics::Capture::Direct3D11CaptureFrame latestFrame{nullptr};
      while (auto next = sender.TryGetNextFrame()) {
        if (latestFrame) {
          try {
            latestFrame.Close();
          } catch (...) {}
        }
        latestFrame = std::move(next);
      }
      if (!latestFrame) return;

      auto contentSize = latestFrame.ContentSize();
      bool sizeChanged =
          contentSize.Width != lastSize_.Width || contentSize.Height != lastSize_.Height;
      if (sizeChanged && contentSize.Width > 0 && contentSize.Height > 0) {
        lastSize_ = contentSize;
        sender.Recreate(
            winrtDevice_,
            winrt::Windows::Graphics::DirectX::DirectXPixelFormat::B8G8R8A8UIntNormalized,
            kWgcFramePoolBuffers,
            lastSize_);
      }

      auto surface = latestFrame.Surface();
      if (!surface) {
        try {
          latestFrame.Close();
        } catch (...) {}
        return;
      }

      auto access =
          surface.as<Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>();
      ComPtr<ID3D11Texture2D> texture;
      if (SUCCEEDED(access->GetInterface(IID_PPV_ARGS(&texture))) && texture && onFrame_) {
        int64_t tsHns = latestFrame.SystemRelativeTime().count();
        onFrame_(texture.Get(), tsHns);
      }
      try {
        latestFrame.Close();
      } catch (...) {}
    } catch (...) {
      // Transient WinRT surface/device errors during Alt-Tab or DX12 mode switches must not abort.
    }
  }

  winrt::Windows::Graphics::DirectX::Direct3D11::IDirect3DDevice winrtDevice_{nullptr};
  winrt::Windows::Graphics::Capture::GraphicsCaptureItem item_{nullptr};
  winrt::Windows::Graphics::Capture::Direct3D11CaptureFramePool framePool_{nullptr};
  winrt::Windows::Graphics::Capture::GraphicsCaptureSession session_{nullptr};
  winrt::Windows::Graphics::SizeInt32 lastSize_{0, 0};
  winrt::event_token frameArrivedToken_{};
  winrt::event_token closedToken_{};

  FrameCallback onFrame_;
  ClosedCallback onClosed_;
  std::atomic<bool> active_{false};
};

}  // namespace mn_screen
