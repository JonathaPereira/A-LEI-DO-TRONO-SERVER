'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const modulePromise = import('../src/lib/voice/stream-pip.ts');

test('isPictureInPictureSupported validates document support, video method and disablePictureInPicture', async () => {
  const { isPictureInPictureSupported } = await modulePromise;

  const video = {
    readyState: 2,
    disablePictureInPicture: false,
    requestPictureInPicture: async () => ({}),
  };

  assert.equal(isPictureInPictureSupported({ pictureInPictureEnabled: true }, video), true);
  assert.equal(isPictureInPictureSupported({ pictureInPictureEnabled: false }, video), false);
  assert.equal(isPictureInPictureSupported({}, video), false);
  assert.equal(isPictureInPictureSupported(null, video), false);
  assert.equal(isPictureInPictureSupported({ pictureInPictureEnabled: true }, null), false);
  assert.equal(
    isPictureInPictureSupported(
      { pictureInPictureEnabled: true },
      { ...video, disablePictureInPicture: true },
    ),
    false,
  );
  assert.equal(
    isPictureInPictureSupported(
      { pictureInPictureEnabled: true },
      { readyState: 2, disablePictureInPicture: false },
    ),
    false,
  );
});

test('togglePictureInPicture enters and exits PiP cleanly and handles rejections without throwing', async () => {
  const { togglePictureInPicture } = await modulePromise;

  let entered = 0;
  let exited = 0;
  let played = 0;

  const doc = {
    pictureInPictureEnabled: true,
    pictureInPictureElement: null,
    async exitPictureInPicture() {
      exited++;
      doc.pictureInPictureElement = null;
    },
  };

  const video = {
    readyState: 0,
    paused: true,
    disablePictureInPicture: false,
    async play() {
      played++;
      video.readyState = 2;
      video.paused = false;
    },
    async requestPictureInPicture() {
      entered++;
      doc.pictureInPictureElement = video;
      return {};
    },
  };

  const first = await togglePictureInPicture(doc, video);
  assert.equal(first, true);
  assert.equal(played, 1);
  assert.equal(entered, 1);
  assert.equal(exited, 0);
  assert.equal(doc.pictureInPictureElement, video);

  const second = await togglePictureInPicture(doc, video);
  assert.equal(second, false);
  assert.equal(entered, 1);
  assert.equal(exited, 1);
  assert.equal(doc.pictureInPictureElement, null);

  const rejectingVideo = {
    readyState: 2,
    paused: false,
    disablePictureInPicture: false,
    async requestPictureInPicture() {
      throw new Error('NotAllowedError');
    },
  };
  const rejected = await togglePictureInPicture(doc, rejectingVideo);
  assert.equal(rejected, false);
  assert.equal(doc.pictureInPictureElement, null);
});

test('exitPictureInPictureIfActive only exits when the given video is the active PiP element', async () => {
  const { exitPictureInPictureIfActive, isVideoInPictureInPicture } = await modulePromise;

  let exited = 0;
  const videoA = { readyState: 2, requestPictureInPicture: async () => ({}) };
  const videoB = { readyState: 2, requestPictureInPicture: async () => ({}) };
  const doc = {
    pictureInPictureEnabled: true,
    pictureInPictureElement: videoA,
    async exitPictureInPicture() {
      exited++;
      doc.pictureInPictureElement = null;
    },
  };

  assert.equal(isVideoInPictureInPicture(doc, videoA), true);
  assert.equal(isVideoInPictureInPicture(doc, videoB), false);

  const skipped = await exitPictureInPictureIfActive(doc, videoB);
  assert.equal(skipped, false);
  assert.equal(exited, 0);
  assert.equal(doc.pictureInPictureElement, videoA);

  const closed = await exitPictureInPictureIfActive(doc, videoA);
  assert.equal(closed, true);
  assert.equal(exited, 1);
  assert.equal(doc.pictureInPictureElement, null);

  const alreadyClosed = await exitPictureInPictureIfActive(doc, videoA);
  assert.equal(alreadyClosed, false);
  assert.equal(exited, 1);
});

