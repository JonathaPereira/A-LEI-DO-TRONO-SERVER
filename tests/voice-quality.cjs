'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const modulePromise = import('../src/lib/voice/quality.ts');
const tick = () => new Promise((resolve) => setImmediate(resolve));
const gate = () => {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};
async function fixture(stored = {}, overrides = {}) {
  const { createCallQuality } = await modulePromise;
  const values = new Map(Object.entries(stored)),
    writes = [],
    warnings = [],
    layers = [],
    senders = [],
    subscriptions = [];
  const call = { joined: true, generation: 1 },
    policy = { sfu: false };
  const quality = createCallQuality({
    storage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        writes.push([key, value]);
        values.set(key, value);
      },
    },
    call: () => call,
    policy: () => policy,
    refreshCamera: async () => {},
    refreshScreenHint() {},
    senders: () => senders,
    subscriptions: () => subscriptions,
    setLayer: async (...args) => {
      layers.push(args);
    },
    warn: (error) => warnings.push(error),
    ...overrides,
  });
  return { quality, values, writes, warnings, layers, senders, subscriptions, call, policy };
}
function sender(encodings = [{}], source = { width: 1920, height: 1080 }) {
  const applied = [];
  return {
    track: { getSettings: () => source },
    getParameters: () => ({ encodings: structuredClone(encodings) }),
    setParameters: async (parameters) => {
      applied.push(parameters);
    },
    applied,
  };
}
function reduce(quality) {
  quality.sample({ limiter: 'cpu' }, 0);
  assert.equal(quality.sample({ limiter: 'cpu' }, 12000), true);
}

