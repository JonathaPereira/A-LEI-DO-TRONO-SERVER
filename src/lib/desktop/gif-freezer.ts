const DEFAULT_MAX_CACHE_ENTRIES = 128;
const MAX_REGISTERED_URLS = 512;
const MAX_CANVAS_DIMENSION = 1024;
const TRANSPARENT_PNG_PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const DIRECT_GIF_PATTERN = /\.gif(?:[?#]|$)/i;
const DATA_GIF_PATTERN = /^data:image\/gif(?:[;,]|$)/i;
const CONTENT_TYPE_GIF_PATTERN = /^image\/gif(?:;|$)/i;
const DISPOSITION_GIF_PATTERN = /\.gif(?:["';\s]|$)/i;

const animatedImageUrls = new Set<string>();

/** Register a dynamic animated image URL (such as a GIF blob: object URL) for background freezing. */
export function registerAnimatedImageUrl(url: string | null | undefined): void {
  if (typeof url !== 'string') return;
  const trimmed = url.trim();
  if (!trimmed) return;
  if (animatedImageUrls.has(trimmed)) {
    animatedImageUrls.delete(trimmed);
  } else if (animatedImageUrls.size >= MAX_REGISTERED_URLS) {
    const oldest = animatedImageUrls.values().next().value;
    if (oldest !== undefined) animatedImageUrls.delete(oldest);
  }
  animatedImageUrls.add(trimmed);
}

/** Remove a previously registered dynamic animated image URL (e.g. when revoking an object URL). */
export function unregisterAnimatedImageUrl(url: string | null | undefined): void {
  if (typeof url !== 'string') return;
  animatedImageUrls.delete(url.trim());
}

/** Detect animated GIF URLs from direct extensions, R2 signed query params, data URLs, or registry. */
export function isAnimatedGifUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const value = url.trim();
  if (!value || value.startsWith('data:image/png')) return false;
  if (DATA_GIF_PATTERN.test(value)) return true;
  if (animatedImageUrls.has(value)) return true;
  if (DIRECT_GIF_PATTERN.test(value)) return true;
  try {
    const parsed = new URL(value);
    if (/\.gif$/i.test(parsed.pathname)) return true;
    const contentType = parsed.searchParams.get('response-content-type');
    if (contentType && CONTENT_TYPE_GIF_PATTERN.test(contentType.trim())) return true;
    const disposition = parsed.searchParams.get('response-content-disposition');
    if (disposition && DISPOSITION_GIF_PATTERN.test(disposition)) return true;
  } catch {
    /* Relative or malformed URLs already checked above. */
  }
  return false;
}

interface StyleLike {
  display?: string;
  cssText?: string;
  width?: string;
  height?: string;
  maxWidth?: string;
  maxHeight?: string;
  objectFit?: string;
  objectPosition?: string;
  borderRadius?: string;
  position?: string;
  top?: string;
  left?: string;
  right?: string;
  bottom?: string;
  opacity?: string;
  filter?: string;
  transform?: string;
  pointerEvents?: string;
}

interface ParentNodeLike {
  insertBefore?(newNode: unknown, referenceNode: unknown): unknown;
  removeChild?(child: unknown): unknown;
}

export interface GifImageLike {
  readonly tagName?: string;
  readonly nodeType?: number;
  src: string;
  readonly complete: boolean;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
  readonly className?: string;
  readonly style?: StyleLike;
  readonly parentNode?: ParentNodeLike | null;
  readonly dataset?: Record<string, string | undefined>;
  getAttribute?(name: string): string | null;
  setAttribute?(name: string, value: string): void;
  removeAttribute?(name: string): void;
  addEventListener?(type: string, listener: () => void, options?: { once?: boolean }): void;
  removeEventListener?(type: string, listener: () => void): void;
}

interface CanvasContextLike {
  drawImage(image: GifImageLike, dx: number, dy: number, dw: number, dh: number): void;
}

interface CanvasLike {
  width: number;
  height: number;
  className?: string;
  readonly dataset?: Record<string, string | undefined>;
  readonly style?: StyleLike;
  readonly parentNode?: ParentNodeLike | null;
  setAttribute?(name: string, value: string): void;
  remove?(): void;
  getContext(contextId: '2d'): CanvasContextLike | null;
  toDataURL(type?: string): string;
}

interface MutationRecordLike {
  readonly type: string;
  readonly target?: unknown;
  readonly addedNodes?: Iterable<unknown> | ArrayLike<unknown>;
  readonly removedNodes?: Iterable<unknown> | ArrayLike<unknown>;
}

interface MutationObserverLike {
  observe(target: unknown, options: MutationObserverInit): void;
  disconnect(): void;
}

type MutationObserverConstructorLike = new (
  callback: (records: MutationRecordLike[]) => void,
) => MutationObserverLike;

interface QueryContainerLike {
  querySelectorAll?(selector: string): Iterable<GifImageLike> | ArrayLike<GifImageLike>;
}

export interface GifFreezerDocumentLike extends QueryContainerLike {
  readonly hidden?: boolean;
  readonly visibilityState?: string;
  readonly body?: unknown;
  readonly documentElement?: unknown;
  hasFocus?(): boolean;
  createElement(tagName: 'canvas'): CanvasLike;
  addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface GifFreezerWindowLike {
  readonly document: GifFreezerDocumentLike;
  readonly MutationObserver?: MutationObserverConstructorLike;
  getComputedStyle?(element: unknown): StyleLike | null;
  addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface GifFreezerOptions {
  target: GifFreezerWindowLike;
  maxCacheEntries?: number;
  maxCanvasDimension?: number;
}

interface FrozenEntry {
  readonly originalSrc: string;
  readonly frozenSrc: string;
  readonly canvas?: CanvasLike;
  readonly previousDisplay?: string;
}

function isImageElement(node: unknown): node is GifImageLike {
  return (
    node !== null &&
    typeof node === 'object' &&
    typeof (node as GifImageLike).tagName === 'string' &&
    (node as GifImageLike).tagName!.toUpperCase() === 'IMG'
  );
}

function readImageSrc(img: GifImageLike): string {
  const attr = typeof img.getAttribute === 'function' ? img.getAttribute('src') : null;
  const raw = attr && attr.trim() ? attr : img.src;
  return typeof raw === 'string' ? raw.trim() : '';
}

function isTaggedGif(img: GifImageLike): boolean {
  if (img.dataset?.gif === 'true') return true;
  if (typeof img.getAttribute === 'function' && img.getAttribute('data-gif') === 'true') {
    return true;
  }
  return false;
}

function setOriginalSrcMarker(img: GifImageLike, originalSrc: string): void {
  if (img.dataset) {
    img.dataset.mnGifOriginalSrc = originalSrc;
  } else if (typeof img.setAttribute === 'function') {
    img.setAttribute('data-mn-gif-original-src', originalSrc);
  }
}

function clearOriginalSrcMarker(img: GifImageLike): void {
  if (img.dataset) {
    delete img.dataset.mnGifOriginalSrc;
  }
  if (typeof img.removeAttribute === 'function') {
    img.removeAttribute('data-mn-gif-original-src');
  }
}

function toArray<T>(list: Iterable<T> | ArrayLike<T> | null | undefined): T[] {
  if (!list) return [];
  return Array.from(list);
}

function scaledDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  const longest = Math.max(naturalWidth, naturalHeight);
  if (longest <= maxDimension) {
    return { width: naturalWidth, height: naturalHeight };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
  };
}

/**
 * Freezes animated GIF <img> elements to cached static PNG frames while the window is
 * unfocused or hidden, eliminating background CPU decode overhead without losing
 * animations when the user returns to the app.
 */
export function createGifFreezer(options: GifFreezerOptions) {
  const target = options.target;
  const doc = target.document;
  const maxCacheEntries = Math.max(1, options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES);
  const maxCanvasDimension = Math.max(16, options.maxCanvasDimension ?? MAX_CANVAS_DIMENSION);

  const frameCache = new Map<string, string>();
  const frozen = new Map<GifImageLike, FrozenEntry>();
  const pendingLoads = new Map<GifImageLike, () => void>();
  let failedInCycle = new WeakSet<GifImageLike>();
  let observer: MutationObserverLike | null = null;
  let inBackground = false;
  let disposed = false;
  let windowFocused = typeof doc.hasFocus === 'function' ? doc.hasFocus() : true;

  function isDocHidden(): boolean {
    return doc.hidden === true || doc.visibilityState === 'hidden';
  }

  function isWindowBackground(): boolean {
    return isDocHidden() || !windowFocused;
  }

  function readCachedFrame(originalSrc: string): string | null {
    const cached = frameCache.get(originalSrc);
    if (!cached) return null;
    frameCache.delete(originalSrc);
    frameCache.set(originalSrc, cached);
    return cached;
  }

  function storeCachedFrame(originalSrc: string, dataUrl: string): void {
    if (frameCache.has(originalSrc)) {
      frameCache.delete(originalSrc);
    } else if (frameCache.size >= maxCacheEntries) {
      const oldest = frameCache.keys().next().value;
      if (oldest !== undefined) frameCache.delete(oldest);
    }
    frameCache.set(originalSrc, dataUrl);
  }

  function cancelPendingLoad(img: GifImageLike): void {
    const listener = pendingLoads.get(img);
    if (!listener) return;
    pendingLoads.delete(img);
    img.removeEventListener?.('load', listener);
  }

  function clearAllPendingLoads(): void {
    for (const [img, listener] of pendingLoads) {
      img.removeEventListener?.('load', listener);
    }
    pendingLoads.clear();
  }

  function disconnectObserver(): void {
    if (!observer) return;
    observer.disconnect();
    observer = null;
  }

  function removeFrozenCanvas(canvas: CanvasLike | undefined): void {
    if (!canvas) return;
    if (typeof canvas.remove === 'function') {
      canvas.remove();
    } else if (canvas.parentNode && typeof canvas.parentNode.removeChild === 'function') {
      canvas.parentNode.removeChild(canvas);
    }
  }

  function styleFrozenCanvas(img: GifImageLike, canvas: CanvasLike): void {
    if (typeof img.className === 'string' && img.className) {
      canvas.className = img.className;
    }
    if (canvas.dataset) {
      canvas.dataset.mnGifCanvas = 'true';
    }
    canvas.setAttribute?.('data-mn-gif-canvas', 'true');
    canvas.setAttribute?.('aria-hidden', 'true');
    if (canvas.style) {
      if (img.style?.cssText) canvas.style.cssText = img.style.cssText;
      const computed =
        typeof target.getComputedStyle === 'function' ? target.getComputedStyle(img) : null;
      if (computed) {
        canvas.style.display = computed.display === 'none' ? 'block' : computed.display || 'block';
        if (computed.width) canvas.style.width = computed.width;
        if (computed.height) canvas.style.height = computed.height;
        if (computed.maxWidth) canvas.style.maxWidth = computed.maxWidth;
        if (computed.maxHeight) canvas.style.maxHeight = computed.maxHeight;
        if (computed.objectFit) canvas.style.objectFit = computed.objectFit;
        if (computed.objectPosition) canvas.style.objectPosition = computed.objectPosition;
        if (computed.borderRadius) canvas.style.borderRadius = computed.borderRadius;
        if (computed.position) canvas.style.position = computed.position;
        if (computed.top) canvas.style.top = computed.top;
        if (computed.left) canvas.style.left = computed.left;
        if (computed.right) canvas.style.right = computed.right;
        if (computed.bottom) canvas.style.bottom = computed.bottom;
        if (computed.opacity) canvas.style.opacity = computed.opacity;
        if (computed.filter) canvas.style.filter = computed.filter;
        if (computed.transform) canvas.style.transform = computed.transform;
        if (computed.pointerEvents) canvas.style.pointerEvents = computed.pointerEvents;
      }
    }
  }

  function captureStaticFrame(
    img: GifImageLike,
    originalSrc: string,
  ): { kind: 'dataUrl'; dataUrl: string } | { kind: 'canvas'; canvas: CanvasLike } | null {
    const cached = readCachedFrame(originalSrc);
    if (cached) return { kind: 'dataUrl', dataUrl: cached };
    if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;
    let canvas: CanvasLike;
    try {
      canvas = doc.createElement('canvas');
      const { width, height } = scaledDimensions(
        img.naturalWidth,
        img.naturalHeight,
        maxCanvasDimension,
      );
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, width, height);
    } catch {
      /* Decode or drawImage failure: keep the image untouched. */
      failedInCycle.add(img);
      return null;
    }
    try {
      const dataUrl = canvas.toDataURL('image/png');
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        storeCachedFrame(originalSrc, dataUrl);
        return { kind: 'dataUrl', dataUrl };
      }
    } catch {
      /* CORS-tainted canvas (e.g. signed R2 URLs): reuse the already-drawn canvas directly. */
    }
    return { kind: 'canvas', canvas };
  }

  function releaseFrozenEntry(img: GifImageLike, entry: FrozenEntry): void {
    if (entry.canvas) {
      removeFrozenCanvas(entry.canvas);
      if (img.style) {
        img.style.display = entry.previousDisplay ?? '';
      }
    }
    clearOriginalSrcMarker(img);
  }

  function freezeImage(img: GifImageLike): void {
    if (disposed || !inBackground) return;
    const currentSrc = readImageSrc(img);
    const existing = frozen.get(img);
    if (existing) {
      if (currentSrc === existing.frozenSrc) return;
      /* The image src was replaced externally (e.g. by React) while in background. */
      frozen.delete(img);
      releaseFrozenEntry(img, existing);
    }
    if (!currentSrc || failedInCycle.has(img)) return;
    if (!isTaggedGif(img) && !isAnimatedGifUrl(currentSrc)) return;

    const cached = readCachedFrame(currentSrc);
    if (cached) {
      cancelPendingLoad(img);
      frozen.set(img, { originalSrc: currentSrc, frozenSrc: cached });
      setOriginalSrcMarker(img, currentSrc);
      img.src = cached;
      return;
    }

    if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      if (!pendingLoads.has(img) && typeof img.addEventListener === 'function') {
        const onLoad = () => {
          pendingLoads.delete(img);
          if (!disposed && inBackground) freezeImage(img);
        };
        pendingLoads.set(img, onLoad);
        img.addEventListener('load', onLoad, { once: true });
      }
      return;
    }

    const captured = captureStaticFrame(img, currentSrc);
    if (!captured) return;
    if (captured.kind === 'dataUrl') {
      cancelPendingLoad(img);
      frozen.set(img, { originalSrc: currentSrc, frozenSrc: captured.dataUrl });
      setOriginalSrcMarker(img, currentSrc);
      img.src = captured.dataUrl;
      return;
    }

    const parent = img.parentNode;
    if (!parent || typeof parent.insertBefore !== 'function') {
      failedInCycle.add(img);
      return;
    }
    cancelPendingLoad(img);
    styleFrozenCanvas(img, captured.canvas);
    const previousDisplay = img.style?.display ?? '';
    parent.insertBefore(captured.canvas, img);
    if (img.style) {
      img.style.display = 'none';
    }
    frozen.set(img, {
      originalSrc: currentSrc,
      frozenSrc: TRANSPARENT_PNG_PIXEL,
      canvas: captured.canvas,
      previousDisplay,
    });
    setOriginalSrcMarker(img, currentSrc);
    img.src = TRANSPARENT_PNG_PIXEL;
  }

  function restoreImage(img: GifImageLike, entry: FrozenEntry): void {
    const currentSrc = readImageSrc(img);
    if (currentSrc === entry.frozenSrc) {
      img.src = entry.originalSrc;
    }
    releaseFrozenEntry(img, entry);
  }

  function cleanupRemovedImage(img: GifImageLike): void {
    cancelPendingLoad(img);
    const entry = frozen.get(img);
    if (!entry) return;
    frozen.delete(img);
    releaseFrozenEntry(img, entry);
  }

  function cleanupRemovedTree(root: QueryContainerLike | null | undefined): void {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    for (const img of toArray(root.querySelectorAll('img'))) {
      cleanupRemovedImage(img);
    }
  }

  function restoreAll(): void {
    for (const [img, entry] of frozen) {
      restoreImage(img, entry);
    }
    frozen.clear();
  }

  function scanTree(root: QueryContainerLike | null | undefined): void {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    for (const img of toArray(root.querySelectorAll('img'))) {
      freezeImage(img);
    }
  }

  function startObserver(): void {
    if (observer || disposed) return;
    const ObserverCtor = target.MutationObserver;
    const root = doc.body ?? doc.documentElement;
    if (!ObserverCtor || !root) return;
    observer = new ObserverCtor((records) => {
      if (disposed || !inBackground) return;
      for (const record of records) {
        if (record.type === 'attributes') {
          if (isImageElement(record.target)) freezeImage(record.target);
          continue;
        }
        if (record.type === 'childList') {
          for (const node of toArray(record.removedNodes)) {
            if (isImageElement(node)) {
              cleanupRemovedImage(node);
            } else if (node && typeof node === 'object') {
              cleanupRemovedTree(node as QueryContainerLike);
            }
          }
          for (const node of toArray(record.addedNodes)) {
            if (isImageElement(node)) {
              freezeImage(node);
            } else if (node && typeof node === 'object') {
              scanTree(node as QueryContainerLike);
            }
          }
        }
      }
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'data-gif'],
    });
  }

  function enterBackground(): void {
    if (inBackground || disposed) return;
    inBackground = true;
    failedInCycle = new WeakSet<GifImageLike>();
    scanTree(doc);
    startObserver();
  }

  function enterForeground(): void {
    if (!inBackground) return;
    inBackground = false;
    disconnectObserver();
    clearAllPendingLoads();
    failedInCycle = new WeakSet<GifImageLike>();
    restoreAll();
  }

  function sync(): void {
    if (disposed) return;
    if (isWindowBackground()) enterBackground();
    else enterForeground();
  }

  function handleBlur(): void {
    windowFocused = false;
    sync();
  }

  function handleFocus(): void {
    windowFocused = true;
    sync();
  }

  function handleVisibilityChange(): void {
    if (typeof doc.hasFocus === 'function') windowFocused = doc.hasFocus();
    sync();
  }

  target.addEventListener('blur', handleBlur);
  target.addEventListener('focus', handleFocus);
  doc.addEventListener('visibilitychange', handleVisibilityChange);
  sync();

  return {
    isFrozen: () => inBackground,
    frozenCount: () => frozen.size,
    cacheSize: () => frameCache.size,
    sync,
    dispose() {
      if (disposed) return;
      disposed = true;
      inBackground = false;
      target.removeEventListener('blur', handleBlur);
      target.removeEventListener('focus', handleFocus);
      doc.removeEventListener('visibilitychange', handleVisibilityChange);
      disconnectObserver();
      clearAllPendingLoads();
      restoreAll();
      frameCache.clear();
    },
  };
}

export type GifFreezer = ReturnType<typeof createGifFreezer>;

interface GifFreezerRuntime extends GifFreezerWindowLike {
  TronoGifFreezer?: GifFreezer;
}

/** Idempotently install the background GIF freezer on a browser/Electron window. */
export function initializeGifFreezer(target: Window | GifFreezerWindowLike): GifFreezer {
  const runtime = target as GifFreezerRuntime;
  if (runtime.TronoGifFreezer) return runtime.TronoGifFreezer;
  const freezer = createGifFreezer({ target });
  runtime.TronoGifFreezer = freezer;
  target.addEventListener(
    'pagehide',
    () => {
      freezer.dispose();
      if (runtime.TronoGifFreezer === freezer) delete runtime.TronoGifFreezer;
    },
    { once: true },
  );
  return freezer;
}
