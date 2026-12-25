'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const modulePromise = import('../src/lib/desktop/gif-freezer.ts');

function createFakeDom({ hidden = false, hasFocus = true, drawBehavior } = {}) {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const images = [];
  const observers = [];
  let drawCount = 0;
  let canvasCount = 0;

  function addListener(map, type, fn, opts) {
    if (!map.has(type)) map.set(type, new Set());
    const entry = { fn, once: Boolean(opts && opts.once) };
    map.get(type).add(entry);
  }

  function removeListener(map, type, fn) {
    const set = map.get(type);
    if (!set) return;
    for (const entry of set) {
      if (entry.fn === fn) set.delete(entry);
    }
  }

  function emit(map, type, event = {}) {
    const set = map.get(type);
    if (!set) return;
    for (const entry of [...set]) {
      if (entry.once) set.delete(entry);
      entry.fn(event);
    }
  }

  function createParent() {
    const children = [];
    return {
      children,
      insertBefore(node, ref) {
        if (node.parentNode && node.parentNode !== this) {
          node.parentNode.removeChild(node);
        }
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, node);
        else children.push(node);
        node.parentNode = this;
        return node;
      },
      removeChild(node) {
        const idx = children.indexOf(node);
        if (idx >= 0) children.splice(idx, 1);
        if (node.parentNode === this) node.parentNode = null;
        return node;
      },
    };
  }

  function createImg({
    src = '',
    complete = true,
    naturalWidth = 64,
    naturalHeight = 64,
    gif = false,
    withParent = true,
    className = 'profile-avatar-photo',
    display = '',
  } = {}) {
    const listeners = new Map();
    const dataset = {};
    if (gif) dataset.gif = 'true';
    let currentSrc = src;
    const style = { display, cssText: '' };

    const img = {
      tagName: 'IMG',
      nodeType: 1,
      complete,
      naturalWidth,
      naturalHeight,
      dataset,
      className,
      style,
      parentNode: null,
      get src() {
        return currentSrc;
      },
      set src(value) {
        currentSrc = String(value ?? '');
      },
      getAttribute(name) {
        if (name === 'src') return currentSrc || null;
        if (name === 'data-gif') return dataset.gif ?? null;
        if (name === 'data-mn-gif-original-src') return dataset.mnGifOriginalSrc ?? null;
        return null;
      },
      setAttribute(name, value) {
        if (name === 'src') currentSrc = String(value ?? '');
        if (name === 'data-gif') dataset.gif = String(value);
        if (name === 'data-mn-gif-original-src') dataset.mnGifOriginalSrc = String(value);
      },
      removeAttribute(name) {
        if (name === 'data-gif') delete dataset.gif;
        if (name === 'data-mn-gif-original-src') delete dataset.mnGifOriginalSrc;
      },
      addEventListener(type, fn, opts) {
        addListener(listeners, type, fn, opts);
      },
      removeEventListener(type, fn) {
        removeListener(listeners, type, fn);
      },
      dispatchLoad() {
        img.complete = true;
        if (!img.naturalWidth) img.naturalWidth = 64;
        if (!img.naturalHeight) img.naturalHeight = 64;
        emit(listeners, 'load', { target: img });
      },
      listenerCount(type) {
        return listeners.get(type)?.size ?? 0;
      },
    };
    if (withParent) {
      const parent = createParent();
      parent.insertBefore(img, null);
    }
    images.push(img);
    return img;
  }

  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.connected = false;
      this.target = null;
      this.options = null;
      observers.push(this);
    }
    observe(target, options) {
      this.connected = true;
      this.target = target;
      this.options = options;
    }
    disconnect() {
      this.connected = false;
    }
    trigger(records) {
      if (this.connected) this.callback(records);
    }
  }

  const state = { hidden, hasFocus };
  const body = { tagName: 'BODY', nodeType: 1 };

  const doc = {
    body,
    documentElement: body,
    get hidden() {
      return state.hidden;
    },
    get visibilityState() {
      return state.hidden ? 'hidden' : 'visible';
    },
    hasFocus: () => state.hasFocus,
    querySelectorAll(selector) {
      if (selector === 'img') return [...images];
      return [];
    },
    createElement(tag) {
      if (tag !== 'canvas') throw new Error(`Unexpected tag: ${tag}`);
      canvasCount++;
      let drawnSrc = '';
      const attrs = new Map();
      const canvas = {
        tagName: 'CANVAS',
        nodeType: 1,
        width: 0,
        height: 0,
        className: '',
        dataset: {},
        style: { cssText: '' },
        parentNode: null,
        setAttribute(name, value) {
          attrs.set(name, String(value));
        },
        getAttribute(name) {
          return attrs.get(name) ?? null;
        },
        remove() {
          if (this.parentNode) this.parentNode.removeChild(this);
        },
        getContext(kind) {
          if (kind !== '2d') return null;
          return {
            drawImage(img) {
              drawCount++;
              drawnSrc = img.src;
              if (drawBehavior?.onDraw) drawBehavior.onDraw(img, canvas);
            },
          };
        },
        toDataURL(mime) {
          if (drawBehavior?.onToDataUrl) return drawBehavior.onToDataUrl(drawnSrc, mime, canvas);
          return `data:image/png;base64,STATIC_${encodeURIComponent(drawnSrc)}_${canvas.width}x${canvas.height}`;
        },
      };
      return canvas;
    },
    addEventListener(type, fn, opts) {
      addListener(documentListeners, type, fn, opts);
    },
    removeEventListener(type, fn) {
      removeListener(documentListeners, type, fn);
    },
  };

  const win = {
    document: doc,
    MutationObserver: FakeMutationObserver,
    addEventListener(type, fn, opts) {
      addListener(windowListeners, type, fn, opts);
    },
    removeEventListener(type, fn) {
      removeListener(windowListeners, type, fn);
    },
  };

  return {
    win,
    doc,
    state,
    images,
    observers,
    createImg,
    getDrawCount: () => drawCount,
    getCanvasCount: () => canvasCount,
    windowListenerCount: (type) => windowListeners.get(type)?.size ?? 0,
    documentListenerCount: (type) => documentListeners.get(type)?.size ?? 0,
    blur() {
      state.hasFocus = false;
      emit(windowListeners, 'blur');
    },
    focus() {
      state.hasFocus = true;
      emit(windowListeners, 'focus');
    },
    setHidden(nextHidden) {
      state.hidden = nextHidden;
      emit(documentListeners, 'visibilitychange');
    },
    pagehide() {
      emit(windowListeners, 'pagehide');
    },
    triggerMutations(records) {
      for (const obs of observers) obs.trigger(records);
    },
  };
}

