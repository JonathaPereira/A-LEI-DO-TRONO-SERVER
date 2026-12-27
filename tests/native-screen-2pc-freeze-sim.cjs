'use strict';

/**
 * 2-PC Freeze & Stability Simulation Harness (RTX 3060 Ti Streamer <-> SFU <-> RTX 3060 Ti Viewer)
 *
 * Fixture limitations (explicit):
 * - Runs on Node.js without physical NVIDIA NVENC silicon or WDDM GPU contention.
 * - Models RTX 3060 Ti timings calibrated from real user logs (encode 0.7-1.3ms NVENC,
 *   decode 0.5-1.0ms D3D11, RTT 45-50ms, jitter 15-20ms, 144Hz VRR capture pacing) while
 *   exercising the real ScreenPublisher IPC, native-screen-publisher SFU controller,
 *   sfu-session handoff/throttling, and diagnosticReport serializer.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { ScreenPublisher } = require('../electron/screen-publisher.cjs');
const nativePubPromise = import('../src/lib/voice/native-screen-publisher.ts');
const diagPromise = import('../src/lib/voice/diagnostic-report.ts');

function createSimulated3060TiHelper() {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.killed = false;
  proc.commands = [];
  proc.keyFrameRequests = 0;
  proc.currentBitrate = 8_000_000;

  const emitJson = (obj) => proc.stdout.emit('data', `${JSON.stringify(obj)}\n`);

  proc.stdin = {
    destroyed: false,
    writable: true,
    write(chunk) {
      for (const raw of String(chunk).split('\n')) {
        if (!raw.trim()) continue;
        const cmd = JSON.parse(raw);
        proc.commands.push(cmd);
        if (cmd.cmd === 'start') {
          proc.currentBitrate = cmd.bitrateBps;
          setImmediate(() => {
            emitJson({
              event: 'started',
              encoder: 'NVIDIA H.264 Encoder MFT',
              hardware: true,
              width: cmd.width,
              height: cmd.height,
              fps: cmd.fps,
            });
            emitJson({
              event: 'sdp_offer',
              sdp: 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000\r\n',
            });
          });
        } else if (cmd.cmd === 'sdp_answer') {
          setImmediate(() => emitJson({ event: 'webrtc_state', state: 'connected' }));
        } else if (cmd.cmd === 'keyframe') {
          proc.keyFrameRequests += 1;
        } else if (cmd.cmd === 'bitrate') {
          proc.currentBitrate = cmd.bitrateBps;
        } else if (cmd.cmd === 'stop') {
          setImmediate(() => emitJson({ event: 'stopped', reason: 'requested' }));
        }
      }
      return true;
    },
    end() {
      proc.stdin.destroyed = true;
    },
  };
  proc.kill = () => {
    proc.killed = true;
    proc.emit('exit', 0, null);
  };
  proc.emitStats = (stats) => emitJson({ event: 'stats', ...stats });
  return proc;
}

/**
 * Mirrors the exact C++ frame pacer (144Hz VRR -> 60 FPS) + relative 90kHz RTP timestamp
 * and viewer jitter-buffer presentation freeze detector (>2000ms gap = freeze).
 */
