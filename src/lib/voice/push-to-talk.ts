export type VoiceInputMode = 'vad' | 'ptt';

export const DEFAULT_VOICE_INPUT_MODE: VoiceInputMode = 'vad';
export const DEFAULT_PTT_KEY = 'KeyV';
export const DEFAULT_PTT_RELEASE_DELAY_MS = 200;
export const MIN_PTT_RELEASE_DELAY_MS = 0;
export const MAX_PTT_RELEASE_DELAY_MS = 1000;

export const PTT_STORAGE_KEYS = {
  mode: 'mnVoiceInputMode',
  key: 'mnVoicePttKey',
  releaseDelayMs: 'mnVoicePttReleaseDelayMs',
} as const;

export interface PushToTalkSnapshot {
  readonly mode: VoiceInputMode;
  readonly key: string;
  readonly keyLabel: string;
  readonly releaseDelayMs: number;
  readonly active: boolean;
  readonly pressed: boolean;
  readonly recording: boolean;
  readonly globalSupported: boolean;
}

export interface DesktopPttBridge {
  configure(config: { active: boolean; key: string }): Promise<{ supported?: boolean }> | unknown;
  onState(listener: (event: { pressed: boolean }) => void): () => void;
}

export interface PushToTalkOptions {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  canTransmit(): boolean;
  isWindowFocused?: () => boolean;
  onTransmitChange(active: boolean): void;
  onChange?(): void;
  desktopBridge?: DesktopPttBridge;
  windowEvents?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  documentEvents?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & {
    readonly hidden?: boolean;
  };
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (handle: ReturnType<typeof setTimeout>) => void;
  warn?: (error: unknown) => void;
}

const VALID_SPECIAL_KEYS = new Set([
  'Space',
  'Tab',
  'CapsLock',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'Backquote',
  'Minus',
  'Equal',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'Semicolon',
  'Quote',
  'Comma',
  'Period',
  'Slash',
  'Insert',
  'Delete',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'NumpadAdd',
  'NumpadSubtract',
  'NumpadMultiply',
  'NumpadDivide',
  'NumpadDecimal',
  'MouseMiddle',
  'MouseBack',
  'MouseForward',
]);

const SPECIAL_KEY_LABELS: Record<string, string> = {
  Space: 'Espaço',
  Tab: 'Tab',
  CapsLock: 'Caps Lock',
  ShiftLeft: 'Shift Esq',
  ShiftRight: 'Shift Dir',
  ControlLeft: 'Ctrl Esq',
  ControlRight: 'Ctrl Dir',
  AltLeft: 'Alt Esq',
  AltRight: 'Alt Dir',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Insert: 'Insert',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
  ArrowUp: 'Seta ↑',
  ArrowDown: 'Seta ↓',
  ArrowLeft: 'Seta ←',
  ArrowRight: 'Seta →',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -',
  NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /',
  NumpadDecimal: 'Num .',
  MouseMiddle: 'Mouse Meio',
  MouseBack: 'Mouse 4 (Voltar)',
  MouseForward: 'Mouse 5 (Avançar)',
};

export function isVoiceInputMode(value: unknown): value is VoiceInputMode {
  return value === 'vad' || value === 'ptt';
}

export function isValidPttKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (VALID_SPECIAL_KEYS.has(value)) return true;
  if (/^Key[A-Z]$/.test(value)) return true;
  if (/^Digit[0-9]$/.test(value)) return true;
  if (/^Numpad[0-9]$/.test(value)) return true;
  if (/^F([1-9]|1[0-2])$/.test(value)) return true;
  return false;
}

export function normalizePttKey(value: unknown): string {
  return isValidPttKey(value) ? value : DEFAULT_PTT_KEY;
}

export function clampPttReleaseDelay(value: unknown): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_PTT_RELEASE_DELAY_MS;
  return Math.max(
    MIN_PTT_RELEASE_DELAY_MS,
    Math.min(MAX_PTT_RELEASE_DELAY_MS, Math.round(numeric)),
  );
}

export function formatPttKeyLabel(code: string): string {
  const normalized = normalizePttKey(code);
  if (SPECIAL_KEY_LABELS[normalized]) return SPECIAL_KEY_LABELS[normalized];
  if (normalized.startsWith('Key')) return normalized.slice(3);
  if (normalized.startsWith('Digit')) return normalized.slice(5);
  if (normalized.startsWith('Numpad')) return 'Num ' + normalized.slice(6);
  return normalized;
}

export function mouseButtonToPttKey(button: number): string | null {
  if (button === 1) return 'MouseMiddle';
  if (button === 3) return 'MouseBack';
  if (button === 4) return 'MouseForward';
  return null;
}

