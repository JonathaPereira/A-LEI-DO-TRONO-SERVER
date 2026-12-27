'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const {
  acceleratorToNativeSpec,
  createSoundboardShortcuts,
  normalizeSoundboardShortcutConfig,
  validateShortcutAccelerator,
} = require('../electron/soundboard-shortcuts.cjs');
const {
  createSoundboardShortcutsController,
  formatAcceleratorLabel,
  keyboardEventToAccelerator,
} = require('../src/lib/soundboard/shortcuts.ts');

const tick = () => new Promise((resolve) => setImmediate(resolve));

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function createFakeGlobalShortcut({ blocked = new Set() } = {}) {
  const registered = new Map();
  const events = [];
  return {
    registered,
    events,
    register(acc, cb) {
      events.push({ type: 'register', acc });
      if (blocked.has(acc) || registered.has(acc)) return false;
      registered.set(acc, cb);
      return true;
    },
    unregister(acc) {
      events.push({ type: 'unregister', acc });
      registered.delete(acc);
    },
    trigger(acc) {
      const cb = registered.get(acc);
      if (cb) cb();
    },
  };
}

function createEventTargetMock() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of [...(listeners.get(type) || [])]) fn(event);
    },
  };
}

test('electron validateShortcutAccelerator allows any key (with or without modifiers) and rejects malformed/Alt+F4', () => {
  assert.equal(validateShortcutAccelerator('Control+Alt+1'), 'Control+Alt+1');
  assert.equal(validateShortcutAccelerator('Alt+Control+6'), 'Control+Alt+6');
  assert.equal(validateShortcutAccelerator('Control+Shift+F5'), 'Control+Shift+F5');
  assert.equal(validateShortcutAccelerator('Shift+A'), 'Shift+A');
  assert.equal(validateShortcutAccelerator('Super+9'), 'Super+9');
  assert.equal(validateShortcutAccelerator('num0'), 'num0');
  assert.equal(validateShortcutAccelerator('num1'), 'num1');
  assert.equal(validateShortcutAccelerator('numadd'), 'numadd');
  assert.equal(validateShortcutAccelerator('Control+num9'), 'Control+num9');
  assert.equal(validateShortcutAccelerator('A'), 'A');
  assert.equal(validateShortcutAccelerator('w'), 'W');
  assert.equal(validateShortcutAccelerator('1'), '1');
  assert.equal(validateShortcutAccelerator('0'), '0');
  assert.equal(validateShortcutAccelerator('Space'), 'Space');
  assert.equal(validateShortcutAccelerator('Control+Space'), 'Control+Space');
  assert.equal(validateShortcutAccelerator('F5'), 'F5');
  assert.equal(validateShortcutAccelerator('F13'), 'F13');
  assert.equal(validateShortcutAccelerator('Insert'), 'Insert');
  assert.equal(validateShortcutAccelerator('ArrowUp'), 'Up');
  assert.equal(validateShortcutAccelerator('Minus'), 'Minus');
  assert.equal(validateShortcutAccelerator('['), 'BracketLeft');
  assert.equal(validateShortcutAccelerator('IntlBackslash'), 'IntlBackslash');
  assert.equal(validateShortcutAccelerator('IntlRo'), 'IntlRo');

  for (const invalid of [
    '',
    'Alt+F4',
    'Control+',
    '+1',
    'Unknown+1',
    'NotARealKey',
  ]) {
    assert.throws(
      () => validateShortcutAccelerator(invalid),
      /atalho|tecla|reservado/i,
    );
  }
});

