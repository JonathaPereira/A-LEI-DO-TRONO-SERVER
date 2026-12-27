import type { PreferenceStorage } from '../storage/preferences';

export const SOUNDBOARD_SHORTCUT_SLOTS = 6;
export const OPEN_SOUNDBOARD_SHORTCUTS_EVENT = 'trono:open-soundboard-shortcuts';
export const DEFAULT_SLOT_ACCELERATORS = Object.freeze([
  'Control+Alt+1',
  'Control+Alt+2',
  'Control+Alt+3',
  'Control+Alt+4',
  'Control+Alt+5',
  'Control+Alt+6',
] as const);

const STORAGE_PREFIX = 'mnSoundboardShortcuts:';
const DEFAULT_COOLDOWN_MS = 500;
const CANONICAL_MODIFIERS = ['Control', 'Alt', 'Shift', 'Super'] as const;
const MODIFIER_ALIASES = new Map<string, (typeof CANONICAL_MODIFIERS)[number]>([
  ['control', 'Control'],
  ['ctrl', 'Control'],
  ['alt', 'Alt'],
  ['shift', 'Shift'],
  ['super', 'Super'],
  ['meta', 'Super'],
  ['win', 'Super'],
]);
const MODIFIER_ONLY_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
]);

export interface SoundboardShortcutSlot {
  readonly slot: number;
  readonly accelerator: string;
  readonly label: string;
  readonly fileId: string | null;
  readonly registered: boolean;
  readonly conflict: string;
}

export interface SoundboardShortcutBinding {
  readonly slot: number;
  readonly accelerator: string;
  readonly fileId: string;
}

export interface SoundboardShortcutsDesktopStatus {
  readonly active?: boolean;
  readonly registered?: Readonly<Record<string | number, boolean>>;
  readonly conflicts?: Readonly<Record<string | number, string>>;
}

export interface SoundboardShortcutsDesktopBridge {
  configure(payload: {
    enabled: boolean;
    inCall: boolean;
    bindings: readonly SoundboardShortcutBinding[];
  }): Promise<SoundboardShortcutsDesktopStatus | void> | SoundboardShortcutsDesktopStatus | void;
  onTrigger(
    listener: (event: { slot: number; fileId: string; accelerator?: string }) => void,
  ): (() => void) | void;
}

export interface SoundboardShortcutTriggerEvent {
  readonly slot: number;
  readonly fileId: string;
  readonly accelerator: string;
  readonly source: 'web' | 'desktop';
}

export interface SoundboardShortcutsSnapshot {
  readonly accountId: string | null;
  readonly enabled: boolean;
  readonly inCall: boolean;
  readonly isDesktop: boolean;
  readonly active: boolean;
  readonly slots: readonly SoundboardShortcutSlot[];
  readonly capturingSlot: number | null;
  readonly error: string;
}

export interface KeyLikeEvent {
  readonly code: string;
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly metaKey: boolean;
  readonly repeat?: boolean;
  readonly defaultPrevented?: boolean;
  readonly target?: EventTarget | { tagName?: string; isContentEditable?: boolean } | null;
  preventDefault?(): void;
}

export type AcceleratorParseResult =
  | {
      readonly ok: true;
      readonly pending?: false;
      readonly accelerator: string;
      readonly label: string;
    }
  | { readonly ok: false; readonly pending?: boolean; readonly error: string };

interface EventTargetLike {
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}

export interface SoundboardShortcutsOptions {
  storage: PreferenceStorage;
  accountId?: string | null;
  inCall?: boolean;
  desktopBridge?: SoundboardShortcutsDesktopBridge | null;
  eventTarget?: EventTargetLike | null;
  now?: () => number;
  cooldownMs?: number;
  onTrigger?(event: SoundboardShortcutTriggerEvent): void;
  onOpenRequest?(): void;
}

interface StoredSlot {
  slot: number;
  accelerator: string;
  fileId: string | null;
}

export function isModifierOnlyKey(code: string): boolean {
  return MODIFIER_ONLY_CODES.has(code);
}

