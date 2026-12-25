'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const tick = () => new Promise((resolve) => setImmediate(resolve));

function createFakeTrack(kind = 'audio', settings = {}) {
  const clones = [];
  const t = {
    kind,
    enabled: true,
    readyState: 'live',
    stops: 0,
    settings: { ...settings },
    clones,
    stop() {
      this.stops++;
      this.readyState = 'ended';
    },
    getSettings() {
      return this.settings;
    },
    async applyConstraints(value) {
      Object.assign(this.settings, value);
    },
    clone() {
      const c = createFakeTrack(kind, this.settings);
      c.enabled = this.enabled;
      clones.push(c);
      return c;
    },
  };
  return t;
}

function createFakeStream(...tracks) {
  let list = [...tracks];
  return {
    getTracks: () => [...list],
    getAudioTracks: () => list.filter((t) => t.kind === 'audio'),
    getVideoTracks: () => list.filter((t) => t.kind === 'video'),
    addTrack(t) {
      if (!list.includes(t)) list.push(t);
    },
    removeTrack(t) {
      list = list.filter((old) => old !== t);
    },
  };
}

function createFakeAudioElement() {
  return {
    srcObject: null,
    volume: 1,
    muted: false,
    paused: true,
    sinkId: '',
    sinkHistory: [],
    playCalls: 0,
    pauseCalls: 0,
    removed: false,
    async setSinkId(id) {
      this.sinkHistory.push(id);
      this.sinkId = id;
    },
    play() {
      this.playCalls++;
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      this.pauseCalls++;
      this.paused = true;
    },
    remove() {
      this.removed = true;
    },
  };
}

function createFakeAudioContext(sampleValue = 160) {
  const sources = [];
  const analysers = [];
  let currentSample = sampleValue;
  const ctx = {
    state: 'running',
    sampleRate: 48000,
    currentTime: 0,
    setSample(val) {
      currentSample = val;
    },
    sources,
    analysers,
    createMediaStreamSource(stream) {
      const node = {
        stream,
        connected: [],
        disconnected: 0,
        connect(dest) {
          this.connected.push(dest);
        },
        disconnect() {
          this.disconnected++;
        },
      };
      sources.push(node);
      return node;
    },
    createAnalyser() {
      const node = {
        fftSize: 256,
        smoothingTimeConstant: 0.5,
        disconnected: 0,
        getByteTimeDomainData(arr) {
          for (let i = 0; i < arr.length; i++) arr[i] = currentSample;
        },
        disconnect() {
          this.disconnected++;
        },
      };
      analysers.push(node);
      return node;
    },
  };
  return ctx;
}

function createFakeProcessor(ctx, mode = 'rnnoise', rawAtUnity = false) {
  const procTrack = createFakeTrack('audio');
  const monitors = [];
  const proc = {
    ctx,
    get track() {
      return this._hasGraph ? procTrack : undefined;
    },
    _hasGraph: !rawAtUnity,
    mode,
    rawAtUnity,
    paused: false,
    pausedHistory: [],
    gains: [],
    voiceGates: [],
    stops: 0,
    monitors,
    ensureGraph() {
      this._hasGraph = true;
      return true;
    },
    setGain(percent) {
      this.gains.push(percent);
      if (percent !== 100) this._hasGraph = true;
    },
    setPaused(value) {
      this.paused = !!value;
      this.pausedHistory.push(this.paused);
    },
    setVoiceGate(config) {
      this.voiceGates.push(config);
    },
    releaseGraph() {
      if (this.rawAtUnity) this._hasGraph = false;
    },
    createMonitor() {
      this._hasGraph = true;
      const monTrack = createFakeTrack('audio');
      const monStream = createFakeStream(monTrack);
      let stopped = false;
      const handle = {
        stream: monStream,
        track: monTrack,
        get stopped() {
          return stopped;
        },
        stop() {
          if (stopped) return;
          stopped = true;
          monTrack.stop();
        },
      };
      monitors.push(handle);
      return handle;
    },
    stop() {
      this.stops++;
      procTrack.stop();
      for (const m of monitors) m.stop();
    },
  };
  return proc;
}

