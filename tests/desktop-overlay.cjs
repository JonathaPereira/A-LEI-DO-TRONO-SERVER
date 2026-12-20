'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  createGameOverlay,
  overlayConfigPayload,
  overlayStatePayload,
  overlayToastPayload,
  buildOverlayHtml,
  cornerBounds,
} = require('../electron/overlay.cjs');
const { DesktopPreferences } = require('../electron/preferences.cjs');
const { createDesktopOverlay } = require('../src/lib/desktop/overlay.ts');

function createFakeElectronEnv() {
  const windows = [];
  const registeredShortcuts = new Map();
  const screenEmitter = new EventEmitter();
  screenEmitter.getPrimaryDisplay = () => ({
    workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  });

  class FakeWebContents extends EventEmitter {
    constructor() {
      super();
      this.sent = [];
      this.windowOpenHandler = null;
    }
    setWindowOpenHandler(fn) {
      this.windowOpenHandler = fn;
    }
    send(channel, payload) {
      this.sent.push({ channel, payload });
    }
  }

  class FakeBrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new FakeWebContents();
      this.bounds = { x: options.x, y: options.y, width: options.width, height: options.height };
      this.visible = false;
      this.destroyed = false;
      this.alwaysOnTopCalls = [];
      this.ignoreMouseCalls = [];
      this.loadedUrls = [];
      windows.push(this);
    }
    setMenu(menu) {
      this.menu = menu;
    }
    setBounds(bounds) {
      this.bounds = bounds;
    }
    setAlwaysOnTop(flag, level) {
      this.alwaysOnTopCalls.push({ flag, level });
    }
    setVisibleOnAllWorkspaces(flag, opts) {
      this.allWorkspaces = { flag, opts };
    }
    setIgnoreMouseEvents(ignore, opts) {
      this.ignoreMouseCalls.push({ ignore, opts });
    }
    loadURL(url) {
      this.loadedUrls.push(url);
      this.webContents.emit('did-finish-load');
      return Promise.resolve();
    }
    isVisible() {
      return this.visible;
    }
    isDestroyed() {
      return this.destroyed;
    }
    showInactive() {
      this.visible = true;
    }
    hide() {
      this.visible = false;
    }
    destroy() {
      this.destroyed = true;
      this.visible = false;
      this.emit('closed');
    }
  }

  const globalShortcut = {
    register(accel, cb) {
      registeredShortcuts.set(accel, cb);
      return true;
    },
    unregister(accel) {
      registeredShortcuts.delete(accel);
    },
  };

  return {
    windows,
    registeredShortcuts,
    screen: screenEmitter,
    BrowserWindow: FakeBrowserWindow,
    globalShortcut,
  };
}

test('overlay payload validators enforce strict bounds and reject malformed inputs', () => {
  assert.throws(() => overlayStatePayload(null));
  assert.throws(() => overlayStatePayload({ inCall: 'yes', participants: [] }));
  assert.throws(() => overlayStatePayload({ inCall: true, participants: [null] }));
  assert.throws(() =>
    overlayStatePayload({
      inCall: true,
      participants: Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, name: 'P' })),
    }),
  );
  assert.throws(() => overlayToastPayload({ key: '', title: 'Oi' }));
  assert.throws(() => overlayToastPayload({ key: 'k1', title: '   ' }));
  assert.throws(() => overlayConfigPayload({ enabled: true, unknownField: 1 }));

  const validState = overlayStatePayload({
    inCall: true,
    sharingScreen: true,
    participants: [
      {
        id: 'p1',
        name: 'Alice',
        speaking: true,
        sharingScreen: true,
        muted: false,
        avatarUrl: 'https://cdn.example.test/a.png',
      },
      {
        id: 'p2',
        name: 'Bruno',
        speaking: false,
        muted: true,
        avatarUrl: 'javascript:alert(1)',
      },
    ],
    watchers: [{ id: 'w1', name: 'Carlos' }],
  });
  assert.equal(validState.participants[0].avatarUrl, 'https://cdn.example.test/a.png');
  assert.equal(validState.participants[1].avatarUrl, undefined);
  assert.equal(validState.watchers.length, 1);
  assert.equal(validState.participants[0].sharingScreen, true);
  assert.equal(validState.participants[1].sharingScreen, false);

  const html = buildOverlayHtml();
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /default-src 'none'/);
  assert.equal(html.includes('<script'), false);
});