const SPECIAL_KEY_LABELS: Readonly<Record<string, string>> = {
  Space: 'Espaço',
  Tab: 'Tab',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Insert: 'Insert',
  Delete: 'Del',
  Home: 'Home',
  End: 'End',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  CapsLock: 'Caps',
  ScrollLock: 'ScrLk',
  Pause: 'Pause',
  PrintScreen: 'PrtSc',
  MediaPlayPause: 'Play/Pause',
  MediaNextTrack: 'Próx. faixa',
  MediaPreviousTrack: 'Faixa ant.',
  MediaStop: 'Parar mídia',
  numadd: 'Num +',
  numsub: 'Num -',
  nummult: 'Num *',
  numdiv: 'Num /',
  numdec: 'Num .',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
  IntlBackslash: '\\ (ABNT)',
  IntlRo: '/ (ABNT)',
};

const SPECIAL_KEY_ALIASES = new Map<string, string>([
  ...Object.keys(SPECIAL_KEY_LABELS).map((name) => [name.toLowerCase(), name] as const),
  ['return', 'Enter'],
  ['arrowup', 'Up'],
  ['arrowdown', 'Down'],
  ['arrowleft', 'Left'],
  ['arrowright', 'Right'],
  ['numpadadd', 'numadd'],
  ['numpadsubtract', 'numsub'],
  ['numpadmultiply', 'nummult'],
  ['numpaddivide', 'numdiv'],
  ['numpaddecimal', 'numdec'],
  ['numpadenter', 'Enter'],
  ['-', 'Minus'],
  ['=', 'Equal'],
  ['[', 'BracketLeft'],
  [']', 'BracketRight'],
  ['\\', 'Backslash'],
  [';', 'Semicolon'],
  ["'", 'Quote'],
  ['`', 'Backquote'],
  [',', 'Comma'],
  ['.', 'Period'],
  ['/', 'Slash'],
]);

const CODE_TO_CANONICAL_KEY: Readonly<Record<string, string>> = {
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Insert: 'Insert',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  CapsLock: 'CapsLock',
  ScrollLock: 'ScrollLock',
  Pause: 'Pause',
  PrintScreen: 'PrintScreen',
  MediaPlayPause: 'MediaPlayPause',
  MediaTrackNext: 'MediaNextTrack',
  MediaTrackPrevious: 'MediaPreviousTrack',
  MediaStop: 'MediaStop',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec',
  Minus: 'Minus',
  Equal: 'Equal',
  BracketLeft: 'BracketLeft',
  BracketRight: 'BracketRight',
  Backslash: 'Backslash',
  Semicolon: 'Semicolon',
  Quote: 'Quote',
  Backquote: 'Backquote',
  Comma: 'Comma',
  Period: 'Period',
  Slash: 'Slash',
  IntlBackslash: 'IntlBackslash',
  IntlRo: 'IntlRo',
};

export function formatAcceleratorLabel(accelerator: string): string {
  if (!accelerator) return '';
  return accelerator
    .split('+')
    .map((part) => {
      if (part === 'Control') return 'Ctrl';
      if (part === 'Super') return 'Win';
      if (/^num([0-9])$/i.test(part)) return 'Num ' + part.slice(3);
      if (SPECIAL_KEY_LABELS[part]) return SPECIAL_KEY_LABELS[part];
      return part;
    })
    .join('+');
}

export function normalizeShortcutAccelerator(value: string): string {
  if (typeof value !== 'string') throw Error('Atalho inválido.');
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) throw Error('Atalho inválido.');
  const rawParts = trimmed.split('+');
  if (rawParts.some((part) => !part.trim())) throw Error('Atalho inválido.');

  const parts = rawParts.map((part) => part.trim());
  const rawKey = parts[parts.length - 1];
  const rawModifiers = parts.slice(0, -1);

  const seenModifiers = new Set<(typeof CANONICAL_MODIFIERS)[number]>();
  for (const mod of rawModifiers) {
    const canonical = MODIFIER_ALIASES.get(mod.toLowerCase());
    if (!canonical || seenModifiers.has(canonical)) throw Error('Atalho inválido.');
    seenModifiers.add(canonical);
  }

  let normalizedKey = '';
  const special = SPECIAL_KEY_ALIASES.get(rawKey.toLowerCase());
  if (special) {
    normalizedKey = special;
  } else if (/^num[0-9]$/i.test(rawKey)) {
    normalizedKey = rawKey.toLowerCase();
  } else if (/^[a-z]$/i.test(rawKey)) {
    normalizedKey = rawKey.toUpperCase();
  } else if (/^[0-9]$/.test(rawKey)) {
    normalizedKey = rawKey;
  } else if (/^f([1-9]|1[0-9]|2[0-4])$/i.test(rawKey)) {
    normalizedKey = rawKey.toUpperCase();
  } else {
    throw Error('Tecla não suportada para atalho do Soundboard.');
  }

  if (
    normalizedKey === 'F4' &&
    seenModifiers.has('Alt') &&
    !seenModifiers.has('Control') &&
    !seenModifiers.has('Shift') &&
    !seenModifiers.has('Super')
  ) {
    throw Error('Alt+F4 é reservado pelo sistema. Escolha outra combinação.');
  }

  const orderedModifiers = CANONICAL_MODIFIERS.filter((mod) => seenModifiers.has(mod));
  return [...orderedModifiers, normalizedKey].join('+');
}