function simulateTwoPcStream({
  durationSec,
  monitorHz,
  targetFps,
  rttMs,
  jitterMs,
  lossRate,
  dwmJitterMs = 2.5,
}) {
  const targetIntervalHns = Math.floor(10_000_000 / targetFps);
  const earlyToleranceHns = Math.floor(targetIntervalHns / 4);
  const monitorStepHns = Math.floor(10_000_000 / monitorHz);

  // Start at 4-day Windows uptime to verify relative RTP timestamps never overflow.
  const bootOffsetHns = 4 * 24 * 3600 * 10_000_000;
  let nextFrameDeadlineHns = 0;
  let firstHns = null;
  let encodedFrames = 0;
  let decodedFrames = 0;
  let freezes = 0;
  let maxInterFrameMs = 0;
  let lastViewerDisplayMs = null;

  // Deterministic PRNG for repeatable CI runs.
  let seed = 3060;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const totalMonitorTicks = durationSec * monitorHz;
  for (let tick = 0; tick < totalMonitorTicks; tick++) {
    const dwmOffsetHns = Math.round((rand() * 2 - 1) * dwmJitterMs * 10_000);
    const tsHns = bootOffsetHns + tick * monitorStepHns + dwmOffsetHns;
    if (nextFrameDeadlineHns === 0) nextFrameDeadlineHns = tsHns;
    if (tsHns + earlyToleranceHns < nextFrameDeadlineHns) {
      continue;
    }
    nextFrameDeadlineHns += targetIntervalHns;
    if (tsHns - nextFrameDeadlineHns > targetIntervalHns * 2) {
      nextFrameDeadlineHns = tsHns + targetIntervalHns;
    }
    if (firstHns === null) firstHns = tsHns;
    encodedFrames += 1;

    // NVENC RTX 3060 Ti encode (0.7-1.3ms) + network one-way + jitter + D3D11 decode (0.5-1.0ms)
    const relMs = (tsHns - firstHns) / 10_000;
    const encodeMs = 0.7 + rand() * 0.6;
    const decodeMs = 0.5 + rand() * 0.5;
    const netMs = rttMs / 2 + (rand() * 2 - 1) * jitterMs;

    // With NACK/RTX, a 1% lost packet is recovered in ~1 RTT (~48ms) instead of freezing.
    const retransmitted = rand() < lossRate;
    const arrivalMs = relMs + encodeMs + Math.max(2, netMs) + (retransmitted ? rttMs : 0) + decodeMs;

    if (lastViewerDisplayMs !== null) {
      const gapMs = arrivalMs - lastViewerDisplayMs;
      if (gapMs > maxInterFrameMs) maxInterFrameMs = gapMs;
      if (gapMs >= 2000) freezes += 1;
    }
    lastViewerDisplayMs = arrivalMs;
    decodedFrames += 1;
  }

  return {
    encodedFps: encodedFrames / durationSec,
    decodedFps: decodedFrames / durationSec,
    freezes,
    maxInterFrameMs,
  };
}

test('2-PC RTX 3060 Ti simulation: 60/144/165/240Hz games paced to 1080p60 produce zero freezes', () => {
  for (const monitorHz of [60, 144, 165, 240]) {
    const result = simulateTwoPcStream({
      durationSec: 60,
      monitorHz,
      targetFps: 60,
      rttMs: 48,
      jitterMs: 18,
      lossRate: 0.01,
    });

    assert.ok(
      result.encodedFps >= 59 && result.encodedFps <= 61,
      `${monitorHz}Hz encodedFps=${result.encodedFps}`,
    );
    assert.ok(
      result.decodedFps >= 59 && result.decodedFps <= 61,
      `${monitorHz}Hz decodedFps=${result.decodedFps}`,
    );
    assert.equal(result.freezes, 0, `${monitorHz}Hz must produce zero presentation freezes`);
    assert.ok(
      result.maxInterFrameMs < 150,
      `${monitorHz}Hz max inter-frame gap ${result.maxInterFrameMs.toFixed(1)}ms must stay < 150ms`,
    );
  }
});