test('electron normalizeSoundboardShortcutConfig sanitizes malformed payloads and keeps free valid keys', () => {
  assert.deepEqual(normalizeSoundboardShortcutConfig(null), {
    enabled: true,
    inCall: false,
    bindings: [],
  });

  const normalized = normalizeSoundboardShortcutConfig({
    enabled: true,
    inCall: true,
    bindings: [
      { slot: 0, accelerator: 'Control+Alt+1', fileId: 'sound-0' },
      { slot: 1, accelerator: 'Space', fileId: 'sound-1' },
      { slot: 2, accelerator: 'Alt+Control+2', fileId: 'sound-2' },
      { slot: 3, accelerator: 'num3', fileId: 'sound-3' },
      { slot: 4, accelerator: 'Control+Alt+4', fileId: '' },
      { slot: 5, accelerator: 'Alt+F4', fileId: 'sound-5' },
      { slot: 7, accelerator: 'Control+Alt+6', fileId: 'sound-7' },
    ],
  });

  assert.deepEqual(normalized, {
    enabled: true,
    inCall: true,
    bindings: [
      { slot: 1, accelerator: 'Space', fileId: 'sound-1' },
      { slot: 2, accelerator: 'Control+Alt+2', fileId: 'sound-2' },
      { slot: 3, accelerator: 'num3', fileId: 'sound-3' },
    ],
  });
});