test('invalid persisted preferences fall back; snapshots and nested profiles are immutable and stable', async () => {
  const { quality } = await fixture({
    tronoTransmissionQuality: '__proto__',
    mnScreenFormat: 'constructor',
    mnScreenBitrate: 'NaN',
  });
  const snapshot = quality.getSnapshot();
  assert.equal(snapshot.preferences.transmissionQuality, 'balanced');
  assert.equal(snapshot.preferences.screenFormat, '1080-60');
  assert.equal(snapshot.screenBitrate, 8000000);
  assert.equal(snapshot, quality.getSnapshot());
  assert.throws(() => (snapshot.profile.screen.fps = 5), TypeError);
  assert.throws(() => (snapshot.preferences.adaptiveEnabled = false), TypeError);
});
test('selected 1080p60 survives adaptation and recovery; audio and stored preferences stay unchanged', async () => {
  const { quality, writes } = await fixture({
    mnScreenFormat: '1080-60',
    mnScreenBitrate: '10',
    tronoTransmissionQuality: 'high',
  });
  reduce(quality);
  assert.equal(quality.getSnapshot().profile.screen.fps, 30);
  assert.equal(quality.getSnapshot().profile.audioBitrate, 128000);
  assert.equal(quality.getSnapshot().profile.screenBitrate, 4000000);
  assert.equal(quality.getSnapshot().screenBitrate, 10000000);
  assert.equal(quality.getSnapshot().preferences.screenFormat, '1080-60');
  assert.equal(quality.sample({ limiter: 'cpu' }, 32000), true);
  assert.equal(quality.getSnapshot().profile.screen.fps, 15);
  quality.sample({}, 33000);
  assert.equal(quality.sample({}, 93000), true);
  assert.equal(quality.sample({}, 153000), true);
  assert.equal(quality.getSnapshot().profile.screen.fps, 60);
  assert.deepEqual(writes, []);
});
test('SFU budget caps effective profiles while P2P retains selected quality and bitrate', async () => {
  const { quality, policy } = await fixture({
    tronoTransmissionQuality: 'high',
    mnScreenBitrate: '15',
  });
  Object.assign(policy, { maxQuality: 'economy', highAllowed: false });
  assert.equal(quality.getSnapshot().effectiveQuality, 'high');
  assert.equal(quality.getSnapshot().screenBitrate, 15000000);
  policy.sfu = true;
  assert.equal(quality.getSnapshot().effectiveQuality, 'economy');
  assert.equal(quality.getSnapshot().screenBitrate, 6000000);
  assert.equal(quality.getSnapshot().preferences.transmissionQuality, 'high');
  assert.equal(quality.selectQuality('high'), true);
  assert.equal(quality.getSnapshot().preferences.transmissionQuality, 'economy');
});
test('only valid preferences are persisted and disabling adaptation restores the chosen format', async () => {
  const { quality, values, writes } = await fixture({
    mnScreenFormat: '1080-60',
    mnScreenContent: 'detail',
    mnScreenCodec: 'invalid-codec',
  });
  assert.equal(quality.getSnapshot().preferences.screenCodec, 'auto');
  quality.configure({
    screenFormat: '__proto__',
    screenBitrateMbps: 999,
    transmissionQuality: 'invalid',
    screenContent: 'invalid',
    screenCodec: 'invalid',
  });
  assert.deepEqual(writes, []);
  quality.configure({ screenCodec: 'vp8' });
  assert.equal(quality.getSnapshot().preferences.screenCodec, 'vp8');
  assert.equal(values.get('mnScreenCodec'), 'vp8');
  writes.length = 0;
  reduce(quality);
  quality.configure({ adaptiveEnabled: false, screenContent: 'motion', screenBitrateMbps: 12 });
  assert.equal(values.get('mnAdaptiveQuality'), '0');
  assert.equal(values.get('mnScreenContent'), 'motion');
  assert.equal(values.get('mnScreenBitrate'), '12');
  assert.equal(quality.getSnapshot().profile.screen.fps, 60);
  quality.sample({ limiter: 'cpu' }, 15000);
  quality.sample({ limiter: 'cpu' }, 50000);
  assert.equal(quality.getSnapshot().adaptation.level, 0);
});
test('screen encoders preserve 60 FPS at full RID, use maintain-framerate degradation when content is motion, and keep every layer on even dimensions', async () => {
  const { quality } = await fixture({
    mnScreenFormat: '1080-60',
    mnScreenBitrate: '10',
    mnScreenContent: 'motion',
  });
  const s = sender([{ rid: 'f' }, { rid: 'h' }, { rid: 'q' }], { width: 3840, height: 2160 });
  s.track.applyConstraints = () => {
    throw new Error('Screen source must not be recaptured or constrained');
  };
  await quality.applySender(s, 'screen');
  assert.equal(s.track.contentHint, 'motion');
  assert.equal(s.applied[0].degradationPreference, 'maintain-framerate');
  assert.deepEqual(s.applied[0].encodings, [
    { rid: 'f', scaleResolutionDownBy: 2, maxBitrate: 10000000, maxFramerate: 60 },
    { rid: 'h', scaleResolutionDownBy: 4, maxBitrate: 2000000, maxFramerate: 30 },
    { rid: 'q', scaleResolutionDownBy: 8, maxBitrate: 1800000, maxFramerate: 20 },
  ]);
});
test('screen encoders use maintain-resolution when content is detail', async () => {
  const { quality } = await fixture({
    mnScreenFormat: '720-30',
    mnScreenContent: 'detail',
  });
  const s = sender([{ rid: 'f' }]);
  await quality.applySender(s, 'screen');
  assert.equal(s.track.contentHint, 'detail');
  assert.equal(s.applied[0].degradationPreference, 'maintain-resolution');
});
test('unconfigured screen content defaults to motion to preserve gameplay framerate', async () => {
  const { quality } = await fixture();
  assert.equal(quality.getSnapshot().preferences.screenContent, 'motion');
});
test('microphone and application audio budgets survive both adaptation levels', async () => {
  const { quality } = await fixture();
  const mic = sender(),
    screenAudio = sender();
  reduce(quality);
  quality.sample({ limiter: 'cpu' }, 32000);
  await quality.applySender(mic, 'audio');
  await quality.applySender(screenAudio, 'screen-audio');
  assert.equal(mic.applied[0].encodings[0].maxBitrate, 64000);
  assert.equal(screenAudio.applied[0].encodings[0].maxBitrate, 192000);
});
test('camera retains existing simulcast bitrate floors and adapted FPS for all RIDs', async () => {
  const { quality } = await fixture();
  reduce(quality);
  quality.sample({ limiter: 'cpu' }, 32000);
  const s = sender([{ rid: 'f' }, { rid: 'h' }, { rid: 'q' }]);
  await quality.applySender(s, 'camera');
  assert.deepEqual(s.applied[0].encodings, [
    { rid: 'f', maxBitrate: 450000, maxFramerate: 15 },
    { rid: 'h', maxBitrate: 189000, maxFramerate: 15 },
    { rid: 'q', maxBitrate: 90000, maxFramerate: 15 },
  ]);
});
test('native parameter transactions serialize per sender and read the latest profile on execution', async () => {
  const { quality, warnings } = await fixture();
  const blocked = gate(),
    s = sender();
  let reads = 0;
  s.getParameters = () => {
    reads++;
    return { encodings: [{}] };
  };
  s.setParameters = async (p) => {
    s.applied.push(p);
    if (s.applied.length === 1) {
      await blocked.promise;
      throw new Error('Native transaction failed');
    }
  };
  const first = quality.applySender(s, 'camera');
  await tick();
  const second = quality.applySender(s, 'camera');
  quality.configure({ transmissionQuality: 'high' });
  await tick();
  assert.equal(reads, 1);
  blocked.resolve();
  await Promise.all([first, second]);
  assert.equal(s.applied[1].encodings[0].maxBitrate, 3500000);
  assert.equal(warnings.length, 1);
});
test('different senders can progress independently', async () => {
  const { quality } = await fixture();
  const blocked = gate(),
    a = sender(),
    b = sender();
  a.setParameters = () => blocked.promise;
  const job = quality.applySender(a, 'audio');
  await quality.applySender(b, 'audio');
  assert.equal(b.applied.length, 1);
  blocked.resolve();
  await job;
});
test('queued parameters from a departed call cannot enter a later generation', async () => {
  const { quality, call, warnings } = await fixture();
  const blocked = gate(),
    s = sender();
  s.setParameters = async (p) => {
    s.applied.push(p);
    await blocked.promise;
    throw new Error('Old call');
  };
  const first = quality.applySender(s, 'audio');
  await tick();
  const queued = quality.applySender(s, 'audio');
  call.generation++;
  quality.reset();
  blocked.resolve();
  await Promise.all([first, queued]);
  assert.equal(s.applied.length, 1);
  assert.deepEqual(warnings, []);
});
test('leaving during camera refresh skips parameters, screen hints and layers', async () => {
  const blocked = gate();
  let hints = 0;
  const { quality, call, policy, senders, subscriptions, layers } = await fixture(
    {},
    { refreshCamera: () => blocked.promise, refreshScreenHint: () => hints++ },
  );
  policy.sfu = true;
  const s = sender();
  senders.push({ sender: s, kind: 'screen' });
  subscriptions.push({ key: 'remote', kind: 'screen' });
  const job = quality.applyAll();
  call.generation++;
  blocked.resolve();
  await job;
  assert.equal(hints, 0);
  assert.deepEqual(s.applied, []);
  assert.deepEqual(layers, []);
});
test('one media failure does not block other senders or subscription layers', async () => {
  const { quality, policy, senders, subscriptions, layers, warnings } = await fixture(
    {},
    {
      refreshCamera: async () => {
        throw new Error('Camera unavailable');
      },
    },
  );
  policy.sfu = true;
  const mic = sender();
  senders.push({ sender: mic, kind: 'audio' });
  subscriptions.push(
    { key: 'camera', kind: 'camera' },
    { key: 'screen', kind: 'screen' },
    { key: 'audio', kind: 'audio' },
  );
  await quality.applyAll();
  assert.equal(mic.applied.length, 1);
  assert.equal(warnings.length, 1);
  assert.deepEqual(layers, [
    ['camera', 'f'],
    ['screen', 'f'],
  ]);
});
test('preferred layers honor economy, maximization and sustained adaptation; P2P does not request SFU layers', async () => {
  const { quality, subscriptions, layers } = await fixture({ tronoTransmissionQuality: 'economy' });
  subscriptions.push({ key: 'screen', kind: 'screen' });
  await quality.applyLayers();
  assert.deepEqual(layers, []);
  assert.equal(quality.preferredRid('screen'), 'q');
  assert.equal(quality.preferredRid('screen', true), 'f');
  reduce(quality);
  assert.equal(quality.preferredRid('screen', true), 'h');
  quality.sample({ limiter: 'cpu' }, 32000);
  assert.equal(quality.preferredRid('camera', true), 'q');
});