export function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable === true) return true;
  const contentEditable = el.getAttribute?.('contenteditable');
  if (contentEditable === '' || contentEditable === 'true') return true;
  if (el.getAttribute?.('role') === 'textbox') return true;
  if (
    el.closest?.(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]',
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Owns Push-to-Talk preferences, press/release state, release-delay timer, and DOM/desktop listeners.
 * Never opens or closes MediaStreams directly; notifies the single microphone owner via onTransmitChange.
 */
export function createPushToTalk(options: PushToTalkOptions) {
  const listeners = new Set<() => void>();
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle));
  const warn = options.warn ?? ((error: unknown) => console.warn('[PushToTalk]', error));
  const isWindowFocused =
    options.isWindowFocused ??
    (() =>
      typeof document !== 'undefined' && typeof document.hasFocus === 'function'
        ? document.hasFocus()
        : true);

  const storedMode = options.storage.getItem(PTT_STORAGE_KEYS.mode);
  const storedKey = options.storage.getItem(PTT_STORAGE_KEYS.key);
  const storedDelay = options.storage.getItem(PTT_STORAGE_KEYS.releaseDelayMs);

  let mode: VoiceInputMode = isVoiceInputMode(storedMode) ? storedMode : DEFAULT_VOICE_INPUT_MODE;
  let key: string = normalizePttKey(storedKey);
  let releaseDelayMs: number =
    storedDelay === null || storedDelay === ''
      ? DEFAULT_PTT_RELEASE_DELAY_MS
      : clampPttReleaseDelay(storedDelay);
  let active = false;
  let pressed = false;
  let recording = false;
  let globalSupported = !!options.desktopBridge;
  let globalActive = false;
  let lastSource: 'dom' | 'global' | null = null;
  let releaseHandle: ReturnType<typeof setTimeout> | null = null;
  let lastGlobalConfigKey = '';
  let started = false;
  let disposed = false;
  let unsubscribeDesktop: (() => void) | undefined;

  function buildSnapshot(): PushToTalkSnapshot {
    return Object.freeze({
      mode,
      key,
      keyLabel: formatPttKeyLabel(key),
      releaseDelayMs,
      active,
      pressed,
      recording,
      globalSupported,
    });
  }

  let snapshot = buildSnapshot();

  function emitChange() {
    snapshot = buildSnapshot();
    for (const listener of listeners) {
      try {
        listener();
      } catch (error) {
        warn(error);
      }
    }
    options.onChange?.();
  }

  function clearReleaseTimer() {
    if (releaseHandle !== null) {
      clearTimer(releaseHandle);
      releaseHandle = null;
    }
  }

  function setTransmitActive(nextActive: boolean) {
    if (active === nextActive) return false;
    active = nextActive;
    emitChange();
    options.onTransmitChange(nextActive);
    return true;
  }

  function syncDesktopWatcher() {
    if (!options.desktopBridge) return;
    const shouldWatch = !disposed && mode === 'ptt' && !recording && options.canTransmit();
    const configKey = shouldWatch ? `1:${key}` : '0:';
    if (configKey === lastGlobalConfigKey) return;
    lastGlobalConfigKey = configKey;
    globalActive = false;
    Promise.resolve(options.desktopBridge.configure({ active: shouldWatch, key }))
      .then((res) => {
        if (disposed || lastGlobalConfigKey !== configKey) return;
        const supported = (res as { supported?: boolean } | null | undefined)?.supported;
        if (typeof supported === 'boolean' && supported !== globalSupported) {
          globalSupported = supported;
          emitChange();
        }
        globalActive = shouldWatch && (supported ?? true);
      })
      .catch((error) => {
        if (!disposed) {
          globalActive = false;
          warn(error);
        }
      });
  }

  function releaseImmediate() {
    clearReleaseTimer();
    const wasPressed = pressed;
    const wasActive = active;
    pressed = false;
    lastSource = null;
    if (wasActive) {
      active = false;
      emitChange();
      options.onTransmitChange(false);
    } else if (wasPressed) {
      emitChange();
    }
  }

  function press(source: 'dom' | 'global' = 'dom') {
    if (disposed || mode !== 'ptt' || recording || !options.canTransmit()) return false;
    clearReleaseTimer();
    lastSource = source;
    const wasPressed = pressed;
    pressed = true;
    if (!active) {
      setTransmitActive(true);
    } else if (!wasPressed) {
      emitChange();
    }
    return true;
  }

  function release(source: 'dom' | 'global' = 'dom') {
    if (disposed) return false;
    if (source === 'global' && lastSource === 'dom' && isWindowFocused()) return false;
    if (!pressed && !active) return false;
    pressed = false;
    lastSource = null;
    clearReleaseTimer();
    if (releaseDelayMs <= 0) {
      setTransmitActive(false);
      return true;
    }
    emitChange();
    releaseHandle = setTimer(() => {
      releaseHandle = null;
      if (disposed || pressed) return;
      setTransmitActive(false);
    }, releaseDelayMs);
    return true;
  }

  function handleKeyDown(event: Event) {
    const keyEvent = event as KeyboardEvent;
    if (disposed || mode !== 'ptt' || recording || !options.canTransmit()) return;
    if (keyEvent.repeat) return;
    if (isEditableTarget(keyEvent.target)) return;
    if (keyEvent.code !== key) return;
    press('dom');
  }

  function handleKeyUp(event: Event) {
    const keyEvent = event as KeyboardEvent;
    if (disposed || mode !== 'ptt') return;
    if (keyEvent.code !== key) return;
    release('dom');
  }

  function handleMouseDown(event: Event) {
    const mouseEvent = event as MouseEvent;
    if (disposed || mode !== 'ptt' || recording || !options.canTransmit()) return;
    if (isEditableTarget(mouseEvent.target)) return;
    const code = mouseButtonToPttKey(mouseEvent.button);
    if (!code || code !== key) return;
    mouseEvent.preventDefault?.();
    press('dom');
  }

  function handleMouseUp(event: Event) {
    const mouseEvent = event as MouseEvent;
    if (disposed || mode !== 'ptt') return;
    const code = mouseButtonToPttKey(mouseEvent.button);
    if (!code || code !== key) return;
    release('dom');
  }

  function handleBlur() {
    if (disposed) return;
    if (!globalActive || lastSource === 'dom') {
      releaseImmediate();
    }
  }

  function handleVisibilityChange() {
    if (disposed) return;
    if (options.documentEvents?.hidden && !globalActive) {
      releaseImmediate();
    }
  }

  function handleDesktopState(event: { pressed: boolean }) {
    if (disposed || mode !== 'ptt' || recording) return;
    // While the app window is focused, DOM keyboard events own PTT so text inputs are respected.
    if (isWindowFocused()) return;
    if (event.pressed) press('global');
    else release('global');
  }

  function syncCallState() {
    if (disposed) return;
    if (mode !== 'ptt' || !options.canTransmit() || recording) {
      releaseImmediate();
    }
    syncDesktopWatcher();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isInputSuppressed() {
      return mode === 'ptt' && !active;
    },
    setMode(next: unknown) {
      if (disposed || !isVoiceInputMode(next) || next === mode) return false;
      mode = next;
      options.storage.setItem(PTT_STORAGE_KEYS.mode, mode);
      if (mode !== 'ptt') {
        clearReleaseTimer();
        pressed = false;
        active = false;
        lastSource = null;
      }
      emitChange();
      options.onTransmitChange(mode === 'vad' ? true : active);
      syncDesktopWatcher();
      return true;
    },
    setKey(next: unknown) {
      if (disposed || !isValidPttKey(next)) return false;
      if (next === key) return true;
      releaseImmediate();
      key = next;
      options.storage.setItem(PTT_STORAGE_KEYS.key, key);
      emitChange();
      syncDesktopWatcher();
      return true;
    },
    setReleaseDelay(next: unknown) {
      if (disposed) return false;
      const clamped = clampPttReleaseDelay(next);
      if (clamped === releaseDelayMs) return false;
      releaseDelayMs = clamped;
      options.storage.setItem(PTT_STORAGE_KEYS.releaseDelayMs, String(releaseDelayMs));
      emitChange();
      return true;
    },
    setRecording(next: boolean) {
      if (disposed || recording === next) return;
      recording = next;
      if (recording) releaseImmediate();
      emitChange();
      syncDesktopWatcher();
    },
    press,
    release,
    releaseImmediate,
    syncCallState,
    start() {
      if (started || disposed) return;
      started = true;
      options.windowEvents?.addEventListener('keydown', handleKeyDown, true);
      options.windowEvents?.addEventListener('keyup', handleKeyUp, true);
      options.windowEvents?.addEventListener('mousedown', handleMouseDown, true);
      options.windowEvents?.addEventListener('mouseup', handleMouseUp, true);
      options.windowEvents?.addEventListener('blur', handleBlur);
      options.documentEvents?.addEventListener('visibilitychange', handleVisibilityChange);
      unsubscribeDesktop = options.desktopBridge?.onState(handleDesktopState);
      syncDesktopWatcher();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearReleaseTimer();
      pressed = false;
      active = false;
      recording = false;
      lastSource = null;
      globalActive = false;
      if (started) {
        options.windowEvents?.removeEventListener('keydown', handleKeyDown, true);
        options.windowEvents?.removeEventListener('keyup', handleKeyUp, true);
        options.windowEvents?.removeEventListener('mousedown', handleMouseDown, true);
        options.windowEvents?.removeEventListener('mouseup', handleMouseUp, true);
        options.windowEvents?.removeEventListener('blur', handleBlur);
        options.documentEvents?.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      started = false;
      unsubscribeDesktop?.();
      unsubscribeDesktop = undefined;
      if (options.desktopBridge && lastGlobalConfigKey !== '0:') {
        lastGlobalConfigKey = '0:';
        Promise.resolve(options.desktopBridge.configure({ active: false, key })).catch(() => {});
      }
      listeners.clear();
    },
  };
}

export type PushToTalkController = ReturnType<typeof createPushToTalk>;
