#pragma once

#include <rtc/rtc.hpp>

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <memory>
#include <mutex>
#include <random>
#include <string>
#include <vector>

namespace mn_screen {

struct IceServerConfig {
  std::string url;
  std::string username;
  std::string credential;
};

class WebRtcH264Publisher {
 public:
  using OfferCallback = std::function<void(const std::string& sdp)>;
  using StateCallback = std::function<void(const std::string& state)>;
  using PliCallback = std::function<void()>;

  ~WebRtcH264Publisher() { close(); }

  bool start(
      const std::vector<IceServerConfig>& iceServers,
      OfferCallback onOffer,
      StateCallback onState,
      PliCallback onPli,
      std::string& errorOut) {
    try {
      onOffer_ = std::move(onOffer);
      onState_ = std::move(onState);
      onPli_ = std::move(onPli);

      rtc::Configuration config;
      config.disableAutoNegotiation = true;
      for (const auto& entry : iceServers) {
        if (entry.url.empty()) continue;
        try {
          rtc::IceServer server(entry.url);
          if (!entry.username.empty()) server.username = entry.username;
          if (!entry.credential.empty()) server.password = entry.credential;
          config.iceServers.push_back(std::move(server));
        } catch (...) {
          // Skip malformed ICE server URI rather than failing the whole session.
        }
      }

      pc_ = std::make_shared<rtc::PeerConnection>(config);

      pc_->onStateChange([this](rtc::PeerConnection::State state) {
        std::string label = "connecting";
        switch (state) {
          case rtc::PeerConnection::State::New: label = "new"; break;
          case rtc::PeerConnection::State::Connecting: label = "connecting"; break;
          case rtc::PeerConnection::State::Connected: label = "connected"; break;
          case rtc::PeerConnection::State::Disconnected: label = "disconnected"; break;
          case rtc::PeerConnection::State::Failed: label = "failed"; break;
          case rtc::PeerConnection::State::Closed: label = "closed"; break;
        }
        connected_.store(state == rtc::PeerConnection::State::Connected);
        if (onState_) onState_(label);
      });

      pc_->onGatheringStateChange([this](rtc::PeerConnection::GatheringState state) {
        if (state == rtc::PeerConnection::GatheringState::Complete &&
            !offerEmitted_.exchange(true)) {
          auto desc = pc_->localDescription();
          if (desc.has_value() && onOffer_) {
            onOffer_(std::string(desc.value()));
          }
        }
      });

      std::random_device rd;
      uint32_t ssrc = (rd() & 0x7FFFFFFFu) | 0x10000000u;

      rtc::Description::Video media("0", rtc::Description::Direction::SendOnly);
      media.addH264Codec(96);
      media.addSSRC(ssrc, "mn-screen");

      track_ = pc_->addTrack(media);

      rtpConfig_ = std::make_shared<rtc::RtpPacketizationConfig>(
          ssrc, "mn-screen", 96, rtc::H264RtpPacketizer::defaultClockRate);
      auto packetizer = std::make_shared<rtc::H264RtpPacketizer>(
          rtc::NalUnit::Separator::StartSequence, rtpConfig_);
      auto srReporter = std::make_shared<rtc::RtcpSrReporter>(rtpConfig_);
      packetizer->addToChain(srReporter);
      auto nackResponder = std::make_shared<rtc::RtcpNackResponder>();
      packetizer->addToChain(nackResponder);
      auto pliHandler = std::make_shared<rtc::PliHandler>([this]() {
        if (onPli_) onPli_();
      });
      packetizer->addToChain(pliHandler);

      track_->setMediaHandler(packetizer);
      track_->onOpen([this]() {
        if (onPli_) onPli_();
      });

      pc_->setLocalDescription();
      return true;
    } catch (const std::exception& ex) {
      errorOut = std::string("Falha ao iniciar WebRTC nativo: ") + ex.what();
      close();
      return false;
    }
  }

  bool setRemoteAnswer(const std::string& answerSdp, std::string& errorOut) {
    std::lock_guard<std::mutex> lock(mutex_);
    if (!pc_) {
      errorOut = "PeerConnection não inicializada.";
      return false;
    }
    try {
      pc_->setRemoteDescription(rtc::Description(answerSdp, rtc::Description::Type::Answer));
      return true;
    } catch (const std::exception& ex) {
      errorOut = std::string("Falha ao aplicar SDP answer: ") + ex.what();
      return false;
    }
  }

  bool sendH264Frame(const uint8_t* data, size_t size, int64_t timestampHns) {
    if (!data || size == 0 || !connected_.load()) return false;
    std::lock_guard<std::mutex> lock(mutex_);
    if (!track_ || !track_->isOpen() || !rtpConfig_) return false;
    try {
      // Convert 100ns units to 90kHz RTP clock: (tsHns * 9) / 1000.
      rtpConfig_->timestamp = static_cast<uint32_t>((timestampHns * 9LL) / 1000LL);
      track_->send(reinterpret_cast<const std::byte*>(data), size);
      return true;
    } catch (...) {
      return false;
    }
  }

  void close() {
    connected_.store(false);
    std::lock_guard<std::mutex> lock(mutex_);
    if (track_) {
      try {
        track_->close();
      } catch (...) {}
      track_.reset();
    }
    if (pc_) {
      try {
        pc_->close();
      } catch (...) {}
      pc_.reset();
    }
    rtpConfig_.reset();
  }

 private:
  std::mutex mutex_;
  std::shared_ptr<rtc::PeerConnection> pc_;
  std::shared_ptr<rtc::Track> track_;
  std::shared_ptr<rtc::RtpPacketizationConfig> rtpConfig_;
  OfferCallback onOffer_;
  StateCallback onState_;
  PliCallback onPli_;
  std::atomic<bool> offerEmitted_{false};
  std::atomic<bool> connected_{false};
};

}  // namespace mn_screen
