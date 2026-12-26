'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAudioPlayer } = require('../src/lib/audio/player.ts');
const { createGameEffects } = require('../src/lib/audio/effects.ts');
const { createPreferenceStorage } = require('../src/lib/storage/preferences.ts');
const tick = () => new Promise((resolve) => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
function fakeContext() {
  const nodes = [],
    sources = [];
  const node = (kind) => {
    const value = new EventTarget();
    Object.assign(value, {
      kind,
      connections: [],
      disconnects: 0,
      connect(next) {
        this.connections.push(next);
      },
      disconnect() {
        this.disconnects++;
      },
    });
    nodes.push(value);
    return value;
  };
  const parameter = () => ({
    value: 0,
    calls: [],
    setValueAtTime(...args) {
      this.calls.push(['set', ...args]);
    },
    exponentialRampToValueAtTime(...args) {
      this.calls.push(['ramp', ...args]);
    },
    setTargetAtTime(...args) {
      this.calls.push(['target', ...args]);
    },
  });
  const source = (kind) => {
    const value = node(kind);
    Object.assign(value, {
      starts: [],
      stops: [],
      frequency: parameter(),
      start(...args) {
        this.starts.push(args);
      },
      stop(...args) {
        this.stops.push(args);
      },
    });
    sources.push(value);
    return value;
  };
  return {
    nodes,
    sources,
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    closes: 0,
    destination: node('destination'),
    createGain() {
      const value = node('gain');
      value.gain = parameter();
      return value;
    },
    createOscillator: () => source('oscillator'),
    createBufferSource: () => source('buffer'),
    createBiquadFilter() {
      const value = node('filter');
      value.frequency = parameter();
      return value;
    },
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { data, getChannelData: () => data };
    },
    async resume() {
      this.state = 'running';
    },
    async close() {
      this.closes++;
      this.state = 'closed';
    },
  };
}
function fixture({ stored = {}, desktop = true, play, createContext } = {}) {
  const values = new Map(Object.entries(stored)),
    contexts = [],
    events = [],
    warnings = [];
  const storage = createPreferenceStorage(() => ({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }));
  let url = '';
  const media = {
    paused: true,
    muted: false,
    volume: 1,
    dataset: {},
    loads: 0,
    plays: 0,
    pauses: 0,
    get src() {
      return url;
    },
    set src(value) {
      url = new URL(value, 'https://app.test/').href;
    },
    load() {
      this.loads++;
    },
    pause() {
      this.pauses++;
      this.paused = true;
    },
    async play() {
      this.plays++;
      if (play) await play();
      this.paused = false;
    },
  };
  const owner = createAudioPlayer({
    storage,
    desktop,
    href: 'https://app.test/',
    player: () => media,
    createContext: () => {
      const context = createContext ? createContext() : fakeContext();
      if (context) contexts.push(context);
      return context;
    },
    events: {
      dispatchEvent(event) {
        events.push(event);
        return true;
      },
    },
    warn: (error) => warnings.push(error),
  });
  return { owner, storage, values, media, contexts, events, warnings };
}
module.exports = { fakeContext };
test('preference storage survives denied getters, full storage and failed removal without resurrecting old values', () => {
  for (const getter of [
    () => {
      throw Error('denied');
    },
    () => ({
      getItem: () => 'old',
      setItem() {
        throw Error('full');
      },
      removeItem() {
        throw Error('denied');
      },
    }),
  ]) {
    const storage = createPreferenceStorage(getter);
    storage.setItem('key', 'new');
    assert.equal(storage.getItem('key'), 'new');
    storage.removeItem('key');
    assert.equal(storage.getItem('key'), null);
  }
});
test('background music stays disabled across desktop and web/Android and old track IDs migrate without opening audio', () => {
  assert.equal(fixture().owner.musicEnabled, false);
  assert.equal(fixture({ desktop: false }).owner.musicEnabled, false);
  assert.equal(fixture({ desktop: false, stored: { tronoMusicEnabled: '1' } }).owner.musicEnabled, false);
  for (const id of ['tavern', 'classical', '__proto__', 'missing']) {
    const f = fixture({ stored: { tronoMusicTrack: id } });
    assert.equal(f.owner.currentTrack, 'lofi');
    assert.equal(f.contexts.length, 0);
    assert.equal(f.owner.gameVolume('splendor'), 90);
    assert.equal(f.owner.gameVolume('azul'), 80);
  }
});
test('audio creation is lazy and repeated gestures reuse one context and effects bus', async () => {
  const f = fixture();
  f.owner.start();
  assert.equal(f.contexts.length, 0);
  await f.owner.ensureAudio();
  await f.owner.ensureAudio();
  assert.equal(f.contexts.length, 1);
  assert.equal(f.media.plays, 0);
  f.owner.playSfx('click');
  assert.equal(f.contexts[0].sources.length, 2);
  await f.owner.dispose();
  assert.equal(f.contexts[0].closes, 1);
});
test('game mute prevents synthesis; per-game gains and saved values remain independent', async () => {
  const f = fixture();
  await f.owner.ensureAudio();
  const context = f.contexts[0];
  f.owner.setGameVolume('splendor', 0);
  f.owner.playSfx('splendor-card');
  assert.equal(context.sources.length, 0);
  f.owner.setGameVolume('azul', 20);
  f.owner.playSfx('azul-place');
  const placedSources = context.sources.length;
  assert(placedSources >= 3, 'azul-place uses multi-layered ceramic synthesis');
  f.owner.setGameVolume('azul', 50);
  const bus = context.nodes.find((node) => node.gain?.calls.some((call) => call[0] === 'target'));
  assert.deepEqual(bus.gain.calls.at(-1), ['target', 0.5, 0, 0.02]);
  assert.equal(f.owner.gameVolume('splendor'), 0);
  assert.equal(f.values.get('mnGameVolume:azul'), '50');
  f.owner.setSfxEnabled(false);
  f.owner.playSfx('crown');
  assert.equal(context.sources.length, placedSources);
  await f.owner.dispose();
});
test('volume and track updates publish immutable state, matching compatibility events and saved keys', async () => {
  const f = fixture();
  let updates = 0;
  const unsubscribe = f.owner.subscribe(() => updates++);
  f.owner.setMusicVolume(123);
  f.owner.setMusicTrack('rock');
  f.owner.setSfxEnabled(false);
  assert.equal(f.owner.musicVolume, 100);
  assert.equal(f.values.get('tronoMusicTrack'), 'rock');
  assert(Object.isFrozen(f.owner.getSnapshot().volumes));
  assert.equal(updates, 3);
  assert.deepEqual(
    f.events.map((event) => event.type),
    ['trono-music-volume', 'trono-music-track', 'trono-audio-state'],
  );
  f.owner.setMusicTrack('__proto__');
  f.owner.setGameVolume('invalid', 2);
  assert.equal(updates, 3);
  unsubscribe();
  await f.owner.dispose();
});
test('enabling background music remains a safe no-op and never loads or plays audio tracks', async () => {
  const f = fixture();
  f.owner.start();
  assert.equal(await f.owner.setMusicEnabled(true), false);
  assert.equal(await f.owner.toggleMusic(), false);
  f.owner.handleMusicError();
  assert.equal(f.media.paused, true);
  assert.equal(f.media.muted, true);
  assert.equal(f.media.plays, 0);
  assert.equal(f.media.loads, 0);
  assert.equal(f.values.get('tronoMusicEnabled'), '0');
  await f.owner.dispose();
});
test('partial graph failure closes its context and a later user gesture can retry', async () => {
  let calls = 0;
  const context = fakeContext();
  context.createGain = () => {
    throw Error('graph failure');
  };
  const f = fixture({ createContext: () => (calls++ ? fakeContext() : context) });
  await f.owner.ensureAudio();
  await tick();
  assert.equal(context.closes, 1);
  await f.owner.ensureAudio();
  assert.equal(f.contexts.length, 2);
  await f.owner.dispose();
});
test('disposal releases only the owned context, sources and player and invalidates pending playback', async () => {
  const f = fixture();
  await f.owner.ensureAudio();
  f.owner.playSfx('crown');
  const context = f.contexts[0];
  await f.owner.dispose();
  await f.owner.dispose();
  assert.equal(context.closes, 1);
  assert(context.sources.every((source) => source.disconnects === 1));
  assert.equal(f.media.paused, true);
  const snapshot = f.owner.getSnapshot();
  f.owner.setMusicTrack('rock');
  f.owner.setMusicVolume(2);
  assert.strictEqual(f.owner.getSnapshot(), snapshot);
  assert.equal(await f.owner.ensureAudio(), false);
});
test('finished effects disconnect their graph and are not stopped or disconnected again on disposal', () => {
  const context = fakeContext(),
    effects = createGameEffects();
  effects.play(context, context.destination, 'azul-place');
  const source = context.sources[0];
  source.dispatchEvent(new Event('ended'));
  assert.equal(source.disconnects, 1);
  const stops = source.stops.length;
  effects.dispose();
  effects.dispose();
  assert.equal(source.stops.length, stops);
  assert.equal(source.disconnects, 1);
});
test('Similo effects use the shared context, honor global/per-game mute and release their own sources', async () => {
  const f = fixture();
  await f.owner.ensureAudio();
  const context = f.contexts[0];
  f.owner.setGameVolume('similo', 0);
  f.owner.playSfx('similo-vote');
  assert.equal(context.sources.length, 0);
  f.owner.setGameVolume('similo', 65);
  for (const kind of [
    'similo-tap',
    'similo-vote',
    'similo-card',
    'similo-resolve',
    'similo-win',
    'similo-lose',
  ]) {
    const before = context.sources.length;
    f.owner.playSfx(kind);
    assert(context.sources.length > before, kind);
  }
  assert.equal(f.contexts.length, 1);
  const count = context.sources.length;
  f.owner.setSfxEnabled(false);
  f.owner.playSfx('similo-card');
  assert.equal(context.sources.length, count);
  await f.owner.dispose();
  assert(context.sources.every((s) => s.disconnects === 1));
});
test('Ticket to Ride effects use the shared context, honor mute and release their own sources', async () => {
  const f = fixture();
  await f.owner.ensureAudio();
  const context = f.contexts[0];
  f.owner.setGameVolume('ticket-to-ride', 0);
  f.owner.playSfx('ttr-wagon');
  assert.equal(context.sources.length, 0);
  f.owner.setGameVolume('ticket-to-ride', 75);
  for (const kind of ['ttr-wagon', 'ttr-route-done', 'ttr-card', 'ttr-ticket', 'ttr-turn']) {
    const before = context.sources.length;
    f.owner.playSfx(kind);
    assert(context.sources.length > before, kind);
  }
  assert.equal(f.contexts.length, 1);
  const count = context.sources.length;
  f.owner.setSfxEnabled(false);
  f.owner.playSfx('ttr-card');
  assert.equal(context.sources.length, count);
  await f.owner.dispose();
  assert(context.sources.every((s) => s.disconnects === 1));
});
