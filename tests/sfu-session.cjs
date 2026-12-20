'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const modulePromise = import('../src/lib/voice/sfu-session.ts');
const tick = () => new Promise((resolve) => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const metadata = (kind = 'camera', sessionId = 'remote-1') => ({
  ownerId: 'peer',
  kind,
  sessionId,
  trackName: kind + '-track',
  rids: kind === 'camera' ? ['f', 'h', 'q'] : [],
});
const sdp = (type) => ({
  type,
  sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 VP8/90000\r\na=fmtp:96 x-google-start-bitrate=100;foo=bar\r\n',
});
class Track extends EventTarget {
  constructor(kind = 'video') {
    super();
    this.kind = kind;
    this.readyState = 'live';
    this.stops = 0;
  }
  stop() {
    this.stops++;
    this.readyState = 'ended';
  }
}
class Peer extends EventTarget {
  constructor() {
    super();
    this.connectionState = 'connected';
    this.iceConnectionState = 'connected';
    this.iceGatheringState = 'complete';
    this.closes = 0;
    this.listeners = 0;
    this.init = null;
    this.kind = 'video';
  }
  addEventListener(...a) {
    this.listeners++;
    return super.addEventListener(...a);
  }
  removeEventListener(...a) {
    this.listeners--;
    return super.removeEventListener(...a);
  }
  addTransceiver(track, init) {
    this.init = init;
    this.tr = {
      mid: '0',
      sender: { track, getParameters: () => ({ encodings: init.sendEncodings || [{}] }) },
      receiver: { track: new Track(track.kind) },
      setCodecPreferences: (codecs) => {
        this.tr.preferredCodecs = codecs;
      },
    };
    return this.tr;
  }
  async createOffer() {
    return sdp('offer');
  }
  async createAnswer() {
    return sdp('answer');
  }
  async setLocalDescription(value) {
    this.localDescription = value;
  }
  async setRemoteDescription(value) {
    this.remoteDescription = value;
    if (value.type === 'offer') {
      const receiver = { track: new Track(this.kind) };
      this.ontrack?.({ track: receiver.track, receiver });
    }
  }
  getReceivers() {
    return this.tr ? [this.tr.receiver] : [];
  }
  close() {
    this.closes++;
    this.connectionState = 'closed';
    this.onconnectionstatechange?.();
  }
}
async function setup(t) {
  const { createSfuSession } = await modulePromise;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settings = {
    enabled: true,
    screenAllowed: true,
    quality: 'balanced',
    screenBitrate: 8000000,
    videoBitrate: 2200000,
    camera: { width: 1280, height: 720, fps: 30 },
    screen: { width: 1920, height: 1080, fps: 60 },
    ice: { iceServers: [] },
  };
  const pcs = [],
    calls = [],
    tracks = [],
    detached = [],
    ready = [],
    retries = [],
    fallback = [],
    warnings = [],
    watch = new Map();
  let serial = 0,
    allowed = true,
    list = [];
  const base = async (action, payload) => {
    if (action === 'publish-track')
      return {
        sessionId: 'local-' + ++serial,
        sessionDescription: sdp('answer'),
        publication: { trackName: payload.kind + '-track', rids: payload.rids },
      };
    if (action === 'publication-ready') return { ready: true, rids: [] };
    if (action === 'subscribe-track') {
      pcs.at(-1).kind =
        payload.kind === 'audio' || payload.kind === 'screen-audio' ? 'audio' : 'video';
      return {
        sessionId: 'sub-' + ++serial,
        mid: '0',
        preferredRid: payload.preferredRid,
        sessionDescription: sdp('offer'),
      };
    }
    if (action === 'renegotiate') return { accepted: true };
    if (action === 'list-publications') return { publications: list };
    if (action === 'update-subscription') return { preferredRid: payload.preferredRid };
    return { closed: true };
  };
  let request = base,
    closed = (sub) => detached.push(sub),
    iceRefreshes = 0;
  const session = createSfuSession({
    getSettings: () => settings,
    refreshIce: async () => {
      iceRefreshes++;
    },
    createConnection: () => {
      const pc = new Peer();
      pcs.push(pc);
      return pc;
    },
    request: (action, payload, timeout) => {
      calls.push({ action, payload, timeout });
      return request(action, payload, timeout);
    },
    wants: () => allowed,
    watchVersion: (id) => watch.get(id) || 0,
    preferredRid: () => 'f',
    applyQuality: async () => {},
    onTrack: (...args) => tracks.push(args),
    onSubscriptionClosed: (sub) => closed(sub),
    onReady: (...args) => ready.push(args),
    onRetry: (info) => retries.push(info),
    onFallback: async (reason) => {
      fallback.push(reason);
    },
    onChange() {},
    warn: (e) => warnings.push(e),
  });
  t.after(() => session.reset());
  return {
    session,
    settings,
    pcs,
    calls,
    tracks,
    detached,
    ready,
    retries,
    fallback,
    warnings,
    watch,
    base,
    get iceRefreshes() {
      return iceRefreshes;
    },
    onClosed(fn) {
      closed = fn;
    },
    request(fn) {
      request = fn;
    },
    allow(value) {
      allowed = value;
    },
    list(value) {
      list = value;
    },
    async advance(ms) {
      t.mock.timers.tick(ms);
      await tick();
    },
  };
}
test('camera publication preserves simulcast profiles, readiness and borrowed capture ownership', async (t) => {
  const h = await setup(t),
    track = new Track();
  const pub = await h.session.publish('camera', track);
  assert.equal(pub.ready, true);
  assert.equal(h.session.publications.get('camera'), pub);
  assert.deepEqual(
    h.pcs[0].init.sendEncodings.map((e) => [e.rid, e.maxBitrate, e.maxFramerate]),
    [
      ['f', 2200000, 30],
      ['h', 924000, 30],
      ['q', 352000, 24],
    ],
  );
  assert.deepEqual(h.calls[0].payload.rids, ['f', 'h', 'q']);
  await h.session.closePublication('camera');
  assert.equal(track.stops, 0);
  assert.equal(h.pcs[0].closes, 1);
});
test('screen publishes 2-layer simulcast with unmodified JSEP local offer, remote startup bitrate hint and single-layer fallback', async (t) => {
  const h = await setup(t);
  await h.session.publish('screen', new Track());
  assert.deepEqual(h.pcs[0].init.sendEncodings, [
    {
      rid: 'f',
      scaleResolutionDownBy: 1,
      maxBitrate: 8000000,
      maxFramerate: 60,
      networkPriority: 'high',
      scalabilityMode: 'L1T1',
    },
    {
      rid: 'h',
      scaleResolutionDownBy: 2,
      maxBitrate: 2000000,
      maxFramerate: 30,
      scalabilityMode: 'L1T1',
    },
  ]);
  assert.equal(h.settings.screen.fps, 60);
  const offer = h.pcs[0].localDescription.sdp;
  assert(offer.includes('foo=bar'));
  assert(!offer.includes('x-google-min-bitrate='));
  assert(offer.includes('a=rtpmap:111 opus/48000/2'));
  assert.deepEqual(h.calls[0].payload.rids, ['f', 'h']);
  const remoteAnswer = h.pcs[0].remoteDescription.sdp;
  assert.match(
    remoteAnswer,
    /x-google-min-bitrate=480;x-google-start-bitrate=2000;x-google-max-bitrate=8000/,
  );

  // If the SFU rejects screen simulcast, automatically fall back to a clean single layer.
  let attempts = 0;
  h.request(async (a, p) => {
    if (a === 'publish-track' && ++attempts === 1)
      throw new DOMException('simulcast', 'NotSupportedError');
    return h.base(a, p);
  });
  await h.session.publish('screen', new Track());
  assert.equal(h.pcs.length, 3);
  assert.equal(h.pcs[1].closes, 1);
  assert.deepEqual(h.pcs[2].init.sendEncodings, [
    {
      maxBitrate: 8000000,
      maxFramerate: 60,
      networkPriority: 'high',
    },
  ]);
  assert.deepEqual(h.calls.filter((c) => c.action === 'publish-track').at(-1).payload.rids, []);
});
test('screen skips dual software simulcast when MediaCapabilities confirms CPU-only encoding', async (t) => {
  const { resetHardwareScreenCodecCache } = await import('../src/lib/voice/sfu-encoding.ts');
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaCapabilities: {
        encodingInfo: async () => ({ supported: true, smooth: true, powerEfficient: false }),
      },
    },
  });
  try {
    resetHardwareScreenCodecCache();
    const sw = await setup(t);
    await sw.session.publish('screen', new Track());
    assert.deepEqual(sw.pcs[0].init.sendEncodings, [
      {
        maxBitrate: 8000000,
        maxFramerate: 60,
        networkPriority: 'high',
        scalabilityMode: 'L1T2',
      },
    ]);
    assert.deepEqual(sw.calls[0].payload.rids, []);
  } finally {
    resetHardwareScreenCodecCache();
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});
test('screen keeps 2-layer simulcast when MediaCapabilities confirms hardware encoding', async (t) => {
  const { resetHardwareScreenCodecCache } = await import('../src/lib/voice/sfu-encoding.ts');
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaCapabilities: {
        encodingInfo: async (cfg) => ({
          supported: true,
          smooth: true,
          powerEfficient: String(cfg.video?.contentType || '').includes('H264'),
        }),
      },
    },
  });
  try {
    resetHardwareScreenCodecCache();
    const hw = await setup(t);
    await hw.session.publish('screen', new Track());
    assert.equal(hw.pcs[0].init.sendEncodings.length, 2);
    assert.deepEqual(hw.calls[0].payload.rids, ['f', 'h']);
  } finally {
    resetHardwareScreenCodecCache();
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});
test('unsupported camera simulcast retries one single layer; explicit budget/network blocks do not retry', async (t) => {
  const h = await setup(t);
  let attempted = 0;
  h.request(async (a, p) => {
    if (a === 'publish-track' && ++attempted === 1)
      throw new DOMException('simulcast', 'NotSupportedError');
    return h.base(a, p);
  });
  await h.session.publish('camera', new Track());
  assert.equal(h.pcs.length, 2);
  assert.equal(h.pcs[0].closes, 1);
  assert.equal(h.pcs[1].init.sendEncodings, undefined);
  h.settings.screenAllowed = false;
  await assert.rejects(h.session.publish('screen', new Track()), { code: 'SCREEN_BUDGET_BLOCKED' });
  assert.equal(h.pcs.length, 2);
  h.request(async () => {
    throw Object.assign(new Error('offline'), { code: 'NETWORK_OFFLINE' });
  });
  await assert.rejects(h.session.publish('camera', new Track()), { code: 'NETWORK_OFFLINE' });
  assert.equal(h.pcs.length, 3);
});
test('late publication reply cleans only its remote session and cannot overwrite a replacement', async (t) => {
  const h = await setup(t),
    gate = deferred();
  h.request((a, p) => (a === 'publish-track' ? gate.promise : h.base(a, p)));
  const old = h.session.publish('audio', new Track('audio'));
  const rejected = assert.rejects(old, { code: 'SFU_CANCELLED' });
  await tick();
  h.session.reset();
  h.request(h.base);
  const next = await h.session.publish('audio', new Track('audio'));
  await rejected;
  gate.resolve({
    sessionId: 'retired',
    sessionDescription: sdp('answer'),
    publication: { trackName: 'old', rids: [] },
  });
  await tick();
  assert.equal(h.session.publications.get('audio'), next);
  assert.equal(next.pc.closes, 0);
  assert(
    h.calls.some((c) => c.action === 'close-publication' && c.payload.sessionId === 'retired'),
  );
});
test('reset cancels pending browser offer immediately without stopping capture or waiting on the browser', async (t) => {
  const h = await setup(t),
    gate = deferred(),
    track = new Track();
  // Install the gate before the next newly allocated peer can create its offer.
  const original = Peer.prototype.createOffer;
  Peer.prototype.createOffer = () => gate.promise;
  t.after(() => {
    Peer.prototype.createOffer = original;
  });
  const next = h.session.publish('audio', track),
    rejected = assert.rejects(next, { code: 'SFU_CANCELLED' });
  await tick();
  h.session.reset();
  await rejected;
  assert.equal(track.stops, 0);
  gate.resolve(sdp('offer'));
  await tick();
  assert.equal(h.session.publications.size, 0);
});
test('publication readiness and SDP replies are validated; malformed allocated sessions are cleaned', async (t) => {
  const h = await setup(t);
  h.request(async (a, p) => (a === 'publication-ready' ? { ready: false } : h.base(a, p)));
  await assert.rejects(h.session.publish('audio', new Track('audio')), { code: 'BAD_SFU_READY' });
  assert.equal(h.session.publications.size, 0);
  assert.equal(h.ready.length, 0);
  h.request(async (a, p) =>
    a === 'publish-track'
      ? {
          sessionId: 'malformed',
          publication: { trackName: 'x' },
          sessionDescription: { type: 'offer', sdp: 'wrong' },
        }
      : h.base(a, p),
  );
  await assert.rejects(h.session.publish('audio', new Track('audio')), { code: 'BAD_SFU_ANSWER' });
  assert(
    h.calls.some((c) => c.action === 'close-publication' && c.payload.sessionId === 'malformed'),
  );
});
test('subscription reuses the wire contract, attaches received tracks and validates the answer confirmation', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata()]);
  await h.session.syncSubscriptions();
  const sub = h.session.subscriptions.get('peer:camera');
  assert(sub && !sub.negotiating && sub.readyAt > 0);
  assert.equal(h.tracks.length, 1);
  assert.equal(h.tracks[0][4](), true);
  assert.deepEqual(h.calls.find((c) => c.action === 'subscribe-track').payload, {
    publisherId: 'peer',
    kind: 'camera',
    quality: 'balanced',
    preferredRid: 'f',
  });
  assert.equal(
    h.calls.find((c) => c.action === 'renegotiate').payload.sessionDescription.type,
    'answer',
  );
  await h.session.closeSubscription('peer:camera');
  assert.equal(h.tracks[0][4](), false);
  assert.equal(h.detached[0], sub);
});
test('unwatch during a subscribe request aborts locally and closes the remote session arriving later', async (t) => {
  const h = await setup(t),
    gate = deferred();
  h.session.setPublications([metadata('screen')]);
  h.request((a, p) => (a === 'subscribe-track' ? gate.promise : h.base(a, p)));
  const pending = h.session.syncSubscriptions();
  await tick();
  h.allow(false);
  await h.session.closeSubscription('peer:screen');
  await pending;
  gate.resolve({
    sessionId: 'late-sub',
    mid: '0',
    preferredRid: null,
    sessionDescription: sdp('offer'),
  });
  await tick();
  assert.equal(h.tracks.length, 0);
  assert.equal(h.session.subscriptions.size, 0);
  assert(
    h.calls.some((c) => c.action === 'close-subscription' && c.payload.sessionId === 'late-sub'),
  );
});
test('subscription cancellation does not block a fresh join or detach its received media', async (t) => {
  const h = await setup(t),
    gate = deferred();
  h.session.setPublications([metadata()]);
  h.request((a, p) => (a === 'subscribe-track' ? gate.promise : h.base(a, p)));
  const old = h.session.syncSubscriptions();
  await tick();
  h.session.reset();
  h.request(h.base);
  h.session.setPublications([metadata('camera', 'remote-2')]);
  await h.session.syncSubscriptions();
  const next = h.session.subscriptions.get('peer:camera');
  await old;
  gate.resolve({
    sessionId: 'old-sub',
    mid: '0',
    preferredRid: 'f',
    sessionDescription: sdp('offer'),
  });
  await tick();
  assert.equal(h.session.subscriptions.get('peer:camera'), next);
  assert.equal(h.detached.length, 0);
  assert.equal(next.pc.closes, 0);
});
test('catalog validation is atomic and stale list responses cannot overwrite broadcasts', async (t) => {
  const h = await setup(t);
  assert(h.session.setPublications([metadata()]));
  const before = h.session.getPublications();
  assert(Object.isFrozen(before) && Object.isFrozen(before[0]) && Object.isFrozen(before[0].rids));
  for (const rows of [
    [metadata(), metadata()],
    [{ ...metadata(), kind: 'unknown' }],
    [{ ...metadata(), kind: ['audio'] }],
    [{ ...metadata(), rids: ['x'] }],
    null,
  ])
    assert.equal(h.session.setPublications(rows), false);
  assert.equal(h.session.getPublications(), before);
  const gate = deferred();
  h.request(() => gate.promise);
  const pending = h.session.refreshPublications();
  h.session.setPublications([metadata('camera', 'new')]);
  gate.resolve({ publications: [metadata()] });
  await pending;
  assert.equal(h.session.getPublications()[0].sessionId, 'new');
});
test('layer updates are serialized and null responses preserve single-layer truth', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata()]);
  await h.session.syncSubscriptions();
  const sub = h.session.subscriptions.get('peer:camera'),
    gate = deferred();
  sub.preferredRid = 'q';
  h.request((a, p) =>
    a === 'update-subscription' && p.preferredRid === 'f' ? gate.promise : h.base(a, p),
  );
  const first = h.session.setLayer(sub.key, 'f'),
    last = h.session.setLayer(sub.key, 'q');
  await tick();
  assert.equal(h.calls.filter((c) => c.action === 'update-subscription').length, 1);
  gate.resolve({ preferredRid: 'f' });
  await Promise.all([first, last]);
  assert.equal(sub.preferredRid, 'q');
  h.request(async () => ({ preferredRid: null }));
  await h.session.setLayer(sub.key, 'f');
  assert.equal(sub.preferredRid, null);
  h.request(async () => ({ preferredRid: ['f'] }));
  await assert.rejects(h.session.setLayer(sub.key, 'f'), { code: 'BAD_SFU_RIDS' });
  assert.equal(sub.preferredRid, null);
});
test('malformed audio subscription offers retry with the existing backoff and fall back after three attempts', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata('audio')]);
  h.request(async (a, p) =>
    a === 'subscribe-track'
      ? { sessionId: 'bad', mid: '0', sessionDescription: sdp('answer') }
      : h.base(a, p),
  );
  await h.session.syncSubscriptions();
  assert.equal(h.retries.length, 1);
  await h.advance(900);
  assert.equal(h.retries.length, 2);
  await h.advance(1800);
  assert.deepEqual(
    h.retries.map((r) => r.attempt),
    [1, 2, 3],
  );
  assert.deepEqual(h.fallback, ['subscription']);
});
test('remote audio subscription failure does not trigger fallback while local audio publication is active', async (t) => {
  const h = await setup(t);
  await h.session.publish('audio', new Track('audio'));
  assert.equal(h.session.publications.get('audio')?.ready, true);
  h.session.setPublications([metadata('audio')]);
  h.request(async (a, p) =>
    a === 'subscribe-track'
      ? { sessionId: 'bad', mid: '0', sessionDescription: sdp('answer') }
      : h.base(a, p),
  );
  await h.session.syncSubscriptions();
  await h.advance(900);
  await h.advance(1800);
  assert.deepEqual(
    h.retries.map((r) => r.attempt),
    [1, 2, 3],
  );
  assert.deepEqual(h.fallback, []);
});
test('connection failure handlers and timers from a reset session cannot affect the next call', async (t) => {
  const h = await setup(t);
  const pub = await h.session.publish('audio', new Track('audio')),
    handler = pub.pc.onconnectionstatechange;
  h.session.reset();
  await h.session.publish('audio', new Track('audio'));
  pub.pc.connectionState = 'failed';
  handler();
  await h.advance(60000);
  assert.deepEqual(h.fallback, []);
  assert.equal(h.session.publications.get('audio').pc.closes, 0);
});
test('gathering and connection waits remove all listeners and timers on cancellation', async (t) => {
  const h = await setup(t);
  const original = Peer.prototype.createOffer;
  Peer.prototype.createOffer = async function () {
    this.iceGatheringState = 'gathering';
    return sdp('offer');
  };
  t.after(() => {
    Peer.prototype.createOffer = original;
  });
  const pending = h.session.publish('audio', new Track('audio')),
    reject = assert.rejects(pending, { code: 'SFU_CANCELLED' });
  await tick();
  assert.equal(h.pcs[0].listeners, 2);
  h.session.reset();
  await reject;
  assert.equal(h.pcs[0].listeners, 0);
  await h.advance(20000);
  assert.equal(h.calls.filter((c) => c.action === 'publish-track').length, 0);
});
test('publication connection timeout remains bounded and restores all waiting listeners', async (t) => {
  const h = await setup(t),
    pending = h.session.publish('audio', new Track('audio'));
  const rejected = assert.rejects(pending, { code: 'SFU_CONNECT_TIMEOUT' });
  h.pcs[0].connectionState = 'new';
  h.pcs[0].iceConnectionState = 'new';
  await tick();
  assert.equal(h.pcs[0].listeners, 2);
  await h.advance(14000);
  await rejected;
  assert.equal(h.pcs[0].listeners, 0);
  assert.equal(h.pcs[0].closes, 1);
});
test('a stale publication refresh schedules the new session without waiting for another broadcast', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata()]);
  h.list([metadata('camera', 'remote-2')]);
  let first = true;
  h.request(async (a, p) => {
    if (a === 'subscribe-track' && first) {
      first = false;
      throw Object.assign(new Error('stale'), { code: 'PUBLICATION_STALE' });
    }
    return h.base(a, p);
  });
  await h.session.syncSubscriptions();
  await tick();
  assert.equal(h.session.subscriptions.get('peer:camera').publisherSessionId, 'remote-2');
});
test('layer replies arriving after close cannot mutate a replacement subscription', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata()]);
  await h.session.syncSubscriptions();
  const old = h.session.subscriptions.get('peer:camera'),
    gate = deferred();
  old.preferredRid = 'q';
  h.request((a, p) => (a === 'update-subscription' ? gate.promise : h.base(a, p)));
  const pending = h.session.setLayer(old.key, 'f'),
    rejected = assert.rejects(pending, { code: 'SFU_CANCELLED' });
  await tick();
  await h.session.closeSubscription(old.key);
  await rejected;
  h.request(h.base);
  await h.session.syncSubscriptions();
  const next = h.session.subscriptions.get(old.key);
  gate.resolve({ preferredRid: 'h' });
  await tick();
  assert.equal(next.preferredRid, 'f');
  assert.notEqual(next, old);
});
test('a publication broadcast cancels obsolete pending subscriptions and immediately negotiates the replacement', async (t) => {
  const h = await setup(t),
    gate = deferred();
  h.session.setPublications([metadata()]);
  h.request((a, p) => (a === 'subscribe-track' ? gate.promise : h.base(a, p)));
  const old = h.session.syncSubscriptions();
  await tick();
  h.session.setPublications([metadata('camera', 'remote-new')]);
  h.request(h.base);
  await h.session.syncSubscriptions();
  await old;
  const next = h.session.subscriptions.get('peer:camera');
  assert.equal(next.publisherSessionId, 'remote-new');
  gate.resolve({
    sessionId: 'retired-pending',
    mid: '0',
    preferredRid: 'f',
    sessionDescription: sdp('offer'),
  });
  await tick();
  assert.equal(h.session.subscriptions.get('peer:camera'), next);
  assert.equal(next.pc.closes, 0);
});

