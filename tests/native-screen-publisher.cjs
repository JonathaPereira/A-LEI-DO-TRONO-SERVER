'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const modulePromise = import('../src/lib/voice/native-screen-publisher.ts');

function createFakeBridge() {
  const listeners = new Set();
  const calls = [];
  return {
    calls,
    emit(ev) {
      for (const fn of [...listeners]) fn(ev);
    },
    async probe() {
      calls.push(['probe']);
      return {
        available: true,
        d3d11: true,
        wgc: true,
        encoders: ['NVIDIA H.264 Encoder MFT'],
      };
    },
    async start(opts) {
      calls.push(['start', opts]);
      return { ok: true };
    },
    async setAnswer(sdp) {
      calls.push(['setAnswer', sdp]);
      return { ok: true };
    },
    async setBitrate(bps) {
      calls.push(['setBitrate', bps]);
      return { ok: true };
    },
    async requestKeyFrame() {
      calls.push(['requestKeyFrame']);
      return { ok: true };
    },
    async stop() {
      calls.push(['stop']);
      return { ok: true };
    },
    onEvent(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

test('nativeScreenPublisher negotiates SDP, marks ready and reports stats', async () => {
  const { createNativeScreenPublisher } = await modulePromise;
  const bridge = createFakeBridge();
  const sfuCalls = [];
  const statsHistory = [];

  const controller = createNativeScreenPublisher({
    bridge,
    requestSfu: async (action, payload) => {
      sfuCalls.push([action, payload]);
      if (action === 'publish-track') {
        return {
          sessionId: 'cf-screen-1',
          sessionDescription: { type: 'answer', sdp: 'v=0\r\nanswer\r\n' },
        };
      }
      return {};
    },
    onStats: (s) => statsHistory.push(s),
  });

  const probe = await controller.probe();
  assert.equal(probe.available, true);
  assert.deepEqual(probe.encoders, ['NVIDIA H.264 Encoder MFT']);

  const publishPromise = controller.publish({
    target: { kind: 'monitor', id: 'primary' },
    width: 1920,
    height: 1080,
    fps: 60,
    bitrateBps: 8_000_000,
    quality: '1080-60',
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
  });

  await new Promise((r) => setImmediate(r));
  bridge.emit({
    event: 'started',
    encoder: 'NVIDIA H.264 Encoder MFT',
    hardware: true,
    width: 1920,
    height: 1080,
    fps: 60,
  });
  bridge.emit({ event: 'sdp_offer', sdp: 'v=0\r\noffer\r\n' });

  const result = await publishPromise;
  assert.deepEqual(result, { ok: true, sessionId: 'cf-screen-1' });
  assert.equal(sfuCalls[0][0], 'publish-track');
  assert.equal(sfuCalls[0][1].kind, 'screen');
  assert.equal(sfuCalls[0][1].mid, '0');
  assert.ok(bridge.calls.some(([c, arg]) => c === 'setAnswer' && arg === 'v=0\r\nanswer\r\n'));

  bridge.emit({ event: 'webrtc_state', state: 'connected' });
  await new Promise((r) => setImmediate(r));
  assert.equal(sfuCalls[1][0], 'publication-ready');
  assert.equal(sfuCalls[1][1].sessionId, 'cf-screen-1');

  bridge.emit({
    event: 'stats',
    fps: 59.9,
    encodeMs: 0.72,
    bitrateBps: 7_850_000,
    framesEncoded: 60,
    droppedFrames: 0,
    keyFrames: 1,
  });
  const latest = controller.getStats();
  assert.equal(latest.encoder, 'NVIDIA H.264 Encoder MFT');
  assert.equal(latest.hardware, true);
  assert.equal(latest.fps, 59.9);

  await controller.stop();
  assert.equal(controller.getSessionId(), null);
  assert.equal(sfuCalls[2][0], 'close-publication');
  assert.equal(sfuCalls[2][1].sessionId, 'cf-screen-1');
  assert.equal(statsHistory.at(-1), null);
});

test('nativeScreenPublisher cleans up and returns ok:false on HW error', async () => {
  const { createNativeScreenPublisher } = await modulePromise;
  const bridge = createFakeBridge();
  const sfuCalls = [];

  const controller = createNativeScreenPublisher({
    bridge,
    requestSfu: async (action, payload) => {
      sfuCalls.push([action, payload]);
      return {};
    },
  });

  const publishPromise = controller.publish({
    target: { kind: 'monitor', id: 'primary' },
    width: 1920,
    height: 1080,
    fps: 60,
    bitrateBps: 8_000_000,
    quality: '1080-60',
  });

  await new Promise((r) => setImmediate(r));
  bridge.emit({
    event: 'error',
    code: 'NO_HW_ENCODER',
    message: 'Nenhum codificador H.264 por hardware encontrado.',
    fatal: true,
  });

  const result = await publishPromise;
  assert.equal(result.ok, false);
  assert.match(result.reason, /hardware/i);
  assert.equal(sfuCalls.length, 0);
  assert.ok(bridge.calls.some(([c]) => c === 'stop'));
});

test('parseDesktopCaptureTarget preserves secondary monitor indices and window handles', async () => {
  const { parseDesktopCaptureTarget } = await modulePromise;
  assert.deepEqual(parseDesktopCaptureTarget('screen:0:0'), {
    kind: 'monitor',
    id: 'primary',
  });
  assert.deepEqual(parseDesktopCaptureTarget('screen:1:0'), {
    kind: 'monitor',
    id: '1',
  });
  assert.deepEqual(parseDesktopCaptureTarget('window:4242:0'), {
    kind: 'window',
    id: '4242',
  });
});