test('createGameOverlay enforces transparent click-through screen-saver window, corner layout, DND, shortcut, and clean dispose', async () => {
  const env = createFakeElectronEnv();
  let mainFocused = false;
  let dnd = false;
  const scheduled = [];
  const configEvents = [];

  const overlay = createGameOverlay({
    BrowserWindow: env.BrowserWindow,
    screen: env.screen,
    globalShortcut: env.globalShortcut,
    isMainFocused: () => mainFocused,
    getDnd: () => dnd,
    initialConfig: {
      enabled: false,
      corner: 'top-left',
      opacity: 0.85,
      hideWhenIdle: true,
      shortcut: 'Control+Shift+O',
    },
    onConfigChanged: (cfg) => configEvents.push(cfg),
    setTimer: (fn, ms) => {
      const token = { fn, ms, cleared: false };
      scheduled.push(token);
      return token;
    },
    clearTimer: (token) => {
      if (token) token.cleared = true;
    },
  });

  try {
    // Shortcut registered even before overlay is enabled so user can toggle it in-game
    assert.equal(env.registeredShortcuts.has('Control+Shift+O'), true);
    assert.equal(env.windows.length, 0);

    // Enable overlay while idle (hideWhenIdle = true -> window not shown yet)
    await overlay.configure({ enabled: true, corner: 'bottom-right', opacity: 0.75 });
    assert.equal(env.windows.length, 0);

    // Push active voice call + live screen watchers -> creates secure overlay window
    overlay.updateState({
      inCall: true,
      sharingScreen: true,
      participants: [{ id: '1', name: 'Alice', speaking: true, muted: false }],
      watchers: [{ id: '2', name: 'Bruno' }],
    });
    assert.equal(env.windows.length, 1);
    const win = env.windows[0];
    assert.equal(win.options.transparent, true);
    assert.equal(win.options.frame, false);
    assert.equal(win.options.skipTaskbar, true);
    assert.equal(win.options.focusable, false);
    assert.equal(win.options.resizable, false);
    assert.notEqual(win.options.closable, false);
    assert.equal(win.options.hasShadow, false);
    assert.equal(win.options.alwaysOnTop, true);
    assert.equal(win.options.webPreferences.nodeIntegration, false);
    assert.equal(win.options.webPreferences.contextIsolation, true);
    assert.equal(win.options.webPreferences.sandbox, true);
    assert.equal(
      win.alwaysOnTopCalls.some((c) => c.flag === true && c.level === 'screen-saver'),
      true,
    );
    assert.deepEqual(win.ignoreMouseCalls.at(-1), { ignore: true, opts: { forward: true } });
    assert.equal(win.visible, true);
    assert.deepEqual(
      win.bounds,
      cornerBounds({ x: 0, y: 0, width: 1920, height: 1040 }, 'bottom-right'),
    );
    assert.deepEqual(win.webContents.windowOpenHandler(), { action: 'deny' });

    const lastRender = win.webContents.sent.at(-1);
    assert.equal(lastRender.channel, 'mn:overlay-render');
    assert.equal(lastRender.payload.corner, 'bottom-right');
    assert.equal(lastRender.payload.opacity, 0.75);
    assert.equal(lastRender.payload.participants[0].speaking, true);
    assert.equal(lastRender.payload.watchers[0].name, 'Bruno');

    // Notification mini-toast works when unfocused and not DND, expires after timer
    assert.equal(overlay.shouldDisplayToast(), true);
    const toastRes = overlay.pushToast({
      key: 't1',
      title: 'Bruno',
      body: 'Bora jogar?',
      imageUrl: 'https://cdn.example.test/thumb.png',
    });
    assert.equal(toastRes.shown, true);
    assert.equal(win.webContents.sent.at(-1).payload.toasts.length, 1);

    // DND suppresses overlay toasts
    dnd = true;
    assert.equal(overlay.shouldDisplayToast(), false);
    assert.equal(overlay.pushToast({ key: 't2', title: 'X', body: 'Y' }).reason, 'dnd');
    dnd = false;

    // Focused main window suppresses non-forced overlay toasts
    mainFocused = true;
    assert.equal(overlay.shouldDisplayToast(), false);
    assert.equal(overlay.pushToast({ key: 't3', title: 'X', body: 'Y' }).reason, 'focused');
    mainFocused = false;

    // Trigger expiry timers and leave call -> hideWhenIdle hides overlay
    for (const t of scheduled) if (!t.cleared) t.fn();
    overlay.updateState({ inCall: false, sharingScreen: false, participants: [], watchers: [] });
    assert.equal(win.visible, false);

    // Global shortcut toggles enabled off & destroys window
    await env.registeredShortcuts.get('Control+Shift+O')();
    assert.equal(overlay.getConfig().enabled, false);
    assert.equal(win.destroyed, true);
    assert.equal(configEvents.at(-1).enabled, false);
  } finally {
    overlay.dispose();
    assert.equal(env.registeredShortcuts.size, 0);
  }
});