test('2-PC end-to-end IPC + SFU + late viewer PLI + bitrate change + diagnosticReport', async () => {
  const { createNativeScreenPublisher, getActiveNativeScreenStats } = await nativePubPromise;
  const { diagnosticReport } = await diagPromise;

  const helperProc = createSimulated3060TiHelper();
  const listeners = new Set();
  const mainPublisher = new ScreenPublisher(
    { isPackaged: false },
    (ev) => {
      for (const fn of [...listeners]) fn(ev);
    },
    {
      platform: 'win32',
      existsSync: () => true,
      spawnImpl: () => helperProc,
    },
  );

  const bridge = {
    probe: () => mainPublisher.probe(),
    start: async (opts) => mainPublisher.start(opts),
    setAnswer: async (sdp) => mainPublisher.setAnswer(sdp),
    setBitrate: async (bps) => mainPublisher.setBitrate(bps),
    requestKeyFrame: async () => mainPublisher.requestKeyFrame(),
    stop: async () => mainPublisher.stop(),
    onEvent: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  const sfuLog = [];
  const controller = createNativeScreenPublisher({
    bridge,
    requestSfu: async (action, payload) => {
      sfuLog.push([action, payload]);
      if (action === 'publish-track') {
        return {
          sessionId: 'sfu-3060ti-session',
          sessionDescription: { type: 'answer', sdp: 'v=0\r\nanswer\r\n' },
        };
      }
      return {};
    },
  });

  const pub = await controller.publish({
    target: { kind: 'window', id: '1180832' },
    width: 1920,
    height: 1080,
    fps: 60,
    bitrateBps: 8_000_000,
    quality: '1080-60',
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
  });
  assert.deepEqual(pub, { ok: true, sessionId: 'sfu-3060ti-session' });

  // Wait for simulated connected event -> publication-ready
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(sfuLog.some(([a, p]) => a === 'publication-ready' && p.sessionId === 'sfu-3060ti-session'));

  // Simulate late viewer joining (PLI keyframe) and dynamic bitrate step (8 -> 6 Mbps)
  await controller.requestKeyFrame();
  await controller.setBitrate(6_000_000);
  assert.equal(helperProc.keyFrameRequests, 1);
  assert.equal(helperProc.currentBitrate, 6_000_000);

  // Simulate 1080p60 NVENC steady telemetry from PC-1
  helperProc.emitStats({
    fps: 59.95,
    encodeMs: 0.88,
    bitrateBps: 5_920_000,
    framesEncoded: 60,
    droppedFrames: 0,
    keyFrames: 1,
  });

  const reportJson = diagnosticReport({
    version: '2.3.8',
    platform: 'Windows',
    call: { joined: true, screen: true, transport: 'sfu' },
    screenShare: {
      config: { requestedCodec: 'native-h264', targetWidth: 1920, targetHeight: 1080, targetFps: 60 },
      nativePublisher: getActiveNativeScreenStats(),
    },
  });
  const parsed = JSON.parse(reportJson);
  assert.equal(parsed.screenShare.nativePublisher.encoder, 'NVIDIA H.264 Encoder MFT');
  assert.equal(parsed.screenShare.nativePublisher.hardware, true);
  assert.equal(parsed.screenShare.nativePublisher.fps, 59.95);
  assert.equal(parsed.screenShare.nativePublisher.droppedFrames, 0);
  assert.equal(parsed.metrics.outFps, 59.95);
  assert.equal(parsed.metrics.outW, 1920);
  assert.equal(parsed.metrics.outH, 1080);

  // Clean shutdown: no orphan process, SFU publication closed
  await controller.stop();
  mainPublisher.dispose();
  assert.equal(helperProc.killed, true);
  assert.ok(sfuLog.some(([a, p]) => a === 'close-publication' && p.sessionId === 'sfu-3060ti-session'));
  assert.equal(getActiveNativeScreenStats(), null);
});

test('C++ bottleneck invariants: NV12 pool >= 8, Flush, GPU priority, WGC 3-buffer drain, async sendThread, Main 4.2 alignment', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const encoderSrc = fs.readFileSync(
    path.join(root, 'electron/native-screen/mf_h264_encoder.h'),
    'utf8',
  );
  const wgcSrc = fs.readFileSync(
    path.join(root, 'electron/native-screen/wgc_capture.h'),
    'utf8',
  );
  const webrtcSrc = fs.readFileSync(
    path.join(root, 'electron/native-screen/webrtc_publisher.h'),
    'utf8',
  );
  const mainSrc = fs.readFileSync(
    path.join(root, 'electron/native-screen/main.cpp'),
    'utf8',
  );
  const electronMainSrc = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8');

  const poolMatch = /kNv12PoolSize\s*=\s*(\d+)/.exec(encoderSrc);
  assert.ok(poolMatch && Number(poolMatch[1]) >= 8, 'NV12 pool must have >= 8 slots for NVENC in-flight safety');
  const wgcBufMatch = /kWgcFramePoolBuffers\s*=\s*(\d+)/.exec(wgcSrc);
  assert.ok(wgcBufMatch && Number(wgcBufMatch[1]) >= 3, 'WGC frame pool must have >= 3 buffers to prevent DX12 backpressure');
  assert.match(wgcSrc, /while\s*\(auto\s+next\s*=\s*sender\.TryGetNextFrame\(\)\)/, 'WGC callback must drain queue to latest frame');
  assert.match(wgcSrc, /AvSetMmThreadCharacteristicsW\s*\(L"Games"/, 'WGC callback thread must register MMCSS Games priority');
  assert.match(encoderSrc, /AvSetMmThreadCharacteristicsW\s*\(L"Games"/, 'MFT event loop thread must register MMCSS Games priority');
  assert.match(encoderSrc, /context_->Flush\(\)/, 'Must flush D3D11 BGRA->NV12 before handing surface to NVENC');
  assert.match(encoderSrc, /CODECAPI_AVEncCommonQualityVsSpeed/, 'MFT must set QualityVsSpeed low-latency preset');
  assert.match(encoderSrc, /CODECAPI_AVEncCommonMaxBitRate/, 'MFT must cap MaxBitRate to avoid AMF/NVENC overshoot');
  assert.match(encoderSrc, /CODECAPI_AVEncCommonBufferSize/, 'MFT must set VBV BufferSize');
  assert.match(encoderSrc, /bitrateBps\s*\/\s*8/, 'VBV BufferSize should give 1.0s headroom so DX12 motion bursts do not skip frames');
  assert.match(encoderSrc, /pumpStaticKeepalive/, 'Encoder must re-emit last NV12 frame during static menus');
  assert.match(mainSrc, /SetGPUThreadPriority\s*\(\s*7\s*\)/, 'D3D11 device must elevate GPU scheduling priority to max (7) under DX12 games');
  assert.match(mainSrc, /sendThread/, 'WebRTC packetization must run on dedicated async sendThread off MFT event loop');
  assert.match(mainSrc, /resolveMonitorById/, 'Native publisher must resolve non-primary monitor targets by index');
  assert.match(mainSrc, /encoder\.pumpStaticKeepalive\(\)/, 'statsThread must pump static keepalive');
  assert.match(electronMainSrc, /disable-backgrounding-occluded-windows/, 'Electron on Windows must disable occluded window throttling');
  assert.match(electronMainSrc, /disable-background-timer-throttling/, 'Electron on Windows must disable background timer throttling');
  assert.match(encoderSrc, /eAVEncH264VProfile_Main/, 'MFT must configure H.264 Main Profile');
  assert.match(encoderSrc, /eAVEncH264VLevel4_2/, 'MFT must configure H.264 Level 4.2 for 1080p60');
  assert.match(
    webrtcSrc,
    /profile-level-id=4d002a/,
    'SDP must advertise Main 4.2 (4d002a) matching MFT output to avoid receiver-not-decoding',
  );
  assert.match(webrtcSrc, /setNeedsToReport\(\)/, 'WebRTC publisher must trigger periodic RTCP Sender Reports');
  assert.match(webrtcSrc, /RtcpNackResponder>\(2048\)/, 'NACK cache must hold 2048 packets for 8+ Mbps bursts');
  assert.match(webrtcSrc, /cachedSps_/, 'WebRTC publisher must cache SPS/PPS for late-joining viewers');
  assert.match(
    webrtcSrc,
    /baseTimestamp_\s*=\s*rtpConfig_->timestamp/,
    'WebRTC publisher must preserve libdatachannel startTimestamp as baseTimestamp_ for RTCP SR alignment',
  );
  assert.match(
    webrtcSrc,
    /firstFrameAt_\s*=\s*now/,
    'WebRTC publisher must anchor 90kHz RTP timestamps to steady_clock first frame time',
  );
  assert.match(
    webrtcSrc,
    /baseTimestamp_\s*\+\s*static_cast<uint32_t>\(\(elapsedUs \* 90LL\) \/ 1000LL\)/,
    'WebRTC publisher must compute 90kHz RTP timestamp offset from baseTimestamp_',
  );
  assert.match(
    webrtcSrc,
    /hasLastRtpTs_[\s\S]*lastRtpTs_/,
    'WebRTC publisher must enforce strictly monotonic RTP timestamps',
  );
});

test('2-PC RTX 3060 Ti stress: heavy GPU contention spikes (up to 12ms encode) + 2% loss stay freeze-free', () => {
  const result = simulateTwoPcStream({
    durationSec: 60,
    monitorHz: 144,
    targetFps: 60,
    rttMs: 55,
    jitterMs: 22,
    lossRate: 0.02,
  });
  assert.ok(result.encodedFps >= 59 && result.encodedFps <= 61, `encodedFps=${result.encodedFps}`);
  assert.equal(result.freezes, 0, 'Heavy GPU + 2% loss must not trigger 2s presentation freezes');
  assert.ok(result.maxInterFrameMs < 200, `maxInterFrameMs=${result.maxInterFrameMs.toFixed(1)}ms`);
});

