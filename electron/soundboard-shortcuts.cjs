'use strict';

const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { nativeHelperPath } = require('./native-helper.cjs');

const MAX_SLOTS = 6;
const DEFAULT_COOLDOWN_MS = 500;
const CANONICAL_MODIFIERS = ['Control', 'Alt', 'Shift', 'Super'];
const MODIFIER_BITS = {
  Control: 1,
  Alt: 2,
  Shift: 4,
  Super: 8,
};
const MODIFIER_MAP = new Map([
  ['control', 'Control'],
  ['ctrl', 'Control'],
  ['alt', 'Alt'],
  ['shift', 'Shift'],
  ['super', 'Super'],
  ['meta', 'Super'],
  ['win', 'Super'],
]);
const LETTER_KEY = /^[A-Z]$/;
const DIGIT_KEY = /^[0-9]$/;
const FUNCTION_KEY = /^F([1-9]|1[0-9]|2[0-4])$/;
const NUMPAD_KEY = /^num[0-9]$/;
const FILE_ID_PATTERN = /^[^\s\0-\x1f]{1,128}$/;

// Canonical special keys -> { vk (Win32 Virtual-Key), electron (globalShortcut token) }
const SPECIAL_KEYS = {
  Space: { vk: 0x20, electron: 'Space' },
  Tab: { vk: 0x09, electron: 'Tab' },
  Enter: { vk: 0x0d, electron: 'Return' },
  Backspace: { vk: 0x08, electron: 'Backspace' },
  Insert: { vk: 0x2d, electron: 'Insert' },
  Delete: { vk: 0x2e, electron: 'Delete' },
  Home: { vk: 0x24, electron: 'Home' },
  End: { vk: 0x23, electron: 'End' },
  PageUp: { vk: 0x21, electron: 'PageUp' },
  PageDown: { vk: 0x22, electron: 'PageDown' },
  Up: { vk: 0x26, electron: 'Up' },
  Down: { vk: 0x28, electron: 'Down' },
  Left: { vk: 0x25, electron: 'Left' },
  Right: { vk: 0x27, electron: 'Right' },
  CapsLock: { vk: 0x14, electron: 'Capslock' },
  ScrollLock: { vk: 0x91, electron: 'Scrolllock' },
  Pause: { vk: 0x13, electron: 'Pause' },
  PrintScreen: { vk: 0x2c, electron: 'PrintScreen' },
  MediaPlayPause: { vk: 0xb3, electron: 'MediaPlayPause' },
  MediaNextTrack: { vk: 0xb0, electron: 'MediaNextTrack' },
  MediaPreviousTrack: { vk: 0xb1, electron: 'MediaPreviousTrack' },
  MediaStop: { vk: 0xb2, electron: 'MediaStop' },
  numadd: { vk: 0x6b, electron: 'numadd' },
  numsub: { vk: 0x6d, electron: 'numsub' },
  nummult: { vk: 0x6a, electron: 'nummult' },
  numdiv: { vk: 0x6f, electron: 'numdiv' },
  numdec: { vk: 0x6e, electron: 'numdec' },
  Minus: { vk: 0xbd, electron: '-' },
  Equal: { vk: 0xbb, electron: '=' },
  BracketLeft: { vk: 0xdb, electron: '[' },
  BracketRight: { vk: 0xdd, electron: ']' },
  Backslash: { vk: 0xdc, electron: '\\' },
  Semicolon: { vk: 0xba, electron: ';' },
  Quote: { vk: 0xde, electron: "'" },
  Backquote: { vk: 0xc0, electron: '`' },
  Comma: { vk: 0xbc, electron: ',' },
  Period: { vk: 0xbe, electron: '.' },
  Slash: { vk: 0xbf, electron: '/' },
  IntlBackslash: { vk: 0xe2, electron: '\\' },
  IntlRo: { vk: 0xc1, electron: '/' },
};