export function keyboardEventToAccelerator(event: KeyLikeEvent): AcceleratorParseResult {
  const code = typeof event.code === 'string' ? event.code : '';
  const key = typeof event.key === 'string' ? event.key : '';

  if (isModifierOnlyKey(code)) {
    return { ok: false, pending: true, error: '' };
  }

  let keyPart = '';
  if (/^Key[A-Z]$/.test(code)) {
    keyPart = code.slice(3);
  } else if (/^Digit[0-9]$/.test(code)) {
    keyPart = code.slice(5);
  } else if (/^Numpad[0-9]$/.test(code)) {
    keyPart = 'num' + code.slice(6);
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) {
    keyPart = code;
  } else if (CODE_TO_CANONICAL_KEY[code]) {
    keyPart = CODE_TO_CANONICAL_KEY[code];
  } else if (key === ' ') {
    keyPart = 'Space';
  } else if (/^[a-zA-Z]$/.test(key)) {
    keyPart = key.toUpperCase();
  } else if (/^[0-9]$/.test(key)) {
    keyPart = key;
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) {
    keyPart = key;
  } else if (SPECIAL_KEY_ALIASES.has(key.toLowerCase())) {
    keyPart = SPECIAL_KEY_ALIASES.get(key.toLowerCase()) || '';
  } else {
    return {
      ok: false,
      error: 'Tecla não reconhecida para atalho. Pressione outra tecla.',
    };
  }

  const modifiers: string[] = [];
  if (event.ctrlKey) modifiers.push('Control');
  if (event.altKey) modifiers.push('Alt');
  if (event.shiftKey) modifiers.push('Shift');
  if (event.metaKey) modifiers.push('Super');

  const rawAccelerator = [...modifiers, keyPart].join('+');
  try {
    const accelerator = normalizeShortcutAccelerator(rawAccelerator);
    return { ok: true, accelerator, label: formatAcceleratorLabel(accelerator) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Atalho inválido.',
    };
  }
}

function isEditableTarget(target: KeyLikeEvent['target']): boolean {
  if (!target || typeof target !== 'object') return false;
  const element = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
    closest?: (selector: string) => unknown;
  };
  if (element.isContentEditable === true) return true;
  if (typeof element.tagName === 'string') {
    const tag = element.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  }
  if (
    typeof element.closest === 'function' &&
    element.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
  ) {
    return true;
  }
  return false;
}

function defaultSlots(): StoredSlot[] {
  return DEFAULT_SLOT_ACCELERATORS.map((accelerator, index) => ({
    slot: index + 1,
    accelerator,
    fileId: null,
  }));
}

function storageKey(accountId: string | null): string {
  return STORAGE_PREFIX + (accountId || 'guest');
}

function loadStored(
  storage: PreferenceStorage,
  accountId: string | null,
): {
  enabled: boolean;
  slots: StoredSlot[];
} {
  const defaults = defaultSlots();
  let raw: string | null = null;
  try {
    raw = storage.getItem(storageKey(accountId));
  } catch {
    return { enabled: true, slots: defaults };
  }
  if (!raw) return { enabled: true, slots: defaults };
  try {
    const parsed = JSON.parse(raw) as {
      enabled?: unknown;
      slots?: unknown;
    };
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { enabled: true, slots: defaults };
    }
    const enabled = typeof parsed.enabled === 'boolean' ? parsed.enabled : true;
    const bySlot = new Map<number, StoredSlot>(defaults.map((item) => [item.slot, item]));
    if (Array.isArray(parsed.slots)) {
      for (const entry of parsed.slots) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const candidate = entry as { slot?: unknown; accelerator?: unknown; fileId?: unknown };
        const slotNum = Number(candidate.slot);
        if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > SOUNDBOARD_SHORTCUT_SLOTS) {
          continue;
        }
        let accelerator = DEFAULT_SLOT_ACCELERATORS[slotNum - 1] as string;
        if (typeof candidate.accelerator === 'string') {
          try {
            accelerator = normalizeShortcutAccelerator(candidate.accelerator);
          } catch {
            // Keep default accelerator if stored value is invalid.
          }
        }
        const fileId =
          typeof candidate.fileId === 'string' &&
          candidate.fileId.trim().length > 0 &&
          candidate.fileId.trim().length <= 128
            ? candidate.fileId.trim()
            : null;
        bySlot.set(slotNum, { slot: slotNum, accelerator, fileId });
      }
    }
    const slots = [...bySlot.values()].sort((a, b) => a.slot - b.slot);
    return { enabled, slots };
  } catch {
    return { enabled: true, slots: defaults };
  }
}