test('renderer overlay controller diffs and throttles state updates to avoid redundant IPC', async () => {
  const sentStates = [];
  let stageState = {
    inCall: true,
    sharingScreen: false,
    participants: [{ id: '1', name: 'Alice', speaking: false, muted: false, deafened: false }],
    watchers: [],
  };
  let stageListener = null;
  let clock = 1000;
  let scheduledFn = null;

  const controller = createDesktopOverlay({
    native: {
      getOverlayConfig: async () => ({
        enabled: true,
        corner: 'top-left',
        opacity: 0.9,
        hideWhenIdle: true,
        shortcut: 'Control+Shift+O',
      }),
      configureOverlay: async (patch) => ({
        enabled: true,
        corner: 'top-left',
        opacity: 0.9,
        hideWhenIdle: true,
        shortcut: 'Control+Shift+O',
        ...patch,
      }),
      updateOverlayState: async (state) => {
        sentStates.push(state);
      },
      pushOverlayToast: async () => ({ shown: true }),
    },
    readStageState: () => stageState,
    subscribeStage: (fn) => {
      stageListener = fn;
      return () => {
        stageListener = null;
      };
    },
    throttleMs: 120,
    now: () => clock,
    schedule: (fn) => {
      scheduledFn = fn;
      return () => {
        scheduledFn = null;
      };
    },
  });

  try {
    controller.start();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(sentStates.length, 1);

    // Identical state triggers ZERO extra IPC calls
    clock += 500;
    stageListener();
    assert.equal(sentStates.length, 1);

    // First real change after idle window sends immediately (leading edge)
    stageState = {
      ...stageState,
      participants: [{ id: '1', name: 'Alice', speaking: true, muted: false, deafened: false }],
    };
    stageListener();
    assert.equal(sentStates.length, 2);

    // Rapid changes within 120ms throttle window coalesce into a single trailing IPC send
    clock += 20;
    stageState = {
      ...stageState,
      participants: [{ id: '1', name: 'Alice', speaking: false, muted: false, deafened: false }],
    };
    stageListener();
    clock += 20;
    stageState = {
      ...stageState,
      participants: [{ id: '1', name: 'Alice', speaking: true, muted: true, deafened: false }],
    };
    stageListener();
    assert.equal(sentStates.length, 2);
    assert.ok(scheduledFn);

    clock += 130;
    scheduledFn();
    assert.equal(sentStates.length, 3);
    assert.equal(sentStates[2].participants[0].muted, true);
  } finally {
    controller.dispose();
  }
});