test('receiver cleanup exceptions cannot leak SFU peers or skip remote cleanup', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata()]);
  await h.session.syncSubscriptions();
  const sub = h.session.subscriptions.get('peer:camera');
  h.onClosed(() => {
    throw new Error('renderer cleanup failed');
  });
  await h.session.closeSubscription(sub.key);
  assert.equal(sub.pc.closes, 1);
  assert.equal(h.session.subscriptions.size, 0);
  assert.equal(h.warnings.length, 1);
  assert(
    h.calls.some((c) => c.action === 'close-subscription' && c.payload.sessionId === sub.sessionId),
  );
});

test('replacing a live sender during readiness preserves the publication and its failure handler', async (t) => {
  const h = await setup(t),
    gate = deferred(),
    old = new Track('audio'),
    replacement = new Track('audio');
  h.request((action, payload) =>
    action === 'publication-ready' ? gate.promise : h.base(action, payload),
  );
  const pending = h.session.publish('audio', old);
  await tick();
  const pub = h.session.publications.get('audio');
  pub.sender.track = replacement;
  old.stop();
  gate.resolve({ ready: true, rids: [] });
  assert.equal(await pending, pub);
  assert.equal(pub.ready, true);
  pub.pc.connectionState = 'failed';
  pub.pc.onconnectionstatechange();
  await h.advance(500);
  assert.deepEqual(h.fallback, []);
  assert.notEqual(h.session.publications.get('audio'), pub);
  assert.equal(h.session.publications.get('audio').sender.track, replacement);
  assert.equal(replacement.stops, 0);
});

