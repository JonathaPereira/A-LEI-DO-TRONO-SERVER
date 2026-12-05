'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const pttModulePromise = import('../src/lib/voice/push-to-talk.ts');
const controlsModulePromise = import('../src/lib/voice/controls.ts');
const settingsModulePromise = import('../src/lib/voice/settings.ts');
const { DesktopPushToTalk, virtualKeyForPttCode } = require('../electron/push-to-talk.cjs');

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function createFakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, due: now + ms });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, entry] of [...timers.entries()]) {
        if (entry.due <= now) {
          timers.delete(id);
          entry.fn();
        }
      }
    },
    pendingCount: () => timers.size,
  };
}

function createFakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

test('PTT preferences: defaults, persistence, clamping and key formatting', async (t) => {
  const {
    createPushToTalk,
    formatPttKeyLabel,
    PTT_STORAGE_KEYS,
  } = await pttModulePromise;

  const storage = createMemoryStorage();
  const ptt = createPushToTalk({
    storage,
    canTransmit: () => false,
    onTransmitChange: () => {},
  });
  t.after(ptt.dispose);

  assert.equal(ptt.getSnapshot().mode, 'vad');
  assert.equal(ptt.getSnapshot().key, 'KeyV');
  assert.equal(ptt.getSnapshot().keyLabel, 'V');
  assert.equal(ptt.getSnapshot().releaseDelayMs, 200);
  assert.equal(ptt.isInputSuppressed(), false);

  assert.equal(ptt.setMode('ptt'), true);
  assert.equal(ptt.setKey('Space'), true);
  assert.equal(ptt.setReleaseDelay(250), true);
  assert.equal(storage.getItem(PTT_STORAGE_KEYS.mode), 'ptt');
  assert.equal(storage.getItem(PTT_STORAGE_KEYS.key), 'Space');
  assert.equal(storage.getItem(PTT_STORAGE_KEYS.releaseDelayMs), '250');
  assert.equal(ptt.getSnapshot().keyLabel, 'Espaço');
  assert.equal(ptt.isInputSuppressed(), true);

  // Invalid mode/key rejected; release delay clamped to [0, 1000]
  assert.equal(ptt.setMode('invalid'), false);
  assert.equal(ptt.setKey('Escape'), false);
  assert.equal(ptt.setReleaseDelay(9999), true);
  assert.equal(ptt.getSnapshot().releaseDelayMs, 1000);
  assert.equal(ptt.setReleaseDelay(-50), true);
  assert.equal(ptt.getSnapshot().releaseDelayMs, 0);

  // Restores persisted preferences on new instance
  const restored = createPushToTalk({
    storage: createMemoryStorage({
      [PTT_STORAGE_KEYS.mode]: 'ptt',
      [PTT_STORAGE_KEYS.key]: 'MouseBack',
      [PTT_STORAGE_KEYS.releaseDelayMs]: '175',
    }),
    canTransmit: () => true,
    onTransmitChange: () => {},
  });
  t.after(restored.dispose);
  assert.equal(restored.getSnapshot().mode, 'ptt');
  assert.equal(restored.getSnapshot().key, 'MouseBack');
  assert.equal(restored.getSnapshot().keyLabel, 'Mouse 4 (Voltar)');
  assert.equal(restored.getSnapshot().releaseDelayMs, 175);
  assert.equal(formatPttKeyLabel('ControlLeft'), 'Ctrl Esq');
});