test('1440p (2K) profiles and clean native scale prevent fractional downscaling', async () => {
  const { quality } = await fixture({
    mnScreenFormat: '1440-60',
    mnScreenBitrate: '15',
  });
  const snapshot = quality.getSnapshot();
  assert.equal(snapshot.preferences.screenFormat, '1440-60');
  assert.equal(snapshot.profile.screen.width, 2560);
  assert.equal(snapshot.profile.screen.height, 1440);
  assert.equal(snapshot.profile.screen.fps, 60);

  const nativeScreen = sender([{}], { width: 1920, height: 1080 });
  const customQuality = (await fixture({ mnScreenFormat: '1080-60' })).quality;
  await customQuality.applySender(nativeScreen, 'screen');
  assert.equal(nativeScreen.applied[0].encodings[0].scaleResolutionDownBy, 1);

  const av1Fixture = await fixture({ mnScreenFormat: '1080-30', mnScreenCodec: 'av1' });
  assert.equal(av1Fixture.quality.getSnapshot().preferences.screenCodec, 'av1');
  const prefilled = sender([{ scaleResolutionDownBy: 1, maxBitrate: 8000000, maxFramerate: 30 }], {
    width: 1920,
    height: 1080,
  });
  prefilled.getParameters = () => ({
    degradationPreference: 'maintain-framerate',
    encodings: [{ scaleResolutionDownBy: 1, maxBitrate: 8000000, maxFramerate: 30 }],
  });
  await av1Fixture.quality.applySender(prefilled, 'screen');
  assert.equal(prefilled.applied.length, 1);
  assert.equal(prefilled.applied[0].encodings[0].maxFramerate, 30);
  await av1Fixture.quality.applySender(prefilled, 'screen');
  assert.equal(prefilled.applied.length, 1);
});

