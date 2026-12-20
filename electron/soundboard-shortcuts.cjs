'use strict';

const MAX_SLOTS = 6;
const DEFAULT_COOLDOWN_MS = 500;
const CANONICAL_MODIFIERS = ['Control', 'Alt', 'Shift', 'Super'];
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
const FUNCTION_KEY = /^F([1-9]|1[0-2])$/;
const NUMPAD_KEY = /^num[0-9]$/;
const FILE_ID_PATTERN = /^[^\s\0-\x1f]{1,128}$/;

function validateShortcutAccelerator(value) {
  if (typeof value !== 'string') throw Error('Atalho inválido.');
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 48) throw Error('Atalho inválido.');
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
  if (/^space$/i.test(rawKey)) {
    throw Error('A barra de espaço não pode ser usada como atalho do Soundboard.');
  } else if (/^num[0-9]$/i.test(rawKey)) {
    normalizedKey = rawKey.toLowerCase();
  } else if (/^[a-z]$/i.test(rawKey)) {
    normalizedKey = rawKey.toUpperCase();
  } else if (DIGIT_KEY.test(rawKey)) {
    normalizedKey = rawKey;
  } else if (/^f([1-9]|1[0-2])$/i.test(rawKey)) {
    normalizedKey = rawKey.toUpperCase();
  } else {
    throw Error('Atalho inválido. Use Ctrl/Alt/Shift + tecla ou Numpad (0-9).');
  }

  const isNumpad = NUMPAD_KEY.test(normalizedKey);
  if (!isNumpad && seenModifiers.size === 0) {
    throw Error(
      'Use ao menos uma tecla modificadora (Ctrl, Alt, Shift ou Win) ou uma tecla do Numpad.',
    );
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
  if (
    !isNumpad &&
    !LETTER_KEY.test(normalizedKey) &&
    !DIGIT_KEY.test(normalizedKey) &&
    !FUNCTION_KEY.test(normalizedKey)
  ) {
    throw Error('Atalho inválido.');
  }

  const orderedModifiers = CANONICAL_MODIFIERS.filter((mod) => seenModifiers.has(mod));
  return [...orderedModifiers, normalizedKey].join('+');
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
  globalShortcut,
  onTrigger,
  isShortcutReserved,
  now = () => Date.now(),
  cooldownMs = DEFAULT_COOLDOWN_MS,
} = {}) {
  let disposed = false;
  let config = { enabled: true, inCall: false, bindings: [] };
  const registeredMap = new Map();
  let registeredBySlot = {};
  let conflicts = {};
  let lastTriggerAt = -Infinity;

  function unregisterAll() {
    for (const acc of registeredMap.keys()) {
      try {
        globalShortcut?.unregister?.(acc);
      } catch {}
    }
    registeredMap.clear();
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

    if (!config.enabled || !config.inCall || !globalShortcut?.register) {
      for (const binding of config.bindings) {
        registeredBySlot[binding.slot] = false;
      }
      return getSnapshot();
    }

    const seenAccelerators = new Set();
    for (const binding of config.bindings) {
      const { slot, accelerator, fileId } = binding;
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

      try {
        const ok = Boolean(
          globalShortcut.register(accelerator, () => handleTrigger(slot, fileId, accelerator)),
        );
        if (ok) {
          registeredMap.set(accelerator, { slot, fileId });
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
  createSoundboardShortcuts,
  normalizeSoundboardShortcutConfig,
  validateShortcutAccelerator,
};