test('isAnimatedGifUrl identifies direct .gif, R2 response-content-type, data:image/gif, and registered blob URLs while ignoring static images', async () => {
  const { isAnimatedGifUrl, registerAnimatedImageUrl, unregisterAnimatedImageUrl } =
    await modulePromise;

  assert.equal(isAnimatedGifUrl('https://media.giphy.com/media/abc/giphy.gif'), true);
  assert.equal(isAnimatedGifUrl('https://cdn.example.test/avatar.GIF?v=2#frame'), true);
  assert.equal(
    isAnimatedGifUrl(
      'https://bucket.r2.cloudflarestorage.com/files/acc/123?X-Amz-Algorithm=AWS4&response-content-type=image%2Fgif&response-content-disposition=inline%3B%20filename*%3DUTF-8%27%27dance.gif',
    ),
    true,
  );
  assert.equal(isAnimatedGifUrl('data:image/gif;base64,R0lGODlhAQABAIAAAP///wAA'), true);

  // Static images and tricky filenames must NOT match
  assert.equal(isAnimatedGifUrl('https://cdn.example.test/avatar.png'), false);
  assert.equal(isAnimatedGifUrl('https://cdn.example.test/gif-icon.png'), false);
  assert.equal(
    isAnimatedGifUrl(
      'https://bucket.r2.cloudflarestorage.com/files/acc/123?response-content-type=image%2Fpng',
    ),
    false,
  );
  assert.equal(isAnimatedGifUrl('data:image/png;base64,AAAA'), false);
  assert.equal(isAnimatedGifUrl(''), false);
  assert.equal(isAnimatedGifUrl(null), false);

  // Registered blob: URLs
  const blobUrl = 'blob:https://app.test/9b8f3c6a-1111-2222-3333-444455556666';
  assert.equal(isAnimatedGifUrl(blobUrl), false);
  registerAnimatedImageUrl(blobUrl);
  assert.equal(isAnimatedGifUrl(blobUrl), true);
  unregisterAnimatedImageUrl(blobUrl);
  assert.equal(isAnimatedGifUrl(blobUrl), false);
});