test('PTT activation, release delay, re-press cancellation and editable target suppression', async (t) => {
  const { createPushToTalk, PTT_STORAGE_KEYS } = await pttModulePromise;
  const clock = createFakeClock();
  const win = createFakeTarget();
  const doc = Object.assign(createFakeTarget(), { hidden: false });
  const transitions = [];
  let canTalk = true;

  const ptt = createPushToTalk({
    storage: createMemoryStorage({
      [PTT_STORAGE_KEYS.mode]: 'ptt',
      [PTT_STORAGE_KEYS.key]: 'KeyV',
      [PTT_STORAGE_KEYS.releaseDelayMs]: '200',
    }),
    canTransmit: () => canTalk,
    onTransmitChange: (active) => transitions.push(active),
    windowEvents: win,
    documentEvents: doc,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  ptt.start();
  t.after(ptt.dispose);

  // Ignored while typing inside input/textarea/contenteditable
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'INPUT' } });
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'TEXTAREA' } });
  win.dispatch('keydown', {
    code: 'KeyV',
    repeat: false,
    target: { tagName: 'DIV', isContentEditable: true },
  });
  assert.equal(ptt.getSnapshot().active, false);
  assert.deepEqual(transitions, []);

  // Pressing outside inputs opens mic immediately
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().pressed, true);
  assert.equal(ptt.getSnapshot().active, true);
  assert.equal(ptt.isInputSuppressed(), false);
  assert.deepEqual(transitions, [true]);

  // Releasing keeps mic open for releaseDelayMs (200ms)
  win.dispatch('keyup', { code: 'KeyV', target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().pressed, false);
  assert.equal(ptt.getSnapshot().active, true);
  clock.advance(150);
  assert.equal(ptt.getSnapshot().active, true);

  // Re-pressing before 200ms cancels the pending close without dropping audio
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  clock.advance(100);
  assert.equal(ptt.getSnapshot().active, true);
  assert.deepEqual(transitions, [true]);

  // Final release closes after 200ms
  win.dispatch('keyup', { code: 'KeyV', target: { tagName: 'BODY' } });
  clock.advance(199);
  assert.equal(ptt.getSnapshot().active, true);
  clock.advance(1);
  assert.equal(ptt.getSnapshot().active, false);
  assert.equal(ptt.isInputSuppressed(), true);
  assert.deepEqual(transitions, [true, false]);

  // Key recording suppresses activation
  ptt.setRecording(true);
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().active, false);
  ptt.setRecording(false);
});

test('PTT cleanup on blur, visibilitychange, call leave, account switch and manual mute/deafen', async (t) => {
  const { createPushToTalk, PTT_STORAGE_KEYS } = await pttModulePromise;
  const { createCallControls } = await controlsModulePromise;
  const clock = createFakeClock();
  const win = createFakeTarget();
  const doc = Object.assign(createFakeTarget(), { hidden: false });
  const storage = createMemoryStorage({
    [PTT_STORAGE_KEYS.mode]: 'ptt',
    [PTT_STORAGE_KEYS.key]: 'KeyV',
    [PTT_STORAGE_KEYS.releaseDelayMs]: '200',
  });

  const call = { joined: true, generation: 1 };
  const trackMuteLog = [];
  let ptt;

  const controls = createCallControls({
    desktop: false,
    storage,
    call: () => call,
    join: async () => true,
    microphone: {
      getSnapshot: () => ({ capture: null, loading: false }),
      acquire: async () => {},
      refresh: async () => {},
      setMuted: (muted) => trackMuteLog.push(muted),
      setGain: () => {},
    },
    camera: {
      getSnapshot: () => ({ capture: null, loading: false }),
      acquire: async () => {},
      stop: () => {},
    },
    watchMicrophone: async () => {},
    setDeafened: () => {},
    unlockAudio: () => {},
    announce: () => {},
    restartTelemetry: () => {},
    isSfu: () => false,
    isInputSuppressed: () => ptt.isInputSuppressed(),
    onChange: (change) => {
      if (change === 'mute') ptt.syncCallState();
    },
    onStatus: () => {},
  });

  ptt = createPushToTalk({
    storage,
    canTransmit: () => {
      const c = controls.getSnapshot();
      return call.joined && !c.micMuted && !c.deafened && !c.serverMuted;
    },
    onTransmitChange: () => controls.syncMicrophoneMute(),
    windowEvents: win,
    documentEvents: doc,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  ptt.start();
  t.after(() => {
    ptt.dispose();
    controls.dispose();
  });

  // At rest in PTT mode, microphone starts suppressed/muted
  assert.equal(controls.isMicrophoneMuted(), true);

  // Hold key -> opens track immediately
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(controls.isMicrophoneMuted(), false);
  assert.equal(trackMuteLog.at(-1), false);

  // Window blur in browser releases immediately so mic never gets stuck open
  win.dispatch('blur');
  assert.equal(ptt.getSnapshot().active, false);
  assert.equal(controls.isMicrophoneMuted(), true);
  assert.equal(trackMuteLog.at(-1), true);

  // Hold key -> document becomes hidden -> releases immediately
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().active, true);
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  assert.equal(ptt.getSnapshot().active, false);
  doc.hidden = false;

  // Manual mute blocks PTT from opening microphone
  controls.toggleMute();
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().active, false);
  assert.equal(controls.isMicrophoneMuted(), true);
  controls.toggleMute();

  // Deafen blocks PTT from opening microphone
  controls.toggleDeafen();
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().active, false);
  assert.equal(controls.isMicrophoneMuted(), true);
  controls.toggleDeafen();

  // Leaving call while holding PTT closes mic cleanly
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().active, true);
  call.joined = false;
  ptt.syncCallState();
  assert.equal(ptt.getSnapshot().active, false);
  assert.equal(controls.isMicrophoneMuted(), true);

  // Account switch / room change immediate release
  call.joined = true;
  win.dispatch('keydown', { code: 'KeyV', repeat: false, target: { tagName: 'BODY' } });
  assert.equal(ptt.getSnapshot().active, true);
  ptt.releaseImmediate();
  assert.equal(ptt.getSnapshot().active, false);
  assert.equal(controls.isMicrophoneMuted(), true);
});