function saveStored(
  storage: PreferenceStorage,
  accountId: string | null,
  enabled: boolean,
  slots: readonly StoredSlot[],
) {
  try {
    storage.setItem(
      storageKey(accountId),
      JSON.stringify({
        version: 1,
        enabled,
        slots: slots.map((s) => ({ slot: s.slot, accelerator: s.accelerator, fileId: s.fileId })),
      }),
    );
  } catch {}
}

function computeLocalConflicts(slots: readonly StoredSlot[]): Record<number, string> {
  const byAccelerator = new Map<string, number[]>();
  for (const item of slots) {
    const list = byAccelerator.get(item.accelerator);
    if (list) list.push(item.slot);
    else byAccelerator.set(item.accelerator, [item.slot]);
  }
  const conflicts: Record<number, string> = {};
  for (const group of byAccelerator.values()) {
    if (group.length < 2) continue;
    for (const slot of group) {
      const others = group.filter((n) => n !== slot).map((n) => '#' + n);
      conflicts[slot] = 'Conflito com o slot ' + others.join(', ') + '.';
    }
  }
  return conflicts;
}

export function createSoundboardShortcutsController(options: SoundboardShortcutsOptions) {
  const storage = options.storage;
  const desktopBridge = options.desktopBridge ?? null;
  const eventTarget = options.eventTarget ?? null;
  const now = options.now ?? (() => Date.now());
  const cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  const listeners = new Set<() => void>();

  let disposed = false;
  let accountId: string | null = options.accountId ?? null;
  let inCall = Boolean(options.inCall);
  let loaded = loadStored(storage, accountId);
  let enabled = loaded.enabled;
  let storedSlots: StoredSlot[] = loaded.slots;
  let capturingSlot: number | null = null;
  let errorMessage = '';
  let syncVersion = 0;
  let lastTriggerAt = -Infinity;
  let desktopActive = false;
  let desktopRegistered: Record<number, boolean> = {};
  let desktopConflicts: Record<number, string> = {};

  function buildSnapshot(): SoundboardShortcutsSnapshot {
    const localConflicts = computeLocalConflicts(storedSlots);
    const hasAssignedSlot = storedSlots.some((s) => Boolean(s.fileId));
    const slots = Object.freeze(
      storedSlots.map((item) =>
        Object.freeze({
          slot: item.slot,
          accelerator: item.accelerator,
          label: formatAcceleratorLabel(item.accelerator),
          fileId: item.fileId,
          registered: desktopBridge
            ? Boolean(desktopRegistered[item.slot])
            : Boolean(enabled && inCall && item.fileId && !localConflicts[item.slot]),
          conflict: localConflicts[item.slot] || desktopConflicts[item.slot] || '',
        }),
      ),
    );
    return Object.freeze({
      accountId,
      enabled,
      inCall,
      isDesktop: Boolean(desktopBridge),
      active: desktopBridge ? desktopActive : Boolean(enabled && inCall && hasAssignedSlot),
      slots,
      capturingSlot,
      error: errorMessage,
    });
  }

  let state: SoundboardShortcutsSnapshot = buildSnapshot();

  function emit() {
    if (disposed) return;
    state = buildSnapshot();
    listeners.forEach((listener) => listener());
  }

  function persist() {
    saveStored(storage, accountId, enabled, storedSlots);
  }

  function syncDesktop() {
    if (!desktopBridge || disposed) return;
    const version = ++syncVersion;
    const bindings: SoundboardShortcutBinding[] = storedSlots
      .filter((item): item is StoredSlot & { fileId: string } => Boolean(item.fileId))
      .map((item) => ({
        slot: item.slot,
        accelerator: item.accelerator,
        fileId: item.fileId,
      }));
    Promise.resolve(desktopBridge.configure({ enabled, inCall, bindings }))
      .then((status) => {
        if (disposed || version !== syncVersion) return;
        desktopActive = Boolean(status?.active);
        const nextReg: Record<number, boolean> = {};
        const nextConflicts: Record<number, string> = {};
        if (status?.registered) {
          for (const [key, val] of Object.entries(status.registered)) {
            const slotNum = Number(key);
            if (Number.isInteger(slotNum)) nextReg[slotNum] = Boolean(val);
          }
        }
        if (status?.conflicts) {
          for (const [key, val] of Object.entries(status.conflicts)) {
            const slotNum = Number(key);
            if (Number.isInteger(slotNum) && typeof val === 'string' && val) {
              nextConflicts[slotNum] = val;
            }
          }
        }
        desktopRegistered = nextReg;
        desktopConflicts = nextConflicts;
        emit();
      })
      .catch(() => {
        if (disposed || version !== syncVersion) return;
        desktopActive = false;
        desktopRegistered = {};
        emit();
      });
  }

  function handleDesktopTrigger(event: { slot: number; fileId: string; accelerator?: string }) {
    if (disposed || !enabled || !inCall) return;
    if (!event || typeof event.fileId !== 'string' || !event.fileId) return;
    const slotNum = Number(event.slot);
    const matchingSlot = storedSlots.find((s) => s.slot === slotNum && s.fileId === event.fileId);
    const accelerator = event.accelerator || matchingSlot?.accelerator || '';
    options.onTrigger?.({
      slot: Number.isInteger(slotNum) ? slotNum : 0,
      fileId: event.fileId,
      accelerator,
      source: 'desktop',
    });
  }

  const unsubscribeDesktopTrigger = desktopBridge?.onTrigger?.(handleDesktopTrigger);

  const handleKeyDown = (rawEvent: unknown) => {
    if (disposed || desktopBridge || !enabled || !inCall || capturingSlot !== null) return;
    const event = rawEvent as KeyLikeEvent;
    if (!event || event.repeat || event.defaultPrevented) return;
    if (isEditableTarget(event.target)) return;

    const parsed = keyboardEventToAccelerator(event);
    if (!parsed.ok) return;

    const match = storedSlots.find(
      (s) => s.accelerator === parsed.accelerator && Boolean(s.fileId),
    );
    if (!match || !match.fileId) return;

    const currentTime = Number(now());
    if (currentTime - lastTriggerAt < cooldownMs) return;
    lastTriggerAt = currentTime;

    event.preventDefault?.();
    options.onTrigger?.({
      slot: match.slot,
      fileId: match.fileId,
      accelerator: match.accelerator,
      source: 'web',
    });
  };

  const handleOpenRequest = () => {
    if (disposed) return;
    options.onOpenRequest?.();
  };

  if (eventTarget) {
    eventTarget.addEventListener('keydown', handleKeyDown);
    eventTarget.addEventListener(OPEN_SOUNDBOARD_SHORTCUTS_EVENT, handleOpenRequest);
  }

  syncDesktop();

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      if (!disposed) listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setEnabled(nextEnabled: boolean) {
      if (disposed) return;
      const value = Boolean(nextEnabled);
      if (enabled === value) return;
      enabled = value;
      errorMessage = '';
      if (!enabled) {
        desktopActive = false;
        desktopRegistered = {};
        desktopConflicts = {};
      }
      persist();
      emit();
      syncDesktop();
    },
    setCallState(nextInCall: boolean) {
      if (disposed) return;
      const value = Boolean(nextInCall);
      if (inCall === value) return;
      inCall = value;
      if (!inCall) {
        desktopActive = false;
        desktopRegistered = {};
      }
      emit();
      syncDesktop();
    },
    setAccount(nextAccountId: string | null) {
      if (disposed) return;
      const normalized = nextAccountId || null;
      if (accountId === normalized) return;
      accountId = normalized;
      loaded = loadStored(storage, accountId);
      enabled = loaded.enabled;
      storedSlots = loaded.slots;
      capturingSlot = null;
      errorMessage = '';
      desktopActive = false;
      desktopRegistered = {};
      desktopConflicts = {};
      emit();
      syncDesktop();
    },
    setSlotSound(slot: number, fileId: string | null) {
      if (disposed || !Number.isInteger(slot) || slot < 1 || slot > SOUNDBOARD_SHORTCUT_SLOTS) {
        return;
      }
      const nextId =
        typeof fileId === 'string' && fileId.trim().length > 0 ? fileId.trim().slice(0, 128) : null;
      let changed = false;
      storedSlots = storedSlots.map((item) => {
        if (item.slot !== slot) return item;
        if (item.fileId === nextId) return item;
        changed = true;
        return { ...item, fileId: nextId };
      });
      if (!changed) return;
      errorMessage = '';
      persist();
      emit();
      syncDesktop();
    },
    setSlotAccelerator(
      slot: number,
      accelerator: string,
    ): { ok: true } | { ok: false; error: string } {
      if (disposed || !Number.isInteger(slot) || slot < 1 || slot > SOUNDBOARD_SHORTCUT_SLOTS) {
        return { ok: false, error: 'Slot inválido.' };
      }
      let normalized = '';
      try {
        normalized = normalizeShortcutAccelerator(accelerator);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Atalho inválido.';
        errorMessage = message;
        emit();
        return { ok: false, error: message };
      }
      storedSlots = storedSlots.map((item) =>
        item.slot === slot ? { ...item, accelerator: normalized } : item,
      );
      capturingSlot = null;
      errorMessage = '';
      persist();
      emit();
      syncDesktop();
      return { ok: true };
    },
    startCapture(slot: number) {
      if (disposed || !Number.isInteger(slot) || slot < 1 || slot > SOUNDBOARD_SHORTCUT_SLOTS) {
        return;
      }
      capturingSlot = capturingSlot === slot ? null : slot;
      errorMessage = '';
      emit();
    },
    cancelCapture() {
      if (disposed || (capturingSlot === null && !errorMessage)) return;
      capturingSlot = null;
      errorMessage = '';
      emit();
    },
    captureKeyEvent(event: KeyLikeEvent): AcceleratorParseResult {
      if (disposed || capturingSlot === null) {
        return { ok: false, error: 'Nenhum slot aguardando tecla.' };
      }
      if (event.code === 'Escape' || event.key === 'Escape') {
        capturingSlot = null;
        errorMessage = '';
        emit();
        return { ok: false, error: '' };
      }
      const parsed = keyboardEventToAccelerator(event);
      if (!parsed.ok) {
        if (parsed.pending) return parsed;
        errorMessage = parsed.error;
        emit();
        return parsed;
      }
      const targetSlot = capturingSlot;
      storedSlots = storedSlots.map((item) =>
        item.slot === targetSlot ? { ...item, accelerator: parsed.accelerator } : item,
      );
      capturingSlot = null;
      errorMessage = '';
      persist();
      emit();
      syncDesktop();
      return parsed;
    },
    resetDefaults() {
      if (disposed) return;
      enabled = true;
      storedSlots = storedSlots.map((item, index) => ({
        ...item,
        accelerator: DEFAULT_SLOT_ACCELERATORS[index],
      }));
      capturingSlot = null;
      errorMessage = '';
      desktopConflicts = {};
      persist();
      emit();
      syncDesktop();
    },
    syncCatalog(soundIds: readonly string[], catalogLoaded: boolean) {
      if (disposed || !catalogLoaded) return;
      const validIds = new Set(soundIds);
      let changed = false;
      storedSlots = storedSlots.map((item) => {
        if (item.fileId !== null && !validIds.has(item.fileId)) {
          changed = true;
          return { ...item, fileId: null };
        }
        return item;
      });
      if (!changed) return;
      persist();
      emit();
      syncDesktop();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      syncVersion++;
      if (typeof unsubscribeDesktopTrigger === 'function') {
        try {
          unsubscribeDesktopTrigger();
        } catch {}
      }
      if (desktopBridge) {
        try {
          Promise.resolve(
            desktopBridge.configure({ enabled: false, inCall: false, bindings: [] }),
          ).catch(() => {});
        } catch {}
      }
      if (eventTarget) {
        eventTarget.removeEventListener('keydown', handleKeyDown);
        eventTarget.removeEventListener(OPEN_SOUNDBOARD_SHORTCUTS_EVENT, handleOpenRequest);
      }
      listeners.clear();
    },
  };
}

export type SoundboardShortcutsController = ReturnType<typeof createSoundboardShortcutsController>;