test('video subscription exhausts four attempts without changing voice transport; a new session resets the budget', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata()]);
  h.request(async (action, payload) =>
    action === 'subscribe-track'
      ? { sessionId: 'bad', mid: '0', sessionDescription: sdp('answer') }
      : h.base(action, payload),
  );
  await h.session.syncSubscriptions();
  for (const delay of [900, 1800, 3600]) await h.advance(delay);
  assert.deepEqual(
    h.retries.map((r) => r.attempt),
    [1, 2, 3, 4],
  );
  await h.advance(60000);
  await h.session.syncSubscriptions();
  assert.equal(h.retries.length, 4);
  assert.deepEqual(h.fallback, []);
  h.request(h.base);
  h.session.setPublications([metadata('camera', 'remote-2')]);
  await h.session.syncSubscriptions();
  assert.equal(h.session.subscriptions.get('peer:camera').publisherSessionId, 'remote-2');
});

test('an unfinished video request cannot block voice subscriptions and reset settles both negotiations', async (t) => {
  const h = await setup(t),
    gate = deferred();
  h.session.setPublications([metadata(), metadata('audio', 'voice-1')]);
  h.request((action, payload) =>
    action === 'subscribe-track' && payload.kind === 'camera'
      ? gate.promise
      : h.base(action, payload),
  );
  const pending = h.session.syncSubscriptions();
  await tick();
  assert.equal(h.session.subscriptions.get('peer:audio').negotiating, false);
  assert(h.calls.some((c) => c.action === 'renegotiate'));
  h.session.reset();
  await pending;
  gate.resolve({ sessionId: 'late-video', mid: '0', sessionDescription: sdp('offer') });
  await tick();
  assert.equal(h.session.subscriptions.size, 0);
  assert(
    h.calls.some((c) => c.action === 'close-subscription' && c.payload.sessionId === 'late-video'),
  );
});

