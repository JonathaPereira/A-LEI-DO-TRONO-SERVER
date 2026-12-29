'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const modulePromise = import('../src/lib/voice/active-screen-codec.ts');

test('resolveActiveScreenCodec returns null when not sharing', async () => {
  const { resolveActiveScreenCodec } = await modulePromise;
  const info = resolveActiveScreenCodec({
    sharing: false,
    requestedCodec: 'native-h264',
    nativeStats: null,
    nativeFallbackReason: null,
    localTrackId: null,
    streams: [],
  });
  assert.equal(info, null);
});

test('resolveActiveScreenCodec reports active native GPU H.264 truthfully', async () => {
  const { resolveActiveScreenCodec } = await modulePromise;
  const info = resolveActiveScreenCodec({
    sharing: true,
    requestedCodec: 'native-h264',
    nativeStats: {
      encoder: 'NVIDIA H.264 Encoder MFT',
      hardware: true,
      width: 1920,
      height: 1080,
      fps: 59.8,
      encodeMs: 1.15,
      bitrateBps: 7_800_000,
      framesEncoded: 120,
      droppedFrames: 0,
      keyFrames: 2,
      state: 'connected',
    },
    nativeFallbackReason: null,
    localTrackId: 'track-1',
    streams: [],
  });
  assert.ok(info);
  assert.equal(info.label, 'Nativo GPU · H.264');
  assert.equal(info.tone, 'native');
  assert.equal(info.native, true);
  assert.equal(info.fallback, false);
  assert.match(info.detail, /NVIDIA H\.264 Encoder MFT/);
  assert.match(info.detail, /60 FPS/);
});

test('resolveActiveScreenCodec flags silent fallback from native-h264 to VP9 CPU with exact reason', async () => {
  const { resolveActiveScreenCodec } = await modulePromise;
  const info = resolveActiveScreenCodec({
    sharing: true,
    requestedCodec: 'native-h264',
    nativeStats: null,
    nativeFallbackReason: 'Tempo esgotado aguardando SDP do transmissor nativo.',
    localTrackId: 'track-screen-1',
    streams: [
      {
        streamKey: 'sfu-pub:screen:1',
        pcKey: 'sfu-pub:screen',
        direction: 'outbound',
        mid: '0',
        rid: null,
        trackId: 'track-screen-1',
        pcState: 'connected',
        iceState: 'connected',
        width: 1920,
        height: 1080,
        fps: 55,
        bitrateBps: 2_000_000,
        targetBitrateBps: 8_000_000,
        encodeMs: 2.8,
        decodeMs: null,
        sendDelayMs: 0,
        bufferMs: null,
        minBufferMs: null,
        jitterMs: null,
        lossPct: null,
        avgQp: 8,
        codec: 'video/VP9',
        codecProfile: 'profile-id=0',
        implementation: 'libvpx',
        hardwareAccelerated: false,
        scalabilityMode: null,
        limiter: 'none',
        resolutionChanges: 0,
        limitationDurationsMs: null,
        framesEncoded: 55,
        framesSent: 55,
        framesReceived: null,
        framesDecoded: null,
        droppedFrames: null,
        freezeCount: null,
        freezeMs: null,
        pauseCount: null,
        pauseMs: null,
        packetsDelta: 250,
        packetsLost: null,
        retransmittedPackets: 1,
        nackCount: 0,
        pliCount: 0,
        firCount: 0,
        keyFrames: 0,
        stalled: false,
        stallMs: 0,
        cause: null,
      },
    ],
  });
  assert.ok(info);
  assert.equal(info.label, 'VP9 · CPU · fallback');
  assert.equal(info.tone, 'fallback');
  assert.equal(info.native, false);
  assert.equal(info.fallback, true);
  assert.match(info.detail, /Tempo esgotado aguardando SDP/);
  assert.match(info.detail, /libvpx/);
});

test('resolveActiveScreenCodec shows normal WebRTC GPU codec when requested explicitly', async () => {
  const { resolveActiveScreenCodec } = await modulePromise;
  const info = resolveActiveScreenCodec({
    sharing: true,
    requestedCodec: 'h264',
    nativeStats: null,
    nativeFallbackReason: null,
    localTrackId: 'track-screen-2',
    streams: [
      {
        streamKey: 'sfu-pub:screen:2',
        pcKey: 'sfu-pub:screen',
        direction: 'outbound',
        mid: '0',
        rid: null,
        trackId: 'track-screen-2',
        pcState: 'connected',
        iceState: 'connected',
        width: 1920,
        height: 1080,
        fps: 60,
        bitrateBps: 7_500_000,
        targetBitrateBps: 8_000_000,
        encodeMs: 1.4,
        decodeMs: null,
        sendDelayMs: 0,
        bufferMs: null,
        minBufferMs: null,
        jitterMs: null,
        lossPct: null,
        avgQp: 18,
        codec: 'video/H264',
        codecProfile: 'profile-level-id=42e01f',
        implementation: 'ExternalEncoder',
        hardwareAccelerated: true,
        scalabilityMode: null,
        limiter: 'none',
        resolutionChanges: 0,
        limitationDurationsMs: null,
        framesEncoded: 60,
        framesSent: 60,
        framesReceived: null,
        framesDecoded: null,
        droppedFrames: null,
        freezeCount: null,
        freezeMs: null,
        pauseCount: null,
        pauseMs: null,
        packetsDelta: 600,
        packetsLost: null,
        retransmittedPackets: 0,
        nackCount: 0,
        pliCount: 0,
        firCount: 0,
        keyFrames: 0,
        stalled: false,
        stallMs: 0,
        cause: null,
      },
    ],
  });
  assert.ok(info);
  assert.equal(info.label, 'H.264 · GPU');
  assert.equal(info.tone, 'hardware');
  assert.equal(info.fallback, false);
});