test('computePipDimensions and computePresetSize preserve stream aspect ratio and screen bounds', async () => {
  const { computePipDimensions, computePresetSize } = await modulePromise;

  const hd169 = computePipDimensions({ videoWidth: 1920, videoHeight: 1080 }, 1920, 1080);
  assert.equal(hd169.width, 640);
  assert.equal(hd169.height, 360);

  const ultrawide = computePipDimensions({ videoWidth: 3440, videoHeight: 1440 }, 1920, 1080);
  assert.equal(ultrawide.width, 640);
  assert.ok(ultrawide.height >= 260 && ultrawide.height <= 280);

  const fromTrack = computePipDimensions(
    {
      videoWidth: 0,
      videoHeight: 0,
      srcObject: {
        getVideoTracks: () => [{ getSettings: () => ({ width: 1280, height: 960 }) }],
      },
    },
    1920,
    1080,
  );
  assert.equal(fromTrack.width, 640);
  assert.equal(fromTrack.height, 480);

  const smallScreen = computePipDimensions({ videoWidth: 1920, videoHeight: 1080 }, 800, 600);
  assert.ok(smallScreen.width <= 520);
  assert.equal(smallScreen.height, Math.round(smallScreen.width / (16 / 9)));

  const presetG = computePresetSize(960, 16 / 9, 1920, 1080);
  assert.deepEqual(presetG, { width: 960, height: 540 });
});

function createFakePopupWindow() {
  const listeners = new Map();
  const resizeCalls = [];
  const buttons = [];
  let closed = false;
  let createdVideo = null;

  const makeEl = (tag) => {
    const elListeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      title: '',
      type: '',
      srcObject: null,
      autoplay: false,
      muted: false,
      playsInline: false,
      children: [],
      attributes: {},
      setAttribute(k, v) {
        this.attributes[k] = v;
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        if (!elListeners.has(type)) elListeners.set(type, new Set());
        elListeners.get(type).add(fn);
      },
      click() {
        for (const fn of elListeners.get('click') || []) {
          fn({ stopPropagation() {} });
        }
      },
      pause() {},
      play: async () => {},
    };
    if (tag === 'button') buttons.push(el);
    if (tag === 'video') createdVideo = el;
    return el;
  };

  const fakeDoc = {
    title: '',
    head: makeEl('head'),
    body: makeEl('body'),
    createElement: (tag) => makeEl(tag),
  };

  const win = {
    get closed() {
      return closed;
    },
    document: fakeDoc,
    innerWidth: 640,
    innerHeight: 360,
    outerWidth: 656,
    outerHeight: 399,
    screen: { availWidth: 1920, availHeight: 1080 },
    resizeCalls,
    buttons,
    getVideo: () => createdVideo,
    resizeTo(w, h) {
      resizeCalls.push([w, h]);
    },
    close() {
      closed = true;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type) {
      for (const fn of [...(listeners.get(type) || [])]) fn();
    },
  };
  return win;
}

