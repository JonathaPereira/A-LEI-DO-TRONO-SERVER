'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  PROTOCOL_VERSION,
  encodeCommand,
  parseEventLine,
  createLineSplitter,
  normalizeStartCommand,
} = require('../electron/screen-publisher-protocol.cjs');

test('normalizeStartCommand validates and clamps screen capture parameters', () => {
  const cmd = normalizeStartCommand({
    target: { kind: 'window', id: '0x001204A0' },
    width: 1920,
    height: 1080,
    fps: 60,
    bitrateBps: 8_000_000,
    codec: 'h264',
  });

  assert.deepEqual(cmd, {
    cmd: 'start',
    target: { kind: 'window', id: '0x001204A0' },
    width: 1920,
    height: 1080,
    fps: 60,
    bitrateBps: 8_000_000,
    codec: 'h264',
  });

  // Odd dimensions are rounded down to even for NV12/H.264 encoders; fps/bitrate clamped safely.
  const clamped = normalizeStartCommand({
    target: { kind: 'monitor', id: 'primary' },
    width: 1365,
    height: 767,
    fps: 240,
    bitrateBps: 99_000_000,
  });
  assert.equal(clamped.width, 1364);
  assert.equal(clamped.height, 766);
  assert.equal(clamped.fps, 120);
  assert.equal(clamped.bitrateBps, 25_000_000);
  assert.equal(clamped.codec, 'h264');

  assert.throws(() => normalizeStartCommand({ target: { kind: 'invalid', id: '1' } }), /target/);
  assert.throws(() => normalizeStartCommand({ target: { kind: 'window', id: '' } }), /target/);
});

test('encodeCommand produces newline-delimited JSON and rejects unknown commands', () => {
  const line = encodeCommand({ cmd: 'keyframe' });
  assert.equal(line, '{"cmd":"keyframe"}\n');

  const bitrateLine = encodeCommand({ cmd: 'bitrate', bitrateBps: 4_500_000 });
  assert.deepEqual(JSON.parse(bitrateLine), { cmd: 'bitrate', bitrateBps: 4_500_000 });

  assert.throws(() => encodeCommand({ cmd: 'exec_shell' }), /comando/i);
  assert.throws(() => encodeCommand({ cmd: 'bitrate', bitrateBps: -10 }), /bitrate/i);
});

test('parseEventLine parses valid helper events and rejects malformed or unknown lines', () => {
  assert.equal(typeof PROTOCOL_VERSION, 'string');

  const ready = parseEventLine(
    '{"event":"ready","version":"1.0.0","d3d11":true,"wgc":true,"encoders":["NVIDIA H.264 Encoder MFT"]}',
  );
  assert.equal(ready.ok, true);
  assert.equal(ready.value.event, 'ready');
  assert.deepEqual(ready.value.encoders, ['NVIDIA H.264 Encoder MFT']);

  const stats = parseEventLine(
    '{"event":"stats","fps":59.8,"encodeMs":0.82,"bitrateBps":7800000,"framesEncoded":60,"droppedFrames":0,"keyFrames":1}',
  );
  assert.equal(stats.ok, true);
  assert.equal(stats.value.fps, 59.8);

  const stateEv = parseEventLine('{"event":"webrtc_state","state":"connected"}');
  assert.equal(stateEv.ok, true);
  assert.equal(stateEv.value.state, 'connected');

  const withIce = normalizeStartCommand({
    target: { kind: 'monitor', id: 'primary' },
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
  });
  assert.deepEqual(withIce.iceServers, [{ urls: ['stun:stun.cloudflare.com:3478'] }]);

  const badJson = parseEventLine('not-json');
  assert.equal(badJson.ok, false);

  const unknownEvent = parseEventLine('{"event":"mystery"}');
  assert.equal(unknownEvent.ok, false);
});

test('createLineSplitter reassembles partial chunks and ignores blank lines', () => {
  const received = [];
  const push = createLineSplitter((line) => received.push(line));

  push('{"event":"rea');
  assert.equal(received.length, 0);
  push('dy"}\r\n\n{"event":"stats"}\n{"event":"sto');
  assert.deepEqual(received, ['{"event":"ready"}', '{"event":"stats"}']);
  push('pped"}\n');
  assert.deepEqual(received, ['{"event":"ready"}', '{"event":"stats"}', '{"event":"stopped"}']);
});