test('freezes GIFs on blur/hidden, caches static frame per URL, restores exact src on focus, and ignores non-GIF images', async () => {
  const { createGifFreezer, registerAnimatedImageUrl, unregisterAnimatedImageUrl } =
    await modulePromise;
  const dom = createFakeDom({ hidden: false, hasFocus: true });

  const gifDirect = dom.createImg({ src: 'https://cdn.test/party.gif?v=1' });
  const gifDuplicate = dom.createImg({ src: 'https://cdn.test/party.gif?v=1' });
  const gifTagged = dom.createImg({ src: 'blob:https://app.test/tagged-1', gif: true });
  const registeredBlob = 'blob:https://app.test/registered-2';
  registerAnimatedImageUrl(registeredBlob);
  const gifRegistered = dom.createImg({ src: registeredBlob });
  const pngImg = dom.createImg({ src: 'https://cdn.test/photo.png' });

  const freezer = createGifFreezer({ target: dom.win });
  try {
    // Initially focused: nothing frozen, observer not active
    assert.equal(freezer.isFrozen(), false);
    assert.equal(freezer.frozenCount(), 0);
    assert.equal(
      dom.observers.some((o) => o.connected),
      false,
    );

    // Blur window -> all 4 GIFs freeze; duplicate URL only drawn once; PNG untouched
    dom.blur();
    assert.equal(freezer.isFrozen(), true);
    assert.equal(freezer.frozenCount(), 4);
    assert.equal(dom.getDrawCount(), 3);
    assert.equal(freezer.cacheSize(), 3);

    assert.match(gifDirect.src, /^data:image\/png;base64,/);
    assert.equal(gifDuplicate.src, gifDirect.src);
    assert.equal(gifDirect.dataset.mnGifOriginalSrc, 'https://cdn.test/party.gif?v=1');
    assert.match(gifTagged.src, /^data:image\/png;base64,/);
    assert.equal(gifTagged.dataset.mnGifOriginalSrc, 'blob:https://app.test/tagged-1');
    assert.match(gifRegistered.src, /^data:image\/png;base64,/);
    assert.equal(pngImg.src, 'https://cdn.test/photo.png');
    assert.equal(pngImg.dataset.mnGifOriginalSrc, undefined);

    // Observer is active while in background
    assert.equal(
      dom.observers.some((o) => o.connected),
      true,
    );

    // Focus window -> immediate restore of exact original URLs + observer disconnected
    dom.focus();
    assert.equal(freezer.isFrozen(), false);
    assert.equal(freezer.frozenCount(), 0);
    assert.equal(
      dom.observers.some((o) => o.connected),
      false,
    );
    assert.equal(gifDirect.src, 'https://cdn.test/party.gif?v=1');
    assert.equal(gifDuplicate.src, 'https://cdn.test/party.gif?v=1');
    assert.equal(gifTagged.src, 'blob:https://app.test/tagged-1');
    assert.equal(gifRegistered.src, registeredBlob);
    assert.equal(gifDirect.dataset.mnGifOriginalSrc, undefined);

    // Hide via visibilitychange -> reuses cached static frames with ZERO new canvas draws!
    dom.setHidden(true);
    assert.equal(freezer.isFrozen(), true);
    assert.equal(freezer.frozenCount(), 4);
    assert.equal(dom.getDrawCount(), 3);

    // Visible again -> restores
    dom.setHidden(false);
    assert.equal(freezer.isFrozen(), false);
    assert.equal(gifDirect.src, 'https://cdn.test/party.gif?v=1');
  } finally {
    freezer.dispose();
    unregisterAnimatedImageUrl(registeredBlob);
  }
});