async function setup(t, { joined = false, desktop = true, rawAtUnity = false } = {}) {
  const { createMicrophone } = await import('../src/lib/voice/microphone.ts');
  const { createCallControls } = await import('../src/lib/voice/controls.ts');
  const { createMicTest } = await import('../src/lib/voice/mic-test.ts');

  const call = { joined, generation: 1 };
  const localStream = createFakeStream();
  const audioCtx = createFakeAudioContext(180);
  const storage = new Map();
  const announcements = [];
  const statuses = [];
  const createdAudios = [];
  const rawTracks = [];
  const processors = [];
  const trackChanges = [];
  const frames = new Map();
  let nextFrameId = 1;
  let playbackState = { output: 'spk-1', volume: 80 };
  let unlockCalls = 0;

  let controls;
  const microphone = createMicrophone({
    mediaDevices: {
      getSupportedConstraints: () => ({
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }),
      getUserMedia: async () => {
        const raw = createFakeTrack('audio', { noiseSuppression: true });
        rawTracks.push(raw);
        return createFakeStream(raw);
      },
    },
    getSettings: () => ({
      generation: call.generation,
      enabled: controls.getSnapshot().noiseSuppression,
      nativeOnly:
        controls.getSnapshot().voiceLightMode ||
        (desktop && controls.getSnapshot().noiseEngine === 'native'),
      deviceId: controls.getSnapshot().selectedInput,
      gain: controls.getSnapshot().microphoneVolume,
      muted: controls.isMicrophoneMuted(),
      testing: controls.isMicTestActive(),
      voiceGate: {
        auto: controls.getSnapshot().voiceGateAuto,
        sensitivity: controls.getSnapshot().voiceGateSensitivity,
      },
    }),
    getStream: () => localStream,
    customSuppressionSupported: () => true,
    createProcessor: async (_stream, options) => {
      const mode = !options.enabled ? 'gain-only' : options.nativeOnly ? 'native' : 'rnnoise';
      const proc = createFakeProcessor(audioCtx, mode, rawAtUnity && mode !== 'rnnoise');
      processors.push(proc);
      return proc;
    },
    onTrackChanged: async (change) => {
      trackChanges.push(change);
    },
  });

  controls = createCallControls({
    desktop,
    storage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    call: () => call,
    join: async () => true,
    microphone,
    camera: {
      getSnapshot: () => ({ capture: null, loading: false }),
      acquire: async () => {},
      stop: () => {},
    },
    watchMicrophone: async () => {},
    setDeafened: () => {},
    unlockAudio: () => {
      unlockCalls++;
    },
    announce: () => {
      announcements.push({ joined: call.joined, micMuted: controls.getSnapshot().micMuted });
    },
    restartTelemetry: () => {},
    isSfu: () => false,
    onChange: () => {},
    onStatus: (msg, kind) => statuses.push({ msg, kind }),
  });

  const micTest = createMicTest({
    call: () => call,
    microphone,
    controls,
    playback: {
      getSnapshot: () => ({ ...playbackState }),
    },
    getContext: () => audioCtx,
    unlockAudio: () => {
      unlockCalls++;
    },
    createAudio: () => {
      const el = createFakeAudioElement();
      createdAudios.push(el);
      return el;
    },
    createStream: (track) => createFakeStream(track),
    requestFrame: (cb) => {
      const id = nextFrameId++;
      frames.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      frames.delete(id);
    },
    onStatus: (msg, kind) => statuses.push({ msg, kind }),
  });

  t.after(() => {
    micTest.dispose();
    controls.dispose();
    microphone.dispose();
  });

  const flushFrame = () => {
    const entries = [...frames.entries()];
    frames.clear();
    for (const [, cb] of entries) cb();
  };

  return {
    call,
    localStream,
    audioCtx,
    microphone,
    controls,
    micTest,
    announcements,
    statuses,
    createdAudios,
    rawTracks,
    processors,
    trackChanges,
    playbackState,
    frames,
    flushFrame,
    getUnlockCalls: () => unlockCalls,
  };
}