test('native subscription failure after the queue finishes schedules a new negotiation', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata('audio')]);
  await h.session.syncSubscriptions();
  const old = h.session.subscriptions.get('peer:audio');
  old.pc.connectionState = 'failed';
  old.pc.onconnectionstatechange();
  assert.equal(h.session.subscriptions.size, 0);
  assert.equal(h.retries.length, 1);
  await h.advance(900);
  const next = h.session.subscriptions.get('peer:audio');
  assert(next && next !== old && !next.negotiating);
  assert.deepEqual(h.fallback, []);
});

test('prioritizeH264 ranks High Profile H264 ahead of Constrained Baseline while keeping fallback codecs', async () => {
  const { prioritizeH264 } = await import('../src/lib/voice/sfu-encoding.ts');
  const originalSender = globalThis.RTCRtpSender;
  try {
    globalThis.RTCRtpSender = {
      getCapabilities: (kind) =>
        kind === 'video'
          ? {
              codecs: [
                { mimeType: 'video/VP8', clockRate: 90000 },
                {
                  mimeType: 'video/H264',
                  clockRate: 90000,
                  sdpFmtpLine: 'profile-level-id=42e01f',
                },
                {
                  mimeType: 'video/H264',
                  clockRate: 90000,
                  sdpFmtpLine: 'profile-level-id=640032',
                },
                {
                  mimeType: 'video/H264',
                  clockRate: 90000,
                  sdpFmtpLine: 'profile-level-id=42e02a',
                },
                { mimeType: 'video/VP9', clockRate: 90000 },
              ],
            }
          : { codecs: [] },
    };
    let preferred = null;
    const mockTransceiver = {
      setCodecPreferences: (codecs) => {
        preferred = codecs;
      },
    };
    const applied = prioritizeH264(mockTransceiver);
    assert.equal(applied, true);
    assert.equal(preferred[0].mimeType, 'video/H264');
    assert.match(preferred[0].sdpFmtpLine, /640032/);
    assert.match(preferred[1].sdpFmtpLine, /42e02a/);
    assert.match(preferred[2].sdpFmtpLine, /42e01f/);
    assert.equal(preferred.length, 5);
  } finally {
    globalThis.RTCRtpSender = originalSender;
  }
});