test('Electron floating PiP opens resizable window, compensates chrome, preserves borrowed tracks and syncs stream', async () => {
  const {
    isPictureInPictureSupported,
    isVideoInPictureInPicture,
    syncPictureInPictureStream,
    togglePictureInPicture,
  } = await modulePromise;

  let stopCalled = 0;
  const fakeTrack = {
    stop() {
      stopCalled++;
    },
    getSettings: () => ({ width: 1920, height: 1080 }),
  };
  const streamA = { id: 'stream-a', getVideoTracks: () => [fakeTrack] };
  const streamB = { id: 'stream-b', getVideoTracks: () => [fakeTrack] };

  const popup = createFakePopupWindow();
  const openCalls = [];
  const hostWin = {
    TronoDesktop: {},
    screen: { availWidth: 1920, availHeight: 1080 },
    focused: false,
    focus() {
      this.focused = true;
    },
    open(url, name, features) {
      openCalls.push({ url, name, features });
      return popup;
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const doc = {
    pictureInPictureEnabled: false,
    pictureInPictureElement: null,
    defaultView: hostWin,
  };

  const dispatchedEvents = [];
  const sourceVideo = {
    readyState: 2,
    paused: false,
    videoWidth: 1920,
    videoHeight: 1080,
    srcObject: streamA,
    dispatchEvent(ev) {
      dispatchedEvents.push(ev.type);
      return true;
    },
  };

  assert.equal(isPictureInPictureSupported(doc, sourceVideo), true);

  const entered = await togglePictureInPicture(doc, sourceVideo, { title: 'Transmissão de Jon' });
  assert.equal(entered, true);
  assert.equal(openCalls.length, 1);
  assert.equal(openCalls[0].url, 'about:blank');
  assert.equal(openCalls[0].name, 'mn-stream-pip');
  assert.match(openCalls[0].features, /width=640,height=360,resizable=yes/);
  assert.equal(isVideoInPictureInPicture(doc, sourceVideo), true);
  assert.equal(popup.document.title, 'Transmissão de Jon · Mesa Negra');
  assert.equal(popup.getVideo().srcObject, streamA);
  // Chrome compensation: +16 width, +39 height
  assert.deepEqual(popup.resizeCalls[0], [656, 399]);

  // Preset G (960x540 + 16x39 chrome = 976x579)
  const gBtn = popup.buttons.find((b) => b.textContent === 'G');
  assert.ok(gBtn, 'G preset button must exist');
  gBtn.click();
  assert.deepEqual(popup.resizeCalls.at(-1), [976, 579]);

  // Sync stream update seamlessly while open
  syncPictureInPictureStream(sourceVideo, streamB);
  assert.equal(popup.getVideo().srcObject, streamB);

  // Return button focuses host, closes popup, detaches srcObject, NEVER stops tracks
  const backBtn = popup.buttons.find((b) => b.textContent === 'Voltar');
  assert.ok(backBtn, 'Voltar button must exist');
  backBtn.click();
  assert.equal(hostWin.focused, true);
  assert.equal(popup.closed, true);
  assert.equal(popup.getVideo().srcObject, null);
  assert.equal(stopCalled, 0, 'PiP must NEVER stop borrowed MediaStreamTracks');
  assert.equal(isVideoInPictureInPicture(doc, sourceVideo), false);
  assert.deepEqual(dispatchedEvents, ['enterpictureinpicture', 'leavepictureinpicture']);
});

test('Web Document Picture-in-Picture opens resizable window and cleans up on pagehide', async () => {
  const { isVideoInPictureInPicture, togglePictureInPicture } = await modulePromise;
  const popup = createFakePopupWindow();
  const reqArgs = [];
  const hostWin = {
    screen: { availWidth: 1920, availHeight: 1080 },
    documentPictureInPicture: {
      async requestWindow(opts) {
        reqArgs.push(opts);
        return popup;
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const doc = {
    pictureInPictureEnabled: false,
    pictureInPictureElement: null,
    defaultView: hostWin,
  };
  const sourceVideo = {
    readyState: 2,
    paused: false,
    videoWidth: 1920,
    videoHeight: 1080,
    srcObject: { id: 'web-stream' },
  };

  const entered = await togglePictureInPicture(doc, sourceVideo);
  assert.equal(entered, true);
  assert.deepEqual(reqArgs[0], { width: 640, height: 360, disallowReturnToOpener: false });
  assert.equal(isVideoInPictureInPicture(doc, sourceVideo), true);

  popup.dispatch('pagehide');
  assert.equal(isVideoInPictureInPicture(doc, sourceVideo), false);
  assert.equal(popup.getVideo().srcObject, null);
});

test('electron/main.cjs restricts floating PiP popup strictly to mn-stream-pip about:blank with resizable options', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const mainSrc = fs.readFileSync(path.resolve(__dirname, '../electron/main.cjs'), 'utf8');
  assert.match(mainSrc, /frameName === 'mn-stream-pip'/);
  assert.match(mainSrc, /resizable:\s*true/);
  assert.match(mainSrc, /alwaysOnTop:\s*true/);
  assert.match(mainSrc, /backgroundThrottling:\s*false/);
});