test('DesktopPreferences persists presence status per account and overlay config atomically', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mn-pref-overlay-'));
  const fakeSafeStorage = { isEncryptionAvailable: () => false };
  try {
    const prefs = new DesktopPreferences(dir, fakeSafeStorage);
    await prefs.load();
    assert.equal(prefs.getPresenceStatus('acc-1'), 'online');
    await prefs.setPresenceStatus('acc-1', 'dnd');
    await prefs.setPresenceStatus('acc-2', 'away');
    await prefs.setOverlayConfig({
      enabled: true,
      corner: 'top-right',
      opacity: 0.72,
      hideWhenIdle: false,
      shortcut: 'Control+Shift+O',
    });

    const reloaded = new DesktopPreferences(dir, fakeSafeStorage);
    await reloaded.load();
    assert.equal(reloaded.getPresenceStatus('acc-1'), 'dnd');
    assert.equal(reloaded.getPresenceStatus('acc-2'), 'away');
    assert.deepEqual(reloaded.getOverlayConfig(), {
      enabled: true,
      corner: 'top-right',
      opacity: 0.72,
      hideWhenIdle: false,
      shortcut: 'Control+Shift+O',
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('custom overlay shortcut works in background while in call and detects conflicts', async () => {
  const {
    buildShortcutFromKeyEvent,
    formatOverlayShortcut,
  } = require('../src/lib/desktop/overlay.ts');
  assert.deepEqual(
    buildShortcutFromKeyEvent({
      code: 'KeyK',
      ctrlKey: true,
      altKey: true,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, shortcut: 'Control+Alt+K' },
  );
  assert.equal(formatOverlayShortcut('Control+Alt+K'), 'Ctrl + Alt + K');
  assert.equal(
    buildShortcutFromKeyEvent({
      code: 'F12',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }).ok,
    false,
  );

  const env = createFakeElectronEnv();
  const overlay = createGameOverlay({
    BrowserWindow: env.BrowserWindow,
    screen: env.screen,
    globalShortcut: env.globalShortcut,
    getBlockedShortcuts: () => ['Control+Alt+F9'],
    initialConfig: {
      enabled: false,
      corner: 'top-left',
      opacity: 0.9,
      hideWhenIdle: true,
      shortcut: 'F8',
    },
  });
  try {
    assert.equal(overlay.getConfig().shortcutRegistered, true);
    assert.equal(env.registeredShortcuts.has('F8'), true);

    // Call state synced while overlay is still disabled -> pressing global shortcut in background shows immediately!
    overlay.updateState({
      inCall: true,
      sharingScreen: false,
      participants: [{ id: 'p1', name: 'Alice', speaking: true, muted: false }],
      watchers: [],
    });
    assert.equal(env.windows.length, 0);
    await env.registeredShortcuts.get('F8')();
    assert.equal(overlay.getConfig().enabled, true);
    assert.equal(env.windows.length, 1);
    assert.equal(env.windows[0].visible, true);
    assert.equal(env.windows[0].webContents.sent.at(-1).payload.participants[0].name, 'Alice');

    // Conflict with clip shortcut is surfaced clearly
    const conflicted = await overlay.configure({ shortcut: 'Control+Alt+F9' });
    assert.equal(conflicted.shortcutRegistered, false);
    assert.match(conflicted.shortcutError, /Clipes/);

    // Valid custom shortcut registers cleanly
    const updated = await overlay.configure({ shortcut: 'Control+Alt+K' });
    assert.equal(updated.shortcutRegistered, true);
    assert.equal(updated.shortcutError, '');
    assert.equal(env.registeredShortcuts.has('Control+Alt+K'), true);
  } finally {
    overlay.dispose();
  }
});

test('overlay freezes GIF avatars into static 48x48 frames with PNG cache and safe CORS canvas fallback', () => {
  const html = buildOverlayHtml();
  assert.match(html, /\.ov-avatar canvas/);

  const preload = require('../electron/overlay-preload.cjs');
  assert.equal(typeof preload.createAvatar, 'function');
  assert.equal(typeof preload.isGifUrl, 'function');
  preload.clearStaticAvatarCache();

  assert.equal(preload.isGifUrl('https://cdn.example.test/dance.gif?v=1'), true);
  assert.equal(
    preload.isGifUrl(
      'https://r2.example.test/files/acc/123?response-content-type=image%2Fgif&X-Amz-Signature=abc',
    ),
    true,
  );
  assert.equal(preload.isGifUrl('https://cdn.example.test/photo.png'), false);

  let drawCalls = [];
  function createMockDocument({ taintUrls = new Set(), failDrawUrls = new Set() } = {}) {
    function makeEl(tag) {
      const listeners = new Map();
      const children = [];
      const classes = new Set();
      const el = {
        tagName: tag.toUpperCase(),
        dataset: {},
        parentNode: null,
        children,
        textContent: '',
        src: '',
        alt: '',
        decoding: '',
        referrerPolicy: '',
        complete: false,
        naturalWidth: 0,
        naturalHeight: 0,
        width: 0,
        height: 0,
        classList: {
          add: (c) => classes.add(c),
          contains: (c) => classes.has(c),
        },
        get className() {
          return [...classes].join(' ');
        },
        set className(v) {
          classes.clear();
          for (const part of String(v).split(/\s+/).filter(Boolean)) classes.add(part);
        },
        appendChild(child) {
          child.parentNode = el;
          children.push(child);
          return child;
        },
        replaceWith(replacement) {
          if (!el.parentNode) return;
          const idx = el.parentNode.children.indexOf(el);
          if (idx !== -1) {
            replacement.parentNode = el.parentNode;
            el.parentNode.children[idx] = replacement;
            el.parentNode = null;
          }
        },
        remove() {
          if (!el.parentNode) return;
          const idx = el.parentNode.children.indexOf(el);
          if (idx !== -1) el.parentNode.children.splice(idx, 1);
          el.parentNode = null;
        },
        addEventListener(type, fn, opts) {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type).add({ fn, once: Boolean(opts && opts.once) });
        },
        dispatchLoad(w = 120, h = 80) {
          el.complete = true;
          el.naturalWidth = w;
          el.naturalHeight = h;
          const set = listeners.get('load');
          if (!set) return;
          for (const entry of [...set]) {
            if (entry.once) set.delete(entry);
            entry.fn({ target: el });
          }
        },
      };
      if (tag === 'canvas') {
        let drawnSrc = '';
        el.getContext = (kind) =>
          kind === '2d'
            ? {
                drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
                  if (failDrawUrls.has(img.src)) throw new Error('draw failed');
                  drawnSrc = img.src;
                  drawCalls.push({ src: img.src, sx, sy, sw, sh, dx, dy, dw, dh });
                },
              }
            : null;
        el.toDataURL = () => {
          if (taintUrls.has(drawnSrc)) throw new Error('SecurityError: tainted canvas');
          return `data:image/png;base64,OV_${encodeURIComponent(drawnSrc)}`;
        };
      }
      return el;
    }
    return { createElement: makeEl };
  }

  const gifUrl = 'https://cdn.example.test/alice.gif';
  const taintedUrl = 'https://other.example.test/bob.gif';
  const brokenUrl = 'https://other.example.test/broken.gif';
  const pngUrl = 'https://cdn.example.test/carol.png';
  const doc = createMockDocument({
    taintUrls: new Set([taintedUrl]),
    failDrawUrls: new Set([brokenUrl]),
  });

  // 1. Standard GIF avatar -> freezes to 48x48 center-cropped PNG and caches
  const wrap1 = preload.createAvatar({ name: 'Alice', avatarUrl: gifUrl }, 'ov-avatar-sm', doc);
  assert.equal(wrap1.children.length, 1);
  const img1 = wrap1.children[0];
  assert.equal(img1.src, gifUrl);
  img1.dispatchLoad(120, 80);
  assert.match(img1.src, /^data:image\/png;base64,OV_/);
  assert.equal(drawCalls.length, 1);
  assert.deepEqual(drawCalls[0], {
    src: gifUrl,
    sx: 20,
    sy: 0,
    sw: 80,
    sh: 80,
    dx: 0,
    dy: 0,
    dw: 48,
    dh: 48,
  });

  // Re-rendering the same GIF avatar immediately uses cached PNG (zero new draws)
  const wrap1Again = preload.createAvatar(
    { name: 'Alice', avatarUrl: gifUrl },
    'ov-avatar-xs',
    doc,
  );
  assert.equal(wrap1Again.children[0].src, img1.src);
  assert.equal(drawCalls.length, 1);

  // 2. Cross-origin tainted GIF -> toDataURL throws -> replaces img with static 48x48 canvas
  const wrap2 = preload.createAvatar({ name: 'Bob', avatarUrl: taintedUrl }, 'ov-avatar-sm', doc);
  wrap2.children[0].dispatchLoad(64, 64);
  assert.equal(wrap2.children.length, 1);
  assert.equal(wrap2.children[0].tagName, 'CANVAS');
  assert.equal(wrap2.children[0].width, 48);
  assert.equal(wrap2.children[0].height, 48);

  // 3. drawImage error -> keeps original img intact so avatar still displays normally
  const wrap3 = preload.createAvatar({ name: 'Broken', avatarUrl: brokenUrl }, 'ov-avatar-sm', doc);
  wrap3.children[0].dispatchLoad(64, 64);
  assert.equal(wrap3.children.length, 1);
  assert.equal(wrap3.children[0].tagName, 'IMG');
  assert.equal(wrap3.children[0].src, brokenUrl);

  // 4. Non-GIF PNG avatar -> stays untouched
  const wrap4 = preload.createAvatar({ name: 'Carol', avatarUrl: pngUrl }, 'ov-avatar-sm', doc);
  wrap4.children[0].dispatchLoad(64, 64);
  assert.equal(wrap4.children[0].tagName, 'IMG');
  assert.equal(wrap4.children[0].src, pngUrl);
});