test('Electron DesktopPushToTalk watcher spawns --ptt-watch and drives unfocused global PTT', async (t) => {
  const { createPushToTalk, PTT_STORAGE_KEYS } = await pttModulePromise;
  assert.equal(virtualKeyForPttCode('KeyV'), 0x56);
  assert.equal(virtualKeyForPttCode('Space'), 0x20);
  assert.equal(virtualKeyForPttCode('MouseBack'), 0x05);
  assert.equal(virtualKeyForPttCode('MouseForward'), 0x06);
  assert.equal(virtualKeyForPttCode('F8'), 0x77);
  assert.equal(virtualKeyForPttCode('Escape'), null);

  const spawned = [];
  const published = [];
  const watcher = new DesktopPushToTalk(
    { isPackaged: false },
    (ev) => published.push(ev),
    {
      platform: 'win32',
      executable: 'C:\\MN\\MN-Application-Audio.exe',
      existsSync: () => true,
      spawn: (exe, args) => {
        const proc = new EventEmitter();
        proc.stdout = new EventEmitter();
        proc.stdin = { written: '', write(chunk) { this.written += chunk; }, end() {} };
        proc.killed = false;
        proc.kill = () => {
          proc.killed = true;
        };
        spawned.push({ exe, args, proc });
        return proc;
      },
    },
  );
  t.after(() => watcher.dispose());

  let focused = false;
  const stateListeners = new Set();
  const desktopBridge = {
    configure: async (cfg) => watcher.configure(cfg),
    onState: (fn) => {
      stateListeners.add(fn);
      return () => stateListeners.delete(fn);
    },
  };
  const origPublish = watcher.publish;
  watcher.publish = (ev) => {
    origPublish(ev);
    for (const fn of stateListeners) fn(ev);
  };

  const clock = createFakeClock();
  const transitions = [];
  const ptt = createPushToTalk({
    storage: createMemoryStorage({
      [PTT_STORAGE_KEYS.mode]: 'ptt',
      [PTT_STORAGE_KEYS.key]: 'KeyV',
      [PTT_STORAGE_KEYS.releaseDelayMs]: '150',
    }),
    canTransmit: () => true,
    isWindowFocused: () => focused,
    onTransmitChange: (active) => transitions.push(active),
    desktopBridge,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  ptt.start();
  await new Promise((r) => setImmediate(r));
  t.after(ptt.dispose);

  assert.equal(spawned.length, 1);
  assert.deepEqual(spawned[0].args, ['--ptt-watch', String(0x56)]);

  // When game is focused (app unfocused), native DOWN/UP controls PTT
  spawned[0].proc.stdout.emit('data', 'READY\nDOWN\n');
  assert.equal(ptt.getSnapshot().active, true);
  assert.deepEqual(transitions, [true]);

  spawned[0].proc.stdout.emit('data', 'UP\n');
  clock.advance(150);
  assert.equal(ptt.getSnapshot().active, false);
  assert.deepEqual(transitions, [true, false]);

  // When MN Trono window IS focused, global events are ignored (DOM handles inputs safely)
  focused = true;
  spawned[0].proc.stdout.emit('data', 'DOWN\n');
  assert.equal(ptt.getSnapshot().active, false);
  assert.deepEqual(transitions, [true, false]);

  // Disposing stops child cleanly
  ptt.dispose();
  await new Promise((r) => setImmediate(r));
  assert.equal(spawned[0].proc.killed, true);
});

test('VoiceSettings exposes Push-to-Talk actions and snapshot projection', async (t) => {
  const { createPushToTalk } = await pttModulePromise;
  const { createVoiceSettings } = await settingsModulePromise;
  const { createCallQuality } = await import('../src/lib/voice/quality.ts');

  const storage = createMemoryStorage();
  const statuses = [];
  const ptt = createPushToTalk({
    storage,
    canTransmit: () => false,
    onTransmitChange: () => {},
  });
  const quality = createCallQuality({
    storage,
    policy: () => ({ sfu: false, highAllowed: true, maxQuality: 'high' }),
    call: () => ({ joined: false, generation: 1 }),
    refreshCamera: async () => {},
    refreshScreenHint() {},
    senders: () => [],
    subscriptions: () => [],
    setLayer: async () => {},
  });
  const settings = createVoiceSettings({
    controls: {
      getSnapshot: () => ({
        selectedInput: '',
        selectedCamera: '',
        microphoneVolume: 100,
        noiseSuppression: true,
        noiseEngine: 'native',
        voiceLightMode: false,
        micMuted: false,
        serverMuted: false,
        mediaBlocked: false,
        deafened: false,
        cameraTogglePending: false,
      }),
      noiseState: () => ({ requested: true, mode: 'idle', nativeSuppression: false, sampleRate: null }),
      selectInput: async () => true,
      selectCamera: async () => true,
      setNoiseMode: async () => true,
      toggleNoiseSuppression: async () => true,
      toggleVoiceLightMode: async () => true,
      setMicrophoneGain: async () => {},
      reconcileDevices: () => {},
    },
    microphone: { getSnapshot: () => ({ loading: false }) },
    camera: { getSnapshot: () => ({ loading: false }) },
    playback: { getSnapshot: () => ({ output: '', volume: 100 }), setVolume: () => {}, setOutput: async () => true },
    sharing: { getSnapshot: () => ({ audio: true }), setAudio: () => {} },
    pushToTalk: ptt,
    quality,
    storage,
    outputSupported: true,
    call: () => ({ generation: 1 }),
    policy: () => ({ sfu: false, highAllowed: true }),
    unlockAudio: () => {},
    announce: () => {},
    onOutputChanged: () => {},
    setScreenBitrate: async () => {},
    onStatus: (text, kind) => statuses.push([text, kind]),
  });
  t.after(() => {
    settings.dispose();
    ptt.dispose();
  });

  assert.equal(settings.getSnapshot().pushToTalk.mode, 'vad');
  await settings.setVoiceInputMode('ptt');
  assert.equal(settings.getSnapshot().pushToTalk.mode, 'ptt');
  await settings.setPttKey('AltLeft');
  assert.equal(settings.getSnapshot().pushToTalk.key, 'AltLeft');
  assert.equal(settings.getSnapshot().pushToTalk.keyLabel, 'Alt Esq');
  await settings.setPttReleaseDelay(150);
  assert.equal(settings.getSnapshot().pushToTalk.releaseDelayMs, 150);
  assert.ok(statuses.some(([msg]) => msg.includes('Push-to-Talk')));
});