test('screen publication prioritizes modern hardware/VP9 codecs ahead of VP8 in auto mode and honors explicit screenCodec', async (t) => {
  const h = await setup(t);
  const originalSender = globalThis.RTCRtpSender;
  try {
    globalThis.RTCRtpSender = {
      getCapabilities: (kind) =>
        kind === 'video'
          ? {
              codecs: [
                { mimeType: 'video/VP8', clockRate: 90000 },
                {
                  mimeType: 'video/H264',
                  clockRate: 90000,
                  sdpFmtpLine: 'packetization-mode=1;profile-level-id=640032',
                },
                { mimeType: 'video/VP9', clockRate: 90000, sdpFmtpLine: 'profile-id=0' },
              ],
            }
          : { codecs: [] },
    };
    const autoTrack = new Track('video');
    const autoPromise = h.session.publish('screen', autoTrack);
    await h.advance(100);
    assert(await autoPromise);
    assert.notEqual(h.pcs.at(-1)?.tr?.preferredCodecs?.[0]?.mimeType, 'video/VP8');
    assert.equal(h.pcs.at(-1)?.tr?.preferredCodecs?.at(-1)?.mimeType, 'video/VP8');

    h.settings.screenCodec = 'vp9';
    const vp9Promise = h.session.publish('screen', new Track('video'));
    await h.advance(100);
    assert(await vp9Promise);
    assert.equal(h.pcs.at(-1)?.tr?.preferredCodecs?.[0]?.mimeType, 'video/VP9');
    assert.equal(h.pcs.at(-1)?.tr?.preferredCodecs?.length, 3);

    h.settings.screenCodec = 'h264';
    const h264Promise = h.session.publish('screen', new Track('video'));
    await h.advance(100);
    assert(await h264Promise);
    assert.equal(h.pcs.at(-1)?.tr?.preferredCodecs?.[0]?.mimeType, 'video/H264');
    assert.equal(h.pcs.at(-1)?.tr?.preferredCodecs?.length, 3);
  } finally {
    globalThis.RTCRtpSender = originalSender;
  }
});