test('outside a call: acquires mic, plays loopback with VU level, and releases everything on stop', async (t) => {
  const env = await setup(t, { joined: false });

  assert.equal(env.micTest.getSnapshot().active, false);
  assert.equal(env.microphone.getSnapshot().capture, null);

  const started = await env.micTest.start();
  assert.equal(started, true);
  assert.equal(env.micTest.getSnapshot().active, true);
  assert.equal(env.micTest.getSnapshot().loading, false);
  assert.ok(env.getUnlockCalls() >= 1);

  // Mic was acquired and loopback audio was created with output device & volume
  assert.ok(env.microphone.getSnapshot().capture);
  assert.equal(env.createdAudios.length, 1);
  assert.equal(env.createdAudios[0].volume, 0.8);
  assert.equal(env.createdAudios[0].sinkId, 'spk-1');
  assert.equal(env.createdAudios[0].playCalls, 1);

  // Processor is NOT paused during test, and raw track is enabled
  const proc = env.processors[0];
  assert.equal(proc.paused, false);
  assert.equal(env.rawTracks[0].enabled, true);
  assert.equal(proc.monitors.length, 1);
  assert.equal(proc.monitors[0].stopped, false);

  // VU meter emits non-zero level on frame
  env.flushFrame();
  assert.ok(env.micTest.getSnapshot().level > 0, 'VU level should be > 0 when audio is present');

  // Stop test: cleans up audio, analyser, monitor, and stops temporary mic capture
  env.micTest.stop();
  assert.equal(env.micTest.getSnapshot().active, false);
  assert.equal(env.micTest.getSnapshot().level, 0);
  assert.equal(env.createdAudios[0].pauseCalls, 1);
  assert.equal(env.createdAudios[0].srcObject, null);
  assert.equal(env.createdAudios[0].removed, true);
  assert.equal(proc.monitors[0].stopped, true);
  assert.equal(env.frames.size, 0);
  assert.equal(env.audioCtx.analysers[0].disconnected, 1);
  assert.equal(env.audioCtx.sources[0].disconnected, 1);

  // Temporary mic capture is fully released outside call
  assert.equal(env.microphone.getSnapshot().capture, null);
  assert.equal(env.rawTracks[0].stops, 1);
  assert.equal(proc.stops, 1);
});

test('in a call with open mic: mutes call, keeps RNNoise/loopback live without sending audio to call, restores open mic on stop', async (t) => {
  const env = await setup(t, { joined: true, desktop: false });
  await env.microphone.acquire();

  const capture = env.microphone.getSnapshot().capture;
  const proc = env.processors[0];
  assert.equal(env.controls.getSnapshot().micMuted, false);
  assert.equal(capture.outgoingTrack.enabled, true);
  assert.equal(proc.paused, false);

  await env.micTest.start();

  // Call MUST be muted and announced to peers
  assert.equal(env.controls.getSnapshot().micMuted, true);
  assert.equal(env.announcements.at(-1).micMuted, true);
  // Outgoing track sent to SFU/P2P MUST be disabled (silenced)
  assert.equal(capture.outgoingTrack.enabled, false);
  // Raw track MUST stay enabled and RNNoise processor MUST stay unpaused for loopback
  assert.equal(env.rawTracks[0].enabled, true);
  assert.equal(proc.paused, false);
  // Monitor stream is live and separate from outgoingTrack
  assert.equal(proc.monitors.length, 1);
  assert.notEqual(proc.monitors[0].track, capture.outgoingTrack);
  assert.equal(proc.monitors[0].track.enabled, true);

  // Attempting to unmute call while testing is blocked
  assert.equal(env.controls.toggleMute(), false);
  assert.equal(env.controls.getSnapshot().micMuted, true);

  // Stop test: restores open mic state without releasing the call's microphone
  env.micTest.stop();
  assert.equal(env.controls.getSnapshot().micMuted, false);
  assert.equal(env.announcements.at(-1).micMuted, false);
  assert.equal(capture.outgoingTrack.enabled, true);
  assert.equal(env.microphone.getSnapshot().capture, capture);
  assert.equal(env.rawTracks[0].stops, 0);
  assert.equal(proc.monitors[0].stopped, true);
});