test('freezes CORS-tainted GIFs via sibling canvas fallback while handling drawImage errors and unloaded images gracefully', async () => {
  const { createGifFreezer } = await modulePromise;
  const dom = createFakeDom({
    drawBehavior: {
      onDraw(img) {
        if (img.src.includes('draw-fail')) throw new Error('decode failed');
      },
      onToDataUrl(src) {
        if (src.includes('tainted')) throw new DOMException('Tainted canvas', 'SecurityError');
        return `data:image/png;base64,OK_${encodeURIComponent(src)}`;
      },
    },
  });

  const taintedGif = dom.createImg({
    src: 'https://account.r2.cloudflarestorage.com/bucket/tainted.gif',
    display: 'block',
  });
  const taintedDetached = dom.createImg({
    src: 'https://account.r2.cloudflarestorage.com/bucket/tainted-detached.gif',
    withParent: false,
  });
  const drawFailGif = dom.createImg({ src: 'https://cdn.test/draw-fail.gif' });
  const pendingGif = dom.createImg({
    src: 'https://cdn.test/pending.gif',
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
  });
  const okGif = dom.createImg({ src: 'https://cdn.test/ok.gif' });

  const freezer = createGifFreezer({ target: dom.win });
  try {
    dom.blur();

    // CORS-tainted GIF with parentNode freezes using a sibling <canvas> and swaps img.src to static 1x1 PNG
    assert.equal(taintedGif.style.display, 'none');
    assert.match(taintedGif.src, /^data:image\/png;base64,/);
    assert.equal(
      taintedGif.dataset.mnGifOriginalSrc,
      'https://account.r2.cloudflarestorage.com/bucket/tainted.gif',
    );
    assert.equal(taintedGif.parentNode.children.length, 2);
    const frozenCanvas = taintedGif.parentNode.children[0];
    assert.equal(frozenCanvas.tagName, 'CANVAS');
    assert.equal(frozenCanvas.dataset.mnGifCanvas, 'true');
    assert.equal(frozenCanvas.className, 'profile-avatar-photo');

    // Detached tainted image (no parentNode) and draw-fail image keep original src untouched without throwing
    assert.equal(
      taintedDetached.src,
      'https://account.r2.cloudflarestorage.com/bucket/tainted-detached.gif',
    );
    assert.equal(taintedDetached.dataset.mnGifOriginalSrc, undefined);
    assert.equal(drawFailGif.src, 'https://cdn.test/draw-fail.gif');
    assert.equal(drawFailGif.dataset.mnGifOriginalSrc, undefined);

    // Pending image waits for load; ok + tainted images are frozen immediately
    assert.equal(pendingGif.src, 'https://cdn.test/pending.gif');
    assert.equal(pendingGif.listenerCount('load'), 1);
    assert.match(okGif.src, /^data:image\/png;base64,OK_/);
    assert.equal(freezer.frozenCount(), 2);

    // Once pending image finishes loading while still in background, it freezes automatically
    pendingGif.dispatchLoad();
    assert.match(pendingGif.src, /^data:image\/png;base64,OK_/);
    assert.equal(freezer.frozenCount(), 3);

    // Focus restores all frozen images cleanly and removes the sibling <canvas>
    dom.focus();
    assert.equal(taintedGif.src, 'https://account.r2.cloudflarestorage.com/bucket/tainted.gif');
    assert.equal(taintedGif.style.display, 'block');
    assert.equal(taintedGif.dataset.mnGifOriginalSrc, undefined);
    assert.equal(taintedGif.parentNode.children.length, 1);
    assert.equal(taintedGif.parentNode.children[0], taintedGif);
    assert.equal(pendingGif.src, 'https://cdn.test/pending.gif');
    assert.equal(okGif.src, 'https://cdn.test/ok.gif');

    // If a CORS-tainted frozen <img> is unmounted by React while in background, its sibling <canvas> is cleaned up
    dom.blur();
    assert.equal(taintedGif.parentNode.children.length, 2);
    const parent = taintedGif.parentNode;
    parent.removeChild(taintedGif);
    dom.triggerMutations([{ type: 'childList', removedNodes: [taintedGif] }]);
    assert.equal(parent.children.length, 0);
  } finally {
    freezer.dispose();
  }
});