const SPECIAL_KEY_ALIASES = new Map([
  ...Object.keys(SPECIAL_KEYS).map((name) => [name.toLowerCase(), name]),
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

function validateShortcutAccelerator(value) {
  if (typeof value !== 'string') throw Error('Atalho inválido.');
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) throw Error('Atalho inválido.');
  const rawParts = trimmed.split('+');
  if (rawParts.some((part) => !part.trim())) throw Error('Atalho inválido.');

  const parts = rawParts.map((part) => part.trim());
  const rawKey = parts[parts.length - 1];
  const rawModifiers = parts.slice(0, -1);

  const seenModifiers = new Set();
  for (const mod of rawModifiers) {
    const canonical = MODIFIER_MAP.get(mod.toLowerCase());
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
  } else if (DIGIT_KEY.test(rawKey)) {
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

function toElectronAccelerator(accelerator) {
  const parts = accelerator.split('+');
  const key = parts[parts.length - 1];
  const mapped = SPECIAL_KEYS[key]?.electron || key;
  return [...parts.slice(0, -1), mapped].join('+');
}

function acceleratorToNativeSpec(accelerator) {
  let normalized;
  try {
    normalized = validateShortcutAccelerator(accelerator);
  } catch {
    return null;
  }

  const parts = normalized.split('+');
  const key = parts[parts.length - 1];
  const modifiers = parts.slice(0, -1);

  let modMask = 0;
  for (const mod of modifiers) {
    const bit = MODIFIER_BITS[mod];
    if (!bit) return null;
    modMask |= bit;
  }

  let vk = null;
  if (LETTER_KEY.test(key)) {
    vk = key.charCodeAt(0);
  } else if (DIGIT_KEY.test(key)) {
    vk = key.charCodeAt(0);
  } else if (FUNCTION_KEY.test(key)) {
    vk = 0x6f + Number(key.slice(1));
  } else if (NUMPAD_KEY.test(key)) {
    vk = 0x60 + Number(key.slice(3));
  } else if (SPECIAL_KEYS[key]) {
    vk = SPECIAL_KEYS[key].vk;
  }

  if (vk === null) return null;
  return { modMask, vk };
}

function createNativeHotkeysWatcher({
  executable,
  platform = process.platform,
  existsSync = fs.existsSync,
  spawn: spawnFn = spawn,
} = {}) {
  let activeChild = null;
  let buffer = '';
  let disposed = false;

  function isAvailable() {
    return Boolean(!disposed && platform === 'win32' && executable && existsSync(executable));
  }

  function stop() {
    const child = activeChild;
    activeChild = null;
    buffer = '';
    if (child) {
      try {
        child.stdin?.write('q');
        child.stdin?.end();
      } catch {}
      try {
        child.kill();
      } catch {}
    }
  }

  function start(entries, onSlotTrigger) {
    if (disposed || !isAvailable() || !Array.isArray(entries) || entries.length === 0) {
      return false;
    }

    stop();
    const spec = entries.map((entry) => `${entry.slot}:${entry.modMask}:${entry.vk}`).join(',');
    let child;
    try {
      child = spawnFn(executable, ['--hotkeys-watch', spec], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      });
    } catch {
      return false;
    }

    activeChild = child;
    buffer = '';
    child.stdout?.on('data', (chunk) => {
      if (activeChild !== child || disposed) return;
      buffer += String(chunk);
      let idx;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).replace(/\r$/, '').trim();
        buffer = buffer.slice(idx + 1);
        const match = /^TRIGGER\s+([1-6])$/.exec(line);
        if (match) {
          onSlotTrigger?.(Number(match[1]));
        }
      }
      if (buffer.length > 256) buffer = '';
    });

    const cleanup = () => {
      if (activeChild !== child) return;
      activeChild = null;
      buffer = '';
    };
    child.once('error', cleanup);
    child.once('exit', cleanup);
    child.once('close', cleanup);
    return true;
  }

  function dispose() {
    disposed = true;
    stop();
  }

  return {
    isAvailable,
    start,
    stop,
    dispose,
  };
}

function readValidFileId(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return FILE_ID_PATTERN.test(trimmed) ? trimmed : '';
}

function normalizeSoundboardShortcutConfig(payload) {
  const src = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  const enabled = typeof src.enabled === 'boolean' ? src.enabled : true;
  const inCall = typeof src.inCall === 'boolean' ? src.inCall : false;
  const bySlot = new Map();

  if (Array.isArray(src.bindings)) {
    for (const entry of src.bindings) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const slot = Number(entry.slot);
      if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) continue;
      const fileId = readValidFileId(entry.fileId);
      if (!fileId) continue;
      let accelerator = '';
      try {
        accelerator = validateShortcutAccelerator(entry.accelerator);
      } catch {
        continue;
      }
      bySlot.set(slot, { slot, accelerator, fileId });
    }
  }

  const bindings = [...bySlot.values()].sort((a, b) => a.slot - b.slot);
  return { enabled, inCall, bindings };
}