test('screen simulcast h layer always rounds to even width/height (never odd 853x480) and mobile viewers select h layer', async () => {
  const desktop = await fixture({ mnScreenFormat: '1080-60', mnScreenBitrate: '8' });
  const s1080 = sender([{ rid: 'f' }, { rid: 'h' }], { width: 1920, height: 1080 });
  await desktop.quality.applySender(s1080, 'screen');
  const h1080 = s1080.applied[0].encodings.find((e) => e.rid === 'h');
  assert.equal(Math.floor(1920 / h1080.scaleResolutionDownBy), 960);
  assert.equal(Math.floor(1080 / h1080.scaleResolutionDownBy), 540);
  assert.equal(h1080.maxFramerate, 30);

  const s720 = sender([{ rid: 'f' }, { rid: 'h' }], { width: 1280, height: 720 });
  const q720 = (await fixture({ mnScreenFormat: '720-60', mnScreenBitrate: '6' })).quality;
  await q720.applySender(s720, 'screen');
  const h720 = s720.applied[0].encodings.find((e) => e.rid === 'h');
  const h720W = Math.floor(1280 / h720.scaleResolutionDownBy);
  const h720H = Math.floor(720 / h720.scaleResolutionDownBy);
  assert.equal(h720W % 2, 0, `expected even width, got ${h720W}`);
  assert.equal(h720H % 2, 0, `expected even height, got ${h720H}`);

  const mobile = await fixture({}, { mobile: () => true });
  assert.equal(desktop.quality.preferredRid('screen', false), 'f');
  assert.equal(desktop.quality.preferredRid('screen', true), 'f');
  assert.equal(mobile.quality.preferredRid('screen', false), 'h');
  assert.equal(mobile.quality.preferredRid('screen', true), 'h');
  assert.equal(mobile.quality.preferredRid('camera', false), 'f');
  mobile.quality.configure({ transmissionQuality: 'economy' });
  assert.equal(mobile.quality.preferredRid('screen', false), 'q');
});

test('sustained voice loss expedites adaptive video reduction without reacting to one spike', async () => {
  const { CallStability } = await import('../src/lib/voice/quality-policy.ts');
  const a = new CallStability();
  assert.equal(a.sample({ audioLossPct: 6 }, 0), false);
  assert.equal(a.sample({}, 3000), false);
  assert.equal(a.sample({ audioLossPct: 6 }, 6000), false);
  assert.equal(a.sample({ audioLossPct: 6 }, 12000), true);
  assert.equal(a.sample({ audioLossPct: 6 }, 18000), false);
});