test('prioritizeH264 keeps paired video/rtx directly attached to each codec', async () => {
  const { prioritizeH264 } = await import('../src/lib/voice/sfu-encoding.ts');
  const originalSender = globalThis.RTCRtpSender;
  try {
    globalThis.RTCRtpSender = {
      getCapabilities: () => ({
        codecs: [
          { mimeType: 'video/VP8', clockRate: 90000 },
          { mimeType: 'video/rtx', clockRate: 90000, sdpFmtpLine: 'apt=96' },
          { mimeType: 'video/H264', clockRate: 90000, sdpFmtpLine: 'profile-level-id=42e01f' },
          { mimeType: 'video/rtx', clockRate: 90000, sdpFmtpLine: 'apt=102' },
        ],
      }),
    };
    let preferred = null;
    prioritizeH264({ setCodecPreferences: (c) => (preferred = c) });
    assert.equal(preferred[0].mimeType, 'video/H264');
    assert.equal(preferred[1].mimeType, 'video/rtx');
    assert.equal(preferred[1].sdpFmtpLine, 'apt=102');
    assert.equal(preferred[2].mimeType, 'video/VP8');
    assert.equal(preferred[3].mimeType, 'video/rtx');
  } finally {
    globalThis.RTCRtpSender = originalSender;
  }
});