test('electron soundboard shortcuts only register when enabled && inCall and unregister on leave/disable/dispose', () => {
  const gs = createFakeGlobalShortcut();
  const triggers = [];
  let clock = 1000;
  const manager = createSoundboardShortcuts({
    globalShortcut: gs,
    onTrigger: (evt) => triggers.push(evt),
    now: () => clock,
  });

  // Not in call -> nothing registered
  let status = manager.configure({
    enabled: true,
    inCall: false,
    bindings: [
      { slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' },
      { slot: 2, accelerator: 'num1', fileId: 'sound-2' },
    ],
  });
  assert.equal(status.active, false);
  assert.equal(gs.registered.size, 0);

  // Enter call -> both registered
  status = manager.configure({
    enabled: true,
    inCall: true,
    bindings: [
      { slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' },
      { slot: 2, accelerator: 'num1', fileId: 'sound-2' },
    ],
  });
  assert.equal(status.active, true);
  assert.equal(status.registered[1], true);
  assert.equal(status.registered[2], true);
  assert.deepEqual(status.conflicts, {});
  assert.equal(gs.registered.size, 2);

  // Trigger with 500ms cooldown enforcement
  gs.trigger('Control+Alt+1');
  assert.equal(triggers.length, 1);
  assert.deepEqual(triggers[0], { slot: 1, fileId: 'sound-1', accelerator: 'Control+Alt+1' });

  clock += 200;
  gs.trigger('Control+Alt+1');
  gs.trigger('num1');
  assert.equal(triggers.length, 1, 'triggers within 500ms cooldown must be ignored');

  clock += 300; // total +500ms
  gs.trigger('num1');
  assert.equal(triggers.length, 2);
  assert.deepEqual(triggers[1], { slot: 2, fileId: 'sound-2', accelerator: 'num1' });

  // Disable -> immediately unregisters all
  status = manager.configure({
    enabled: false,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, false);
  assert.equal(gs.registered.size, 0);

  // Re-enable in call, then leave call -> unregisters all
  manager.configure({
    enabled: true,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(gs.registered.size, 1);

  status = manager.configure({
    enabled: true,
    inCall: false,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, false);
  assert.equal(gs.registered.size, 0);

  // Re-enable in call, then dispose -> unregisters all
  manager.configure({
    enabled: true,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(gs.registered.size, 1);
  manager.dispose();
  assert.equal(gs.registered.size, 0);
  assert.equal(manager.getSnapshot().active, false);
});

test('electron soundboard shortcuts detects OS conflicts, reserved shortcuts, duplicates and allows bare keys', () => {
  const gs = createFakeGlobalShortcut({ blocked: new Set(['Control+Alt+2']) });
  const manager = createSoundboardShortcuts({
    globalShortcut: gs,
    isShortcutReserved: (acc) => acc === 'Control+Shift+O',
  });

  const status = manager.configure({
    enabled: true,
    inCall: true,
    bindings: [
      { slot: 1, accelerator: 'Control+Shift+O', fileId: 'sound-1' },
      { slot: 2, accelerator: 'Control+Alt+2', fileId: 'sound-2' },
      { slot: 3, accelerator: 'A', fileId: 'sound-3' },
      { slot: 4, accelerator: 'Alt+F4', fileId: 'sound-4' },
      { slot: 5, accelerator: 'Space', fileId: 'sound-5' },
      { slot: 6, accelerator: 'BracketLeft', fileId: 'sound-6' },
    ],
  });

  assert.equal(status.active, true);
  assert.equal(status.registered[1], false);
  assert.equal(status.registered[2], false);
  assert.equal(status.registered[3], true);
  assert.equal(status.registered[4], false);
  assert.equal(status.registered[5], true);
  assert.equal(status.registered[6], true);

  assert.ok(status.conflicts[1], 'reserved shortcut must report conflict');
  assert.ok(status.conflicts[2], 'OS-occupied shortcut must report conflict');
  assert.equal(status.conflicts[3], undefined, 'bare letter must be allowed');
  assert.ok(status.conflicts[4], 'Alt+F4 must report conflict');
  assert.equal(status.conflicts[5], undefined, 'Space must be allowed');
  assert.equal(status.conflicts[6], undefined, 'BracketLeft must be allowed');
  assert.deepEqual([...gs.registered.keys()], ['A', 'Space', '[']);

  manager.dispose();
});

test('renderer keyboardEventToAccelerator allows any key (bare or combo) and rejects Alt+F4', () => {
  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'Digit1',
      key: '1',
      ctrlKey: true,
      altKey: true,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: 'Control+Alt+1', label: 'Ctrl+Alt+1' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'Numpad1',
      key: '1',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: 'num1', label: 'Num 1' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'F5',
      key: 'F5',
      ctrlKey: true,
      altKey: false,
      shiftKey: true,
      metaKey: false,
    }),
    { ok: true, accelerator: 'Control+Shift+F5', label: 'Ctrl+Shift+F5' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'KeyA',
      key: 'a',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: 'A', label: 'A' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'Digit1',
      key: '1',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: '1', label: '1' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'Space',
      key: ' ',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: 'Space', label: 'Espaço' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'F5',
      key: 'F5',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: 'F5', label: 'F5' },
  );

  assert.deepEqual(
    keyboardEventToAccelerator({
      code: 'BracketLeft',
      key: '´',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    { ok: true, accelerator: 'BracketLeft', label: '[' },
  );

  assert.equal(formatAcceleratorLabel('Control+Alt+6'), 'Ctrl+Alt+6');
  assert.equal(formatAcceleratorLabel('num4'), 'Num 4');
  assert.equal(formatAcceleratorLabel('Space'), 'Espaço');
  assert.equal(formatAcceleratorLabel('Control+Up'), 'Ctrl+↑');

  const blocked = keyboardEventToAccelerator({
    code: 'F4',
    key: 'F4',
    ctrlKey: false,
    altKey: true,
    shiftKey: false,
    metaKey: false,
  });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.error.length > 0);
});

test('renderer shortcuts controller provides 6 defaults, per-account persistence and safe malformed JSON recovery', () => {
  const storage = createMemoryStorage({
    'mnSoundboardShortcuts:acc-broken': '{not valid json',
  });

  const ctrl = createSoundboardShortcutsController({
    storage,
    accountId: 'acc-1',
  });

  const initial = ctrl.getSnapshot();
  assert.equal(initial.enabled, true);
  assert.equal(initial.slots.length, 6);
  assert.deepEqual(
    initial.slots.map((s) => [s.slot, s.accelerator, s.label, s.fileId]),
    [
      [1, 'Control+Alt+1', 'Ctrl+Alt+1', null],
      [2, 'Control+Alt+2', 'Ctrl+Alt+2', null],
      [3, 'Control+Alt+3', 'Ctrl+Alt+3', null],
      [4, 'Control+Alt+4', 'Ctrl+Alt+4', null],
      [5, 'Control+Alt+5', 'Ctrl+Alt+5', null],
      [6, 'Control+Alt+6', 'Ctrl+Alt+6', null],
    ],
  );

  ctrl.setSlotSound(1, 'sound-a');
  ctrl.setSlotAccelerator(2, 'num2');
  ctrl.setEnabled(false);

  // Switch to second account -> clean defaults
  ctrl.setAccount('acc-2');
  assert.equal(ctrl.getSnapshot().enabled, true);
  assert.equal(ctrl.getSnapshot().slots[0].fileId, null);
  assert.equal(ctrl.getSnapshot().slots[1].accelerator, 'Control+Alt+2');

  // Switch to broken JSON account -> recovers safely to defaults
  ctrl.setAccount('acc-broken');
  assert.equal(ctrl.getSnapshot().slots.length, 6);
  assert.equal(ctrl.getSnapshot().enabled, true);

  // Switch back to acc-1 -> restored from storage
  ctrl.setAccount('acc-1');
  assert.equal(ctrl.getSnapshot().enabled, false);
  assert.equal(ctrl.getSnapshot().slots[0].fileId, 'sound-a');
  assert.equal(ctrl.getSnapshot().slots[1].accelerator, 'num2');

  // Reset defaults restores accelerators and enabled, keeps/clears cleanly
  ctrl.resetDefaults();
  assert.equal(ctrl.getSnapshot().enabled, true);
  assert.equal(ctrl.getSnapshot().slots[1].accelerator, 'Control+Alt+2');

  ctrl.dispose();
});

test('renderer shortcuts controller prunes orphaned fileIds only after catalog loads', () => {
  const storage = createMemoryStorage();
  const ctrl = createSoundboardShortcutsController({
    storage,
    accountId: 'acc-1',
  });

  ctrl.setSlotSound(1, 'sound-keep');
  ctrl.setSlotSound(2, 'sound-gone');

  // Before catalog has loaded -> MUST NOT prune
  ctrl.syncCatalog([], false);
  assert.equal(ctrl.getSnapshot().slots[0].fileId, 'sound-keep');
  assert.equal(ctrl.getSnapshot().slots[1].fileId, 'sound-gone');

  // Once catalog loads -> orphaned sound-gone is pruned, sound-keep remains
  ctrl.syncCatalog(['sound-keep'], true);
  assert.equal(ctrl.getSnapshot().slots[0].fileId, 'sound-keep');
  assert.equal(ctrl.getSnapshot().slots[1].fileId, null);

  // Persisted to storage
  const persisted = JSON.parse(storage.getItem('mnSoundboardShortcuts:acc-1'));
  assert.equal(persisted.slots[0].fileId, 'sound-keep');
  assert.equal(persisted.slots[1].fileId, null);

  ctrl.dispose();
});

test('renderer shortcuts controller detects conflicts between slots and supports key capture', () => {
  const storage = createMemoryStorage();
  const ctrl = createSoundboardShortcutsController({
    storage,
    accountId: 'acc-1',
  });

  ctrl.startCapture(2);
  assert.equal(ctrl.getSnapshot().capturingSlot, 2);

  // Pure modifier press stays in capture mode without error
  const pending = ctrl.captureKeyEvent({
    code: 'ControlLeft',
    key: 'Control',
    ctrlKey: true,
    altKey: false,
    shiftKey: false,
    metaKey: false,
  });
  assert.equal(pending.pending, true);
  assert.equal(ctrl.getSnapshot().capturingSlot, 2);

  // Alt+F4 rejected with error, stays capturing
  const invalid = ctrl.captureKeyEvent({
    code: 'F4',
    key: 'F4',
    ctrlKey: false,
    altKey: true,
    shiftKey: false,
    metaKey: false,
  });
  assert.equal(invalid.ok, false);
  assert.ok(ctrl.getSnapshot().error.length > 0);
  assert.equal(ctrl.getSnapshot().capturingSlot, 2);

  // Bare key capture succeeds freely
  const bareCapture = ctrl.captureKeyEvent({
    code: 'KeyW',
    key: 'w',
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
  });
  assert.equal(bareCapture.ok, true);
  assert.equal(ctrl.getSnapshot().slots[1].accelerator, 'W');
  assert.equal(ctrl.getSnapshot().capturingSlot, null);

  // Duplicate accelerator with slot 1 -> succeeds and flags conflict on both slots
  ctrl.startCapture(2);
  const duplicate = ctrl.captureKeyEvent({
    code: 'Digit1',
    key: '1',
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
    metaKey: false,
  });
  assert.equal(duplicate.ok, true);
  assert.equal(ctrl.getSnapshot().capturingSlot, null);
  assert.ok(ctrl.getSnapshot().slots[0].conflict.length > 0);
  assert.ok(ctrl.getSnapshot().slots[1].conflict.length > 0);

  // Changing slot 2 to num2 resolves both conflicts
  ctrl.setSlotAccelerator(2, 'num2');
  assert.equal(ctrl.getSnapshot().slots[0].conflict, '');
  assert.equal(ctrl.getSnapshot().slots[1].conflict, '');

  ctrl.dispose();
});

test('renderer web keydown fallback triggers in call, respects inputs and 500ms cooldown', () => {
  const storage = createMemoryStorage();
  const target = createEventTargetMock();
  const triggers = [];
  let clock = 5000;

  const ctrl = createSoundboardShortcutsController({
    storage,
    accountId: 'acc-1',
    eventTarget: target,
    now: () => clock,
    onTrigger: (evt) => triggers.push(evt),
  });

  ctrl.setSlotSound(1, 'sound-horn');

  const makeKeyEvent = (overrides = {}) => ({
    code: 'Digit1',
    key: '1',
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
    metaKey: false,
    repeat: false,
    defaultPrevented: false,
    target: { tagName: 'BODY', isContentEditable: false },
    preventDefault() {
      this.defaultPrevented = true;
    },
    ...overrides,
  });

  // Not in call -> ignored
  target.dispatch('keydown', makeKeyEvent());
  assert.equal(triggers.length, 0);

  // Join call -> triggers
  ctrl.setCallState(true);
  const firstEvent = makeKeyEvent();
  target.dispatch('keydown', firstEvent);
  assert.equal(triggers.length, 1);
  assert.equal(firstEvent.defaultPrevented, true);
  assert.deepEqual(triggers[0], {
    slot: 1,
    fileId: 'sound-horn',
    accelerator: 'Control+Alt+1',
    source: 'web',
  });

  // Cooldown blocks trigger within 500ms
  clock += 250;
  target.dispatch('keydown', makeKeyEvent());
  assert.equal(triggers.length, 1);

  // After 500ms, editable inputs MUST be ignored
  clock += 300;
  for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
    target.dispatch(
      'keydown',
      makeKeyEvent({ target: { tagName: tag, isContentEditable: false } }),
    );
  }
  target.dispatch('keydown', makeKeyEvent({ target: { tagName: 'DIV', isContentEditable: true } }));
  assert.equal(triggers.length, 1);

  // Non-editable target triggers again
  target.dispatch('keydown', makeKeyEvent());
  assert.equal(triggers.length, 2);

  // Disabled -> ignored
  clock += 600;
  ctrl.setEnabled(false);
  target.dispatch('keydown', makeKeyEvent());
  assert.equal(triggers.length, 2);

  ctrl.dispose();
});

test('renderer desktop bridge syncs state, receives conflicts/triggers, and listens for open event', async () => {
  const storage = createMemoryStorage();
  const target = createEventTargetMock();
  const configures = [];
  const triggers = [];
  let desktopTriggerListener = null;
  let openRequests = 0;

  const desktopBridge = {
    async configure(payload) {
      configures.push(payload);
      return {
        active: payload.enabled && payload.inCall && payload.bindings.length > 0,
        registered: Object.fromEntries(payload.bindings.map((b) => [b.slot, b.slot !== 2])),
        conflicts: payload.bindings.some((b) => b.slot === 2)
          ? { 2: 'Atalho ocupado no Windows.' }
          : {},
      };
    },
    onTrigger(listener) {
      desktopTriggerListener = listener;
      return () => {
        desktopTriggerListener = null;
      };
    },
  };

  const ctrl = createSoundboardShortcutsController({
    storage,
    accountId: 'acc-1',
    eventTarget: target,
    desktopBridge,
    onTrigger: (evt) => triggers.push(evt),
    onOpenRequest: () => {
      openRequests++;
    },
  });

  await tick();
  assert.equal(ctrl.getSnapshot().isDesktop, true);

  ctrl.setSlotSound(1, 'sound-1');
  ctrl.setSlotSound(2, 'sound-2');
  ctrl.setCallState(true);
  await tick();

  const last = configures.at(-1);
  assert.equal(last.enabled, true);
  assert.equal(last.inCall, true);
  assert.deepEqual(last.bindings, [
    { slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' },
    { slot: 2, accelerator: 'Control+Alt+2', fileId: 'sound-2' },
  ]);

  assert.equal(ctrl.getSnapshot().active, true);
  assert.equal(ctrl.getSnapshot().slots[0].registered, true);
  assert.equal(ctrl.getSnapshot().slots[1].registered, false);
  assert.equal(ctrl.getSnapshot().slots[1].conflict, 'Atalho ocupado no Windows.');

  // Desktop fires shortcut -> triggers onTrigger
  desktopTriggerListener({ slot: 1, fileId: 'sound-1', accelerator: 'Control+Alt+1' });
  assert.equal(triggers.length, 1);
  assert.deepEqual(triggers[0], {
    slot: 1,
    fileId: 'sound-1',
    accelerator: 'Control+Alt+1',
    source: 'desktop',
  });

  // Web keydown should NOT duplicate trigger when desktopBridge is present
  target.dispatch('keydown', {
    code: 'Digit1',
    key: '1',
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
    metaKey: false,
    target: { tagName: 'BODY', isContentEditable: false },
    preventDefault() {},
  });
  assert.equal(triggers.length, 1);

  // Release notes open event
  target.dispatch('trono:open-soundboard-shortcuts', {});
  assert.equal(openRequests, 1);

  // Dispose unregisters desktop shortcuts and removes listeners
  ctrl.dispose();
  assert.equal(desktopTriggerListener, null);
  assert.deepEqual(configures.at(-1), { enabled: false, inCall: false, bindings: [] });
  target.dispatch('trono:open-soundboard-shortcuts', {});
  assert.equal(openRequests, 1);
});

test('renderer desktop bridge ignores stale out-of-order configure responses', async () => {
  const storage = createMemoryStorage();
  const pending = [];
  const desktopBridge = {
    configure(payload) {
      return new Promise((resolve) => {
        pending.push({ payload, resolve });
      });
    },
    onTrigger() {
      return () => {};
    },
  };

  const ctrl = createSoundboardShortcutsController({
    storage,
    accountId: 'acc-1',
    desktopBridge,
  });

  ctrl.setSlotSound(1, 'sound-1');
  ctrl.setCallState(true);
  assert.ok(pending.length >= 2);

  const stale = pending[0];
  const latest = pending.at(-1);

  latest.resolve({
    active: true,
    registered: { 1: true },
    conflicts: {},
  });
  await tick();
  assert.equal(ctrl.getSnapshot().active, true);
  assert.equal(ctrl.getSnapshot().slots[0].conflict, '');

  // Stale earlier call resolves later with an error -> MUST be ignored
  stale.resolve({
    active: false,
    registered: { 1: false },
    conflicts: { 1: 'Conflito antigo.' },
  });
  await tick();
  assert.equal(ctrl.getSnapshot().active, true);
  assert.equal(ctrl.getSnapshot().slots[0].conflict, '');

  ctrl.dispose();
});

function createFakeChildProcess() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stdinWrites = [];
  child.stdinEnded = false;
  child.killed = false;
  child.stdin = {
    write(data) {
      child.stdinWrites.push(String(data));
    },
    end() {
      child.stdinEnded = true;
    },
  };
  child.kill = () => {
    child.killed = true;
  };
  return child;
}

test('electron acceleratorToNativeSpec maps modifiers and Win32 virtual keys accurately', () => {
  assert.deepEqual(acceleratorToNativeSpec('Control+Alt+1'), { modMask: 3, vk: 0x31 });
  assert.deepEqual(acceleratorToNativeSpec('Alt+Control+6'), { modMask: 3, vk: 0x36 });
  assert.deepEqual(acceleratorToNativeSpec('Shift+A'), { modMask: 4, vk: 0x41 });
  assert.deepEqual(acceleratorToNativeSpec('Super+Z'), { modMask: 8, vk: 0x5a });
  assert.deepEqual(acceleratorToNativeSpec('Control+Alt+Shift+Super+0'), { modMask: 15, vk: 0x30 });

  for (let i = 0; i <= 9; i++) {
    assert.deepEqual(acceleratorToNativeSpec('num' + i), { modMask: 0, vk: 0x60 + i });
  }
  for (let i = 1; i <= 24; i++) {
    assert.deepEqual(acceleratorToNativeSpec('Control+F' + i), { modMask: 1, vk: 0x6f + i });
  }
  assert.deepEqual(acceleratorToNativeSpec('Shift+F2'), { modMask: 4, vk: 0x71 });
  assert.deepEqual(acceleratorToNativeSpec('A'), { modMask: 0, vk: 0x41 });
  assert.deepEqual(acceleratorToNativeSpec('1'), { modMask: 0, vk: 0x31 });
  assert.deepEqual(acceleratorToNativeSpec('Space'), { modMask: 0, vk: 0x20 });
  assert.deepEqual(acceleratorToNativeSpec('F5'), { modMask: 0, vk: 0x74 });
  assert.deepEqual(acceleratorToNativeSpec('numadd'), { modMask: 0, vk: 0x6b });
  assert.deepEqual(acceleratorToNativeSpec('Insert'), { modMask: 0, vk: 0x2d });
  assert.deepEqual(acceleratorToNativeSpec('BracketLeft'), { modMask: 0, vk: 0xdb });
  assert.deepEqual(acceleratorToNativeSpec('IntlBackslash'), { modMask: 0, vk: 0xe2 });
  assert.deepEqual(acceleratorToNativeSpec('IntlRo'), { modMask: 0, vk: 0xc1 });

  for (const invalid of ['', 'Alt+F4', 'NotAKey']) {
    assert.equal(acceleratorToNativeSpec(invalid), null);
  }
});

test('electron native --hotkeys-watch spawns only when enabled && inCall && bindings > 0, parses TRIGGER, enforces cooldown and cleans up', () => {
  const gs = createFakeGlobalShortcut();
  const triggers = [];
  const spawns = [];
  let clock = 2000;

  const manager = createSoundboardShortcuts({
    globalShortcut: gs,
    nativeExecutable: 'C:\\app\\MN-Application-Audio.exe',
    platform: 'win32',
    existsSync: () => true,
    spawn: (exe, args, opts) => {
      const child = createFakeChildProcess();
      spawns.push({ exe, args, opts, child });
      return child;
    },
    onTrigger: (evt) => triggers.push(evt),
    now: () => clock,
  });

  // Not in call -> does not spawn
  let status = manager.configure({
    enabled: true,
    inCall: false,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, false);
  assert.equal(spawns.length, 0);
  assert.equal(gs.registered.size, 0);

  // Disabled -> does not spawn
  status = manager.configure({
    enabled: false,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, false);
  assert.equal(spawns.length, 0);

  // Empty bindings -> does not spawn
  status = manager.configure({
    enabled: true,
    inCall: true,
    bindings: [],
  });
  assert.equal(status.active, false);
  assert.equal(spawns.length, 0);

  // Active in call with valid bindings -> spawns native watcher, does NOT use globalShortcut
  status = manager.configure({
    enabled: true,
    inCall: true,
    bindings: [
      { slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' },
      { slot: 2, accelerator: 'num1', fileId: 'sound-2' },
    ],
  });
  assert.equal(status.active, true);
  assert.equal(status.registered[1], true);
  assert.equal(status.registered[2], true);
  assert.deepEqual(status.conflicts, {});
  assert.equal(gs.registered.size, 0);
  assert.equal(spawns.length, 1);
  assert.equal(spawns[0].exe, 'C:\\app\\MN-Application-Audio.exe');
  assert.deepEqual(spawns[0].args, ['--hotkeys-watch', '1:3:49,2:0:97']);

  // Parse READY + TRIGGER 1 with CRLF
  spawns[0].child.stdout.emit('data', 'READY\r\nTRIGGER 1\r\n');
  assert.equal(triggers.length, 1);
  assert.deepEqual(triggers[0], { slot: 1, fileId: 'sound-1', accelerator: 'Control+Alt+1' });

  // Cooldown blocks trigger within 500ms
  clock += 250;
  spawns[0].child.stdout.emit('data', 'TRIGGER 2\n');
  assert.equal(triggers.length, 1);

  // Chunked TRIGGER after cooldown succeeds
  clock += 300;
  spawns[0].child.stdout.emit('data', 'TRIG');
  spawns[0].child.stdout.emit('data', 'GER 2\n');
  assert.equal(triggers.length, 2);
  assert.deepEqual(triggers[1], { slot: 2, fileId: 'sound-2', accelerator: 'num1' });

  // Leaving call stops child with 'q' and kill()
  status = manager.configure({
    enabled: true,
    inCall: false,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, false);
  assert.deepEqual(spawns[0].child.stdinWrites, ['q']);
  assert.equal(spawns[0].child.killed, true);

  // Re-enter call -> spawns new child; dispose() kills it
  manager.configure({
    enabled: true,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(spawns.length, 2);
  manager.dispose();
  assert.deepEqual(spawns[1].child.stdinWrites, ['q']);
  assert.equal(spawns[1].child.killed, true);
  assert.equal(manager.getSnapshot().active, false);
});

test('electron native watcher falls back gracefully to globalShortcut when unavailable or spawn throws', () => {
  // 1) Unavailable helper (non-win32 or missing binary) -> uses globalShortcut
  const gsUnavailable = createFakeGlobalShortcut();
  const managerUnavailable = createSoundboardShortcuts({
    globalShortcut: gsUnavailable,
    nativeExecutable: 'C:\\app\\MN-Application-Audio.exe',
    platform: 'win32',
    existsSync: () => false,
  });
  let status = managerUnavailable.configure({
    enabled: true,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, true);
  assert.equal(status.registered[1], true);
  assert.equal(gsUnavailable.registered.size, 1);
  managerUnavailable.dispose();

  // 2) spawn throws -> gracefully falls back to globalShortcut
  const gsFallback = createFakeGlobalShortcut();
  const triggers = [];
  const managerFallback = createSoundboardShortcuts({
    globalShortcut: gsFallback,
    nativeExecutable: 'C:\\app\\MN-Application-Audio.exe',
    platform: 'win32',
    existsSync: () => true,
    spawn: () => {
      throw new Error('spawn ENOENT');
    },
    onTrigger: (evt) => triggers.push(evt),
  });
  status = managerFallback.configure({
    enabled: true,
    inCall: true,
    bindings: [{ slot: 1, accelerator: 'Control+Alt+1', fileId: 'sound-1' }],
  });
  assert.equal(status.active, true);
  assert.equal(status.registered[1], true);
  assert.equal(gsFallback.registered.size, 1);
  gsFallback.trigger('Control+Alt+1');
  assert.equal(triggers.length, 1);
  assert.deepEqual(triggers[0], { slot: 1, fileId: 'sound-1', accelerator: 'Control+Alt+1' });
  managerFallback.dispose();
});