test('observes newly inserted GIFs and src updates while in background, and does not overwrite externally replaced src on focus', async () => {
  const { createGifFreezer } = await modulePromise;
  const dom = createFakeDom();
  const initialGif = dom.createImg({ src: 'https://cdn.test/old.gif' });

  const freezer = createGifFreezer({ target: dom.win });
  try {
    dom.blur();
    assert.match(initialGif.src, /^data:image\/png;base64,/);

    // Newly inserted container holding a nested GIF img
    const newGif = dom.createImg({ src: 'https://cdn.test/new.gif' });
    const wrapper = {
      tagName: 'DIV',
      nodeType: 1,
      querySelectorAll(selector) {
        return selector === 'img' ? [newGif] : [];
      },
    };
    dom.triggerMutations([{ type: 'childList', addedNodes: [wrapper] }]);
    assert.match(newGif.src, /^data:image\/png;base64,/);
    assert.equal(freezer.frozenCount(), 2);

    // React updates initialGif.src to a static PNG while still in background
    initialGif.src = 'https://cdn.test/static-avatar.png';
    dom.triggerMutations([{ type: 'attributes', target: initialGif, attributeName: 'src' }]);
    assert.equal(initialGif.src, 'https://cdn.test/static-avatar.png');
    assert.equal(initialGif.dataset.mnGifOriginalSrc, undefined);

    // On focus: newGif restores its GIF src, while initialGif keeps its new PNG src!
    dom.focus();
    assert.equal(newGif.src, 'https://cdn.test/new.gif');
    assert.equal(initialGif.src, 'https://cdn.test/static-avatar.png');
  } finally {
    freezer.dispose();
  }
});

test('bounds static frame cache to maxCacheEntries and cleans up everything on dispose()', async () => {
  const { createGifFreezer, initializeGifFreezer } = await modulePromise;
  const dom = createFakeDom();

  const img1 = dom.createImg({ src: 'https://cdn.test/1.gif' });
  const img2 = dom.createImg({ src: 'https://cdn.test/2.gif' });
  const img3 = dom.createImg({ src: 'https://cdn.test/3.gif' });
  const pending = dom.createImg({
    src: 'https://cdn.test/wait.gif',
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
  });

  const freezer = createGifFreezer({ target: dom.win, maxCacheEntries: 2 });
  dom.blur();
  assert.equal(freezer.cacheSize(), 2);
  assert.equal(pending.listenerCount('load'), 1);

  // dispose() restores frozen images, removes listeners, disconnects observer, clears cache
  freezer.dispose();
  assert.equal(img1.src, 'https://cdn.test/1.gif');
  assert.equal(img2.src, 'https://cdn.test/2.gif');
  assert.equal(img3.src, 'https://cdn.test/3.gif');
  assert.equal(freezer.cacheSize(), 0);
  assert.equal(freezer.frozenCount(), 0);
  assert.equal(pending.listenerCount('load'), 0);
  assert.equal(
    dom.observers.some((o) => o.connected),
    false,
  );
  assert.equal(dom.windowListenerCount('blur'), 0);
  assert.equal(dom.windowListenerCount('focus'), 0);
  assert.equal(dom.documentListenerCount('visibilitychange'), 0);

  // Subsequent events after dispose do nothing
  dom.blur();
  assert.equal(img1.src, 'https://cdn.test/1.gif');

  // initializeGifFreezer is idempotent and cleans up on pagehide
  const dom2 = createFakeDom();
  const a = initializeGifFreezer(dom2.win);
  const b = initializeGifFreezer(dom2.win);
  assert.equal(a, b);
  assert.equal(dom2.win.TronoGifFreezer, a);
  dom2.pagehide();
  assert.equal(dom2.win.TronoGifFreezer, undefined);
});