test('prioritizeScreenCodec supports AV1 while keeping paired video/rtx attached', async () => {
  const { prioritizeScreenCodec } = await import('../src/lib/voice/sfu-encoding.ts');
  const originalSender = globalThis.RTCRtpSender;
  try {
    globalThis.RTCRtpSender = {
      getCapabilities: () => ({
        codecs: [
          { mimeType: 'video/VP8', clockRate: 90000 },
          { mimeType: 'video/rtx', clockRate: 90000, sdpFmtpLine: 'apt=96' },
          { mimeType: 'video/AV1', clockRate: 90000 },
          { mimeType: 'video/rtx', clockRate: 90000, sdpFmtpLine: 'apt=45' },
        ],
      }),
    };
    let preferred = null;
    assert.equal(
      prioritizeScreenCodec({ setCodecPreferences: (c) => (preferred = c) }, 'av1'),
      true,
    );
    assert.equal(preferred[0].mimeType, 'video/AV1');
    assert.equal(preferred[1].mimeType, 'video/rtx');
    assert.equal(preferred[1].sdpFmtpLine, 'apt=45');
    assert.equal(preferred[2].mimeType, 'video/VP8');
  } finally {
    globalThis.RTCRtpSender = originalSender;
  }
});

test('prioritizeScreenCodec ranks VP9 Profile 0 ahead of Profile 2 while preserving RTX', async () => {
  const { prioritizeScreenCodec } = await import('../src/lib/voice/sfu-encoding.ts');
  const originalSender = globalThis.RTCRtpSender;
  try {
    globalThis.RTCRtpSender = {
      getCapabilities: () => ({
        codecs: [
          { mimeType: 'video/VP9', clockRate: 90000, sdpFmtpLine: 'profile-id=2' },
          { mimeType: 'video/rtx', clockRate: 90000, sdpFmtpLine: 'apt=100' },
          { mimeType: 'video/VP9', clockRate: 90000, sdpFmtpLine: 'profile-id=0' },
          { mimeType: 'video/rtx', clockRate: 90000, sdpFmtpLine: 'apt=98' },
        ],
      }),
    };
    let preferred = null;
    assert.equal(
      prioritizeScreenCodec({ setCodecPreferences: (c) => (preferred = c) }, 'vp9'),
      true,
    );
    assert.equal(preferred[0].sdpFmtpLine, 'profile-id=0');
    assert.equal(preferred[1].sdpFmtpLine, 'apt=98');
    assert.equal(preferred[2].sdpFmtpLine, 'profile-id=2');
  } finally {
    globalThis.RTCRtpSender = originalSender;
  }
});

test('disconnected SFU subscription recovers cleanly only if disconnected exceeds 4500 ms', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata('screen', 'p1')]);
  await h.session.syncSubscriptions();
  const sub = h.session.subscriptions.get('peer:screen');
  const subPc = sub.pc;
  // Brief flicker recovers within 4500ms -> no teardown.
  subPc.connectionState = 'disconnected';
  subPc.onconnectionstatechange?.();
  await h.advance(3000);
  subPc.connectionState = 'connected';
  subPc.onconnectionstatechange?.();
  await h.advance(3000);
  assert.equal(h.session.subscriptions.get('peer:screen'), sub);

  // Sustained disconnected > 4500ms closes only that stale subscription and retries cleanly.
  subPc.connectionState = 'disconnected';
  subPc.onconnectionstatechange?.();
  await h.advance(4600);
  assert.equal(subPc.connectionState, 'closed');
  assert.equal(subPc.closes, 1);
});

test('voiceAudioSdp enables Opus in-band FEC, disables DTX, forces mono on m=audio and leaves video untouched', async () => {
  const { voiceAudioSdp } = await import('../src/lib/voice/sfu-encoding.ts');
  const withoutFmtp = {
    type: 'answer',
    sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 VP8/90000\r\n',
  };
  const added = voiceAudioSdp(withoutFmtp);
  assert.match(added.sdp, /a=fmtp:111 .*useinbandfec=1.*usedtx=0.*stereo=0.*sprop-stereo=0/);
  assert.doesNotMatch(added.sdp, /m=video[\s\S]*useinbandfec/);

  const withExisting = {
    type: 'offer',
    sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;usedtx=1;stereo=1;useinbandfec=0;foo=bar\r\n',
  };
  const replaced = voiceAudioSdp(withExisting);
  assert.match(replaced.sdp, /minptime=10/);
  assert.match(replaced.sdp, /foo=bar/);
  assert.match(replaced.sdp, /useinbandfec=1/);
  assert.match(replaced.sdp, /usedtx=0/);
  assert.match(replaced.sdp, /stereo=0/);
  assert.match(replaced.sdp, /sprop-stereo=0/);
  assert.doesNotMatch(replaced.sdp, /usedtx=1|useinbandfec=0|stereo=1/);
});