function createSoundboardShortcuts({
  app,
  globalShortcut,
  onTrigger,
  isShortcutReserved,
  now = () => Date.now(),
  cooldownMs = DEFAULT_COOLDOWN_MS,
  nativeWatcher,
  nativeExecutable,
  platform,
  existsSync,
  spawn: spawnFn,
} = {}) {
  const resolvedExecutable = nativeExecutable || (app ? nativeHelperPath(app) : '');
  const watcher =
    nativeWatcher !== undefined
      ? nativeWatcher
      : resolvedExecutable
        ? createNativeHotkeysWatcher({
            executable: resolvedExecutable,
            platform,
            existsSync,
            spawn: spawnFn,
          })
        : null;

  let disposed = false;
  let config = { enabled: true, inCall: false, bindings: [] };
  const registeredMap = new Map();
  const registeredBySlotMap = new Map();
  const globalRegistered = new Set();
  let registeredBySlot = {};
  let conflicts = {};
  let lastTriggerAt = -Infinity;

  function unregisterAll() {
    watcher?.stop?.();
    for (const acc of globalRegistered) {
      try {
        globalShortcut?.unregister?.(acc);
      } catch {}
    }
    globalRegistered.clear();
    registeredMap.clear();
    registeredBySlotMap.clear();
    registeredBySlot = {};
  }

  function getSnapshot() {
    return {
      active: !disposed && config.enabled && config.inCall && registeredMap.size > 0,
      registered: { ...registeredBySlot },
      conflicts: { ...conflicts },
    };
  }

  function handleTrigger(slot, fileId, accelerator) {
    if (disposed || !config.enabled || !config.inCall) return;
    const current = registeredMap.get(accelerator);
    if (!current || current.slot !== slot || current.fileId !== fileId) return;
    const currentTime = Number(now());
    if (currentTime - lastTriggerAt < cooldownMs) return;
    lastTriggerAt = currentTime;
    try {
      onTrigger?.({ slot, fileId, accelerator });
    } catch {}
  }

  function configure(payload) {
    if (disposed) return getSnapshot();
    unregisterAll();
    conflicts = {};

    const raw = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
    config = normalizeSoundboardShortcutConfig(raw);

    // Record validation conflicts for raw bindings with valid slot+fileId but invalid accelerator.
    if (config.enabled && Array.isArray(raw.bindings)) {
      for (const entry of raw.bindings) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const slot = Number(entry.slot);
        if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) continue;
        if (!readValidFileId(entry.fileId)) continue;
        if (typeof entry.accelerator !== 'string' || !entry.accelerator.trim()) continue;
        try {
          validateShortcutAccelerator(entry.accelerator);
        } catch (error) {
          registeredBySlot[slot] = false;
          conflicts[slot] = error instanceof Error ? error.message : 'Atalho inválido.';
        }
      }
    }

    if (!config.enabled || !config.inCall) {
      for (const binding of config.bindings) {
        registeredBySlot[binding.slot] = false;
      }
      return getSnapshot();
    }

    const seenAccelerators = new Set();
    const validBindings = [];
    for (const binding of config.bindings) {
      const { slot, accelerator } = binding;
      if (seenAccelerators.has(accelerator)) {
        registeredBySlot[slot] = false;
        conflicts[slot] = 'Atalho já usado em outro slot do Soundboard.';
        continue;
      }
      seenAccelerators.add(accelerator);

      let reserved = false;
      try {
        reserved = Boolean(isShortcutReserved?.(accelerator));
      } catch {}
      if (reserved) {
        registeredBySlot[slot] = false;
        conflicts[slot] = 'Atalho já reservado por outro recurso do app.';
        continue;
      }

      validBindings.push(binding);
    }

    if (validBindings.length === 0) {
      return getSnapshot();
    }

    if (watcher?.isAvailable?.()) {
      const nativeEntries = [];
      for (const binding of validBindings) {
        const spec = acceleratorToNativeSpec(binding.accelerator);
        if (spec) {
          nativeEntries.push({
            slot: binding.slot,
            modMask: spec.modMask,
            vk: spec.vk,
            binding,
          });
        }
      }

      if (nativeEntries.length > 0) {
        const started = watcher.start(
          nativeEntries.map(({ slot, modMask, vk }) => ({ slot, modMask, vk })),
          (slot) => {
            const entry = registeredBySlotMap.get(slot);
            if (entry) handleTrigger(entry.slot, entry.fileId, entry.accelerator);
          },
        );
        if (started) {
          for (const { binding } of nativeEntries) {
            registeredMap.set(binding.accelerator, {
              slot: binding.slot,
              fileId: binding.fileId,
            });
            registeredBySlotMap.set(binding.slot, binding);
            registeredBySlot[binding.slot] = true;
          }
          return getSnapshot();
        }
      }
    }

    if (!globalShortcut?.register) {
      for (const binding of validBindings) {
        registeredBySlot[binding.slot] = false;
      }
      return getSnapshot();
    }

    for (const binding of validBindings) {
      const { slot, accelerator, fileId } = binding;
      const electronAcc = toElectronAccelerator(accelerator);
      try {
        const ok = Boolean(
          globalShortcut.register(electronAcc, () => handleTrigger(slot, fileId, accelerator)),
        );
        if (ok) {
          globalRegistered.add(electronAcc);
          registeredMap.set(accelerator, { slot, fileId });
          registeredBySlotMap.set(slot, binding);
          registeredBySlot[slot] = true;
        } else {
          registeredBySlot[slot] = false;
          conflicts[slot] = 'Atalho ocupado por outro aplicativo no Windows.';
        }
      } catch {
        registeredBySlot[slot] = false;
        conflicts[slot] = 'Não foi possível registrar esse atalho global.';
      }
    }

    return getSnapshot();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unregisterAll();
    watcher?.dispose?.();
    conflicts = {};
  }

  return {
    configure,
    dispose,
    getSnapshot,
    getRegisteredAccelerators: () => [...registeredMap.keys()],
  };
}

module.exports = {
  MAX_SLOTS,
  acceleratorToNativeSpec,
  createNativeHotkeysWatcher,
  createSoundboardShortcuts,
  normalizeSoundboardShortcutConfig,
  validateShortcutAccelerator,
};