test('in a call already muted: keeps call muted on stop and re-pauses RNNoise', async (t) => {
  const env = await setup(t, { joined: true, desktop: false });
  await env.microphone.acquire();
  env.controls.toggleMute();

  const capture = env.microphone.getSnapshot().capture;
  const proc = env.processors[0];
  assert.equal(env.controls.getSnapshot().micMuted, true);
  assert.equal(proc.paused, true);
  assert.equal(capture.outgoingTrack.enabled, false);

  await env.micTest.start();

  // Still muted for call, but RNNoise is unpaused and rawStream enabled for loopback
  assert.equal(env.controls.getSnapshot().micMuted, true);
  assert.equal(capture.outgoingTrack.enabled, false);
  assert.equal(env.rawTracks[0].enabled, true);
  assert.equal(proc.paused, false);

  env.micTest.stop();

  // Must remain muted (never unmute someone who was already muted!) and re-pause RNNoise
  assert.equal(env.controls.getSnapshot().micMuted, true);
  assert.equal(capture.outgoingTrack.enabled, false);
  assert.equal(env.rawTracks[0].enabled, false);
  assert.equal(proc.paused, true);
});

test('live changes during test: device, RNNoise engine, voice gate, output volume/device, and dispose cleanup', async (t) => {
  const env = await setup(t, { joined: false, desktop: true, rawAtUnity: true });

  await env.micTest.start();
  assert.equal(env.processors.length, 1);
  assert.equal(env.createdAudios.length, 1);
  assert.equal(env.createdAudios[0].volume, 0.8);

  // Change output volume and output device live
  env.playbackState.volume = 50;
  env.playbackState.output = 'spk-2';
  env.micTest.syncOutput();
  await tick();
  assert.equal(env.createdAudios[0].volume, 0.5);
  assert.equal(env.createdAudios[0].sinkId, 'spk-2');

  // Switch noise engine to RNNoise while testing outside call -> re-acquires mic & re-attaches loopback
  const switched = await env.controls.setNoiseMode('rnnoise');
  assert.equal(switched, true);
  assert.equal(env.processors.length, 2);
  assert.equal(env.processors[1].mode, 'rnnoise');
  assert.equal(env.processors[1].paused, false);
  assert.equal(env.createdAudios.length, 2);
  assert.equal(env.createdAudios[0].removed, true);
  assert.equal(env.createdAudios[1].sinkId, 'spk-2');

  // Adjust voice gate live
  env.controls.setVoiceGateAuto(false);
  env.controls.setVoiceGateSensitivity(72);
  assert.deepEqual(env.processors[1].voiceGates.at(-1), { auto: false, sensitivity: 72 });

  // Switch input device while testing outside call -> re-acquires mic & re-attaches loopback
  await env.controls.selectInput('mic-usb');
  assert.equal(env.processors.length, 3);
  assert.equal(env.createdAudios.length, 3);
  assert.equal(env.createdAudios[1].removed, true);

  // Dispose cleans up everything
  env.micTest.dispose();
  assert.equal(env.micTest.getSnapshot().active, false);
  assert.equal(env.createdAudios[2].removed, true);
  assert.equal(env.microphone.getSnapshot().capture, null);
  assert.equal(env.processors[2].stops, 1);
});