test('SFU voice audio publish/subscribe applies Opus FEC/mono tuning and high network priority while keeping screen-audio untouched', async (t) => {
  const h = await setup(t);
  const mic = new Track('audio');
  const pub = await h.session.publish('audio', mic);
  assert.ok(pub);
  assert.equal(h.pcs[0].init.sendEncodings?.[0]?.networkPriority, 'high');
  assert.match(h.pcs[0].remoteDescription.sdp, /useinbandfec=1/);
  assert.match(h.pcs[0].remoteDescription.sdp, /usedtx=0/);
  assert.match(h.pcs[0].remoteDescription.sdp, /stereo=0/);

  const screenAudio = new Track('audio');
  const screenPub = await h.session.publish('screen-audio', screenAudio);
  assert.ok(screenPub);
  assert.doesNotMatch(h.pcs[1].remoteDescription.sdp, /stereo=0/);

  h.session.setPublications([metadata('audio', 'a1')]);
  await h.session.syncSubscriptions();
  const sub = h.session.subscriptions.get('peer:audio');
  assert.ok(sub);
  assert.match(sub.pc.remoteDescription.sdp, /useinbandfec=1/);
  assert.match(sub.pc.remoteDescription.sdp, /usedtx=0/);
});

test('voice repairs a sustained disconnect quickly without disturbing screen', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata('audio', 'v1'), metadata('screen', 's1')]);
  await h.session.syncSubscriptions();
  const pc = h.session.subscriptions.get('peer:audio').pc,
    screen = h.session.subscriptions.get('peer:screen');
  pc.connectionState = 'disconnected';
  pc.onconnectionstatechange();
  await h.advance(1900);
  assert.equal(pc.closes, 0);
  await h.advance(101);
  assert.equal(pc.closes, 1);
  await h.advance(400);
  assert.ok(h.session.subscriptions.get('peer:audio'));
  assert.equal(h.session.subscriptions.get('peer:screen'), screen);
});
test('connected SFU repairs only sustained missing audio packets, ignoring mute and old PCs', async (t) => {
  const h = await setup(t);
  h.session.setPublications([metadata('audio', 'v1')]);
  await h.session.syncSubscriptions();
  const pc = h.session.subscriptions.get('peer:audio').pc;
  const sample = (n, time, active = true) =>
    h.session.observeAudio('peer:audio', pc, n, active, time);
  sample(10, 0);
  sample(10, 5000);
  sample(10, 10000, false);
  sample(10, 15000);
  sample(11, 20000);
  sample(11, 25000);
  assert.equal(pc.closes, 0);
  sample(11, 30000);
  assert.equal(pc.closes, 1);
  await h.advance(500);
  const next = h.session.subscriptions.get('peer:audio');
  assert.ok(next);
  sample(11, 35000);
  sample(11, 40000);
  sample(11, 45000);
  assert.equal(next.pc.closes, 0);
});

test('SFU publication recovery and subscription retry refresh ICE credentials before reconnecting', async (t) => {
  const h = await setup(t);
  const mic = new Track('audio');
  const pub = await h.session.publish('audio', mic);
  assert.equal(h.iceRefreshes, 0);

  // Trigger publication recovery directly (e.g. after ICE failure)
  await h.session.publish('audio', mic, true);
  assert.equal(h.iceRefreshes, 1);

  // Trigger subscription retry on connection failure
  h.session.setPublications([metadata('audio', 'a1')]);
  await h.session.syncSubscriptions();
  const sub = h.session.subscriptions.get('peer:audio');
  assert.ok(sub);
  sub.pc.connectionState = 'failed';
  sub.pc.onconnectionstatechange?.();
  await h.advance(950);
  assert.equal(h.iceRefreshes, 2);
});

test('native-h264 screen publish restores screen track constraints when closed or reset', async (t) => {
  const h = await setup(t);
  h.settings.screenCodec = 'native-h264';
  const applied = [];
  const screenTrack = new Track('video');
  screenTrack.applyConstraints = async (c) => {
    applied.push(c);
  };
  let listener = null;
  const prevWin = globalThis.window;
  globalThis.window = {
    TronoDesktop: {
      screenPublisher: {
        probe: async () => ({ available: true, supported: true, encoders: ['NVENC'] }),
        start: async () => {
          queueMicrotask(() => {
            listener?.({
              event: 'sdp_offer',
              sdp: 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=mid:0\r\n',
            });
          });
          return { ok: true };
        },
        setAnswer: async () => {
          queueMicrotask(() => {
            listener?.({ event: 'webrtc_state', state: 'connected' });
          });
          return { ok: true };
        },
        setBitrate: async () => ({ ok: true }),
        requestKeyFrame: async () => ({ ok: true }),
        stop: async () => ({ ok: true }),
        onEvent: (fn) => {
          listener = fn;
          return () => {
            if (listener === fn) listener = null;
          };
        },
      },
    },
  };
  t.after(() => {
    globalThis.window = prevWin;
  });
  await h.session.publish('screen', screenTrack);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].width.max, 320);
  assert.equal(applied[0].height.max, 180);

  await h.session.closePublication('screen');
  assert.equal(applied.length, 2);
  assert.equal(applied[1].width.ideal, 1920);
  assert.equal(applied[1].height.ideal, 1080);
  assert.equal(applied[1].frameRate.ideal, 60);
});
