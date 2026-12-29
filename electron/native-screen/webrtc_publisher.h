#pragma once

#include <rtc/rtc.hpp>

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <memory>
#include <mutex>
#include <random>
#include <string>
#include <thread>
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
      close();
      onOffer_ = std::move(onOffer);
      onState_ = std::move(onState);
      onPli_ = std::move(onPli);
      offerEmitted_.store(false);
      candidateCount_.store(0);
      closing_.store(false);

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

      pc_->onLocalCandidate([this](rtc::Candidate) {
        candidateCount_.fetch_add(1);
      });

      pc_->onGatheringStateChange([this](rtc::PeerConnection::GatheringState state) {
        if (state == rtc::PeerConnection::GatheringState::Complete) {
          emitOfferOnce();
        }
      });

      std::random_device rd;
      uint32_t ssrc = (rd() & 0x7FFFFFFFu) | 0x10000000u;

      rtc::Description::Video media("0", rtc::Description::Direction::SendOnly);
      media.addH264Codec(
          96, "profile-level-id=4d002a;level-asymmetry-allowed=1;packetization-mode=1");
      media.addSSRC(ssrc, "mn-screen");

      track_ = pc_->addTrack(media);

      rtpConfig_ = std::make_shared<rtc::RtpPacketizationConfig>(
          ssrc, "mn-screen", 96, rtc::H264RtpPacketizer::defaultClockRate);
      baseTimestamp_ = rtpConfig_->timestamp;
      hasFirstFrame_ = false;
      hasLastRtpTs_ = false;
      lastRtpTs_ = 0;
      auto packetizer = std::make_shared<rtc::H264RtpPacketizer>(
          rtc::NalUnit::Separator::StartSequence, rtpConfig_);
      srReporter_ = std::make_shared<rtc::RtcpSrReporter>(rtpConfig_);
      packetizer->addToChain(srReporter_);
      auto nackResponder = std::make_shared<rtc::RtcpNackResponder>(2048);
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

      // Match Chromium's bounded ICE gather window so slow TURN TCP/TLS servers or
      // virtual Windows NICs (WSL/VPN/Hyper-V) never stall offer emission past 10s.
      gatherThread_ = std::thread([this]() {
        std::unique_lock<std::mutex> lock(gatherMutex_);
        gatherCv_.wait_for(lock, std::chrono::milliseconds(1500), [this]() {
          return closing_.load() || offerEmitted_.load();
        });
        if (!closing_.load() && !offerEmitted_.load() && candidateCount_.load() > 0) {
          lock.unlock();
          emitOfferOnce();
          return;
        }
        gatherCv_.wait_for(lock, std::chrono::milliseconds(1500), [this]() {
          return closing_.load() || offerEmitted_.load();
        });
        if (!closing_.load() && !offerEmitted_.load()) {
          lock.unlock();
          emitOfferOnce();
        }
      });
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
    (void)timestampHns;
    if (!data || size == 0 || !connected_.load()) return false;
    std::lock_guard<std::mutex> lock(mutex_);
    if (!track_ || !track_->isOpen() || !rtpConfig_) return false;
    try {
      auto now = std::chrono::steady_clock::now();
      if (!hasFirstFrame_) {
        firstFrameAt_ = now;
        hasFirstFrame_ = true;
      }
      int64_t elapsedUs =
          std::chrono::duration_cast<std::chrono::microseconds>(now - firstFrameAt_).count();
      if (elapsedUs < 0) elapsedUs = 0;
      // Preserve libdatachannel's initial startTimestamp so RtcpSrReporter NTP<->RTP stays aligned.
      uint32_t rtpTs = baseTimestamp_ + static_cast<uint32_t>((elapsedUs * 90LL) / 1000LL);
      if (hasLastRtpTs_ && rtpTs == lastRtpTs_) {
        rtpTs += 1;
      } else if (hasLastRtpTs_ && static_cast<int32_t>(rtpTs - lastRtpTs_) < 0) {
        rtpTs = lastRtpTs_ + 1;
      }
      lastRtpTs_ = rtpTs;
      hasLastRtpTs_ = true;
      rtpConfig_->timestamp = rtpTs;

      // Emit periodic RTCP Sender Reports (~1 Hz) so viewer jitter buffers stay smoothly paced.
      if (srReporter_) {
        if (!hasSrTime_ ||
            std::chrono::duration_cast<std::chrono::milliseconds>(now - lastSrAt_).count() >=
                1000) {
          srReporter_->setNeedsToReport();
          lastSrAt_ = now;
          hasSrTime_ = true;
        }
      }

      // Scan Annex-B NALUs to cache SPS (7) / PPS (8) and ensure every IDR (5) carries them.
      bool hasSps = false;
      bool hasPps = false;
      bool hasIdr = false;
      std::vector<uint8_t> spsNal, ppsNal;
      size_t i = 0;
      auto findStart = [&](size_t from, size_t& scLen) -> size_t {
        for (size_t p = from; p + 3 < size; ++p) {
          if (data[p] == 0 && data[p + 1] == 0 && data[p + 2] == 1) {
            scLen = 3;
            return p;
          }
          if (p + 4 < size && data[p] == 0 && data[p + 1] == 0 && data[p + 2] == 0 &&
              data[p + 3] == 1) {
            scLen = 4;
            return p;
          }
        }
        return size;
      };
      size_t scLen = 0;
      size_t nalStart = findStart(0, scLen);
      while (nalStart < size) {
        size_t payloadStart = nalStart + scLen;
        size_t nextScLen = 0;
        size_t nextStart = findStart(payloadStart, nextScLen);
        if (payloadStart < nextStart) {
          uint8_t nalType = data[payloadStart] & 0x1F;
          if (nalType == 7) {
            hasSps = true;
            spsNal.assign(data + nalStart, data + nextStart);
          } else if (nalType == 8) {
            hasPps = true;
            ppsNal.assign(data + nalStart, data + nextStart);
          } else if (nalType == 5) {
            hasIdr = true;
          }
        }
        nalStart = nextStart;
        scLen = nextScLen;
        i = nalStart;
        (void)i;
      }
      if (!spsNal.empty()) cachedSps_ = std::move(spsNal);
      if (!ppsNal.empty()) cachedPps_ = std::move(ppsNal);

      if (hasIdr && (!hasSps || !hasPps) && !cachedSps_.empty() && !cachedPps_.empty()) {
        std::vector<uint8_t> combined;
        combined.reserve(cachedSps_.size() + cachedPps_.size() + size);
        if (!hasSps) combined.insert(combined.end(), cachedSps_.begin(), cachedSps_.end());
        if (!hasPps) combined.insert(combined.end(), cachedPps_.begin(), cachedPps_.end());
        combined.insert(combined.end(), data, data + size);
        track_->send(reinterpret_cast<const std::byte*>(combined.data()), combined.size());
      } else {
        track_->send(reinterpret_cast<const std::byte*>(data), size);
      }
      return true;
    } catch (...) {
      return false;
    }
  }

  void close() {
    closing_.store(true);
    connected_.store(false);
    gatherCv_.notify_all();
    if (gatherThread_.joinable()) {
      if (gatherThread_.get_id() != std::this_thread::get_id()) {
        gatherThread_.join();
      } else {
        gatherThread_.detach();
      }
    }
    std::lock_guard<std::mutex> lock(mutex_);
    baseTimestamp_ = 0;
    hasFirstFrame_ = false;
    hasLastRtpTs_ = false;
    lastRtpTs_ = 0;
    hasSrTime_ = false;
    cachedSps_.clear();
    cachedPps_.clear();
    srReporter_.reset();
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
  void emitOfferOnce() {
    if (closing_.load() || offerEmitted_.exchange(true)) return;
    gatherCv_.notify_all();
    std::string sdp;
    OfferCallback cb;
    {
      std::lock_guard<std::mutex> lock(mutex_);
      if (!pc_) return;
      auto desc = pc_->localDescription();
      if (!desc.has_value()) return;
      sdp = std::string(desc.value());
      cb = onOffer_;
    }
    if (!sdp.empty() && cb) {
      cb(sdp);
    }
  }

  std::mutex mutex_;
  std::mutex gatherMutex_;
  std::condition_variable gatherCv_;
  std::thread gatherThread_;
  std::shared_ptr<rtc::PeerConnection> pc_;
  std::shared_ptr<rtc::Track> track_;
  std::shared_ptr<rtc::RtpPacketizationConfig> rtpConfig_;
  std::shared_ptr<rtc::RtcpSrReporter> srReporter_;
  OfferCallback onOffer_;
  StateCallback onState_;
  PliCallback onPli_;
  std::atomic<bool> offerEmitted_{false};
  std::atomic<bool> closing_{false};
  std::atomic<bool> connected_{false};
  std::atomic<uint32_t> candidateCount_{0};
  uint32_t baseTimestamp_ = 0;
  bool hasFirstFrame_ = false;
  std::chrono::steady_clock::time_point firstFrameAt_{};
  bool hasLastRtpTs_ = false;
  uint32_t lastRtpTs_ = 0;
  bool hasSrTime_ = false;
  std::chrono::steady_clock::time_point lastSrAt_{};
  std::vector<uint8_t> cachedSps_;
  std::vector<uint8_t> cachedPps_;
};

}  // namespace mn_screen
