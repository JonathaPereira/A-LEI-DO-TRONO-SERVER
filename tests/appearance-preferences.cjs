'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const modulePromise = import('../src/lib/profiles/appearance.ts');
async function setup(t) {
  const { createAppearancePreferences } = await modulePromise;
  const saved = new Map(), inline = new Map(), events = new EventTarget(), applied = [];
  let account = 'a', ready, blocked = false;
  const authReady = new Promise(resolve => ready = resolve);
  const client = createAppearancePreferences({
    storage: {
      getItem: key => { if (blocked) throw Error('blocked'); return saved.get(key) ?? null; },
      setItem: (key, value) => { if (blocked) throw Error('blocked'); saved.set(key, value); },
      removeItem: key => { if (blocked) throw Error('blocked'); saved.delete(key); },
    },
    style: { removeProperty: key => inline.delete(key) }, events, authReady,
    accountId: () => account, applyTheme: theme => applied.push(theme),
  });
  t.after(client.dispose);
  const auth = value => { account = value; events.dispatchEvent(new Event('trono-auth-change')); };
  return { client, saved, inline, events, applied, ready, auth, block: () => blocked = true };
}
test('theme preferences are scoped by account and guest; invalid values use the default', async t => {
  const { client, saved, auth, applied } = await setup(t);
  saved.set('mnTheme:a', 'green'); saved.set('mnTheme:b', 'blue'); saved.set('mnTheme:guest', 'rose');
  client.start(); assert.equal(client.getSnapshot().theme, 'green');
  client.selectTheme('teal'); assert.equal(saved.get('mnTheme:a'), 'teal');
  assert.equal(client.getSnapshot().message, 'Tema aplicado.');
  auth('b'); assert.equal(client.getSnapshot().theme, 'blue'); assert.equal(client.getSnapshot().message, '');
  auth(null); assert.equal(client.getSnapshot().theme, 'rose'); client.selectTheme('orange');
  assert.equal(saved.get('mnTheme:guest'), 'orange'); assert.equal(saved.get('mnTheme:a'), 'teal');
  saved.set('mnTheme:b', '<script>'); auth('b'); assert.equal(applied.at(-1), 'purple');
});
test('panel reset clears only the retired inline dimensions and current account key', async t => {
  const { client, saved, inline, auth } = await setup(t); client.start();
  const dimensions = ['sidebar-width', 'sidebar-height', 'strip-height', 'chat-width', 'chat-height', 'people-width', 'people-height', 'center-height'];
  for (const dimension of dimensions) inline.set('--layout-' + dimension, '280px');
  inline.set('--layout-unknown', '42px'); inline.set('--theme-accent', 'red');
  saved.set('mnPanelLayout:a', '{}'); saved.set('mnPanelLayout:b', '{}'); saved.set('mnPanelLayout:guest', '{}');
  saved.set('mn-personal:a', '{"appLayout":"discord"}'); client.selectTheme('green');
  client.resetPanels();
  assert.equal(saved.has('mnPanelLayout:a'), false); assert.equal(saved.has('mnPanelLayout:b'), true);
  assert.equal(saved.get('mn-personal:a'), '{"appLayout":"discord"}'); assert.equal(saved.get('mnTheme:a'), 'green');
  assert.deepEqual([...inline], [['--layout-unknown', '42px'], ['--theme-accent', 'red']]);
  assert.deepEqual(client.getSnapshot(), { theme: 'green', message: 'Layout restaurado ao padrão.' });
  auth(null); client.resetPanels(); assert.equal(saved.has('mnPanelLayout:guest'), false); assert.equal(saved.has('mnPanelLayout:b'), true);
});
test('boot and account changes never hydrate inaccessible old geometry or delete stored preferences', async t => {
  const { client, saved, inline, auth } = await setup(t);
  saved.set('mnPanelLayout:a', '{"sidebar-width":400}'); inline.set('--layout-sidebar-width', '400px');
  client.start(); assert.equal(inline.has('--layout-sidebar-width'), false); assert.equal(saved.has('mnPanelLayout:a'), true);
  inline.set('--layout-chat-width', '400px'); auth('b');
  assert.equal(inline.size, 0); assert.equal(saved.has('mnPanelLayout:a'), true);
});
test('unavailable storage still applies themes and resets visible geometry', async t => {
  const { client, inline, block, applied } = await setup(t); block(); client.start();
  assert.equal(client.getSnapshot().theme, 'purple'); client.selectTheme('blue');
  assert.equal(applied.at(-1), 'blue'); inline.set('--layout-center-height', '320px'); client.resetPanels();
  assert.equal(inline.size, 0); assert.equal(client.getSnapshot().theme, 'blue');
});
test('auth readiness reads the current account, and disposal prevents late writes and subscriptions', async t => {
  const { client, saved, auth, ready, applied, inline } = await setup(t);
  client.start(); let changes = 0; client.subscribe(() => changes++);
  saved.set('mnTheme:b', 'graphite'); auth('b'); ready(); await Promise.resolve();
  assert.equal(client.getSnapshot().theme, 'graphite'); assert(Object.isFrozen(client.getSnapshot()));
  client.dispose(); const before = client.getSnapshot(), writes = applied.length, count = changes;
  inline.set('--layout-chat-width', '400px'); auth('a'); client.start(); client.selectTheme('red'); client.resetPanels();
  assert.strictEqual(client.getSnapshot(), before); assert.equal(applied.length, writes); assert.equal(changes, count);
  assert.equal(inline.get('--layout-chat-width'), '400px');
});
test('repeated starts and unchanged snapshots do not duplicate preference subscriptions', async t => {
  const { client, events, saved } = await setup(t);
  let registered = 0; const add = events.addEventListener.bind(events);
  events.addEventListener = (...args) => { registered++; return add(...args); };
  client.start(); client.start(); assert.equal(registered, 1);
  const before = client.getSnapshot(); events.dispatchEvent(new Event('trono-auth-change'));
  assert.strictEqual(client.getSnapshot(), before);
  saved.set('mnTheme:a', 'indigo'); events.dispatchEvent(new Event('trono-auth-change'));
  assert.notStrictEqual(client.getSnapshot(), before);
});
test('christmas theme preserves and restores the user previous base theme per account', async t => {
  const { client, saved, applied, auth } = await setup(t);
  saved.set('mnTheme:a', 'teal');
  client.start();
  assert.equal(client.isChristmasActive(), false);
  client.setChristmasEnabled(true);
  assert.equal(client.getSnapshot().theme, 'natal');
  assert.equal(client.isChristmasActive(), true);
  assert.equal(saved.get('mnBaseTheme:a'), 'teal');
  assert.equal(applied.at(-1), 'natal');
  client.setChristmasEnabled(false);
  assert.equal(client.getSnapshot().theme, 'teal');
  assert.equal(client.isChristmasActive(), false);
  assert.equal(applied.at(-1), 'teal');
  auth('b');
  client.selectTheme('blue');
  client.setChristmasEnabled(true);
  assert.equal(saved.get('mnBaseTheme:b'), 'blue');
  assert.equal(client.getSnapshot().theme, 'natal');
  client.setChristmasEnabled(false);
  assert.equal(client.getSnapshot().theme, 'blue');
});
test('christmas campaign promo shows once per account until dismissed or accepted, and persists', async t => {
  const { client, saved, auth, applied } = await setup(t);
  client.start();
  assert.equal(client.shouldShowChristmasPromo(), true);
  client.dismissChristmasPromo();
  assert.equal(client.shouldShowChristmasPromo(), false);
  assert.equal(client.getSnapshot().theme, 'purple');
  assert.match(saved.get('mnChristmasPromo:a'), /:dismissed$/);
  auth('b');
  assert.equal(client.shouldShowChristmasPromo(), true);
  client.selectTheme('green');
  client.acceptChristmasPromo();
  assert.equal(client.shouldShowChristmasPromo(), false);
  assert.equal(client.getSnapshot().theme, 'natal');
  assert.equal(applied.at(-1), 'natal');
  assert.equal(saved.get('mnBaseTheme:b'), 'green');
  auth('a');
  assert.equal(client.shouldShowChristmasPromo(), false);
});
test('reduced motion preference toggles and persists per account', async t => {
  const { client, saved, auth } = await setup(t);
  client.start();
  assert.equal(client.getReducedMotion(), false);
  client.setReducedMotion(true);
  assert.equal(client.getReducedMotion(), true);
  assert.equal(saved.get('mnReducedMotion:a'), '1');
  auth('b');
  assert.equal(client.getReducedMotion(), false);
  auth('a');
  assert.equal(client.getReducedMotion(), true);
});
test('stealth dark themes preserve existing ids with dual-color metadata and include custom builder', async () => {
  const { THEMES } = await modulePromise;
  const ids = THEMES.map((item) => item.id);
  for (const required of [
    'purple',
    'green',
    'red',
    'blue',
    'yellow',
    'teal',
    'orange',
    'rose',
    'indigo',
    'graphite',
    'custom',
    'natal',
  ]) {
    assert(ids.includes(required), `expected theme ${required}`);
  }
  assert.equal(THEMES[0].id, 'purple');
  const green = THEMES.find((item) => item.id === 'green');
  assert.equal(green.color, '#44d62c');
  assert.equal(green.secondary, '#5cff42');
  for (const item of THEMES) {
    assert.match(item.color, /^#[0-9a-f]{6}$/i);
    assert.match(item.secondary, /^#[0-9a-f]{6}$/i);
    assert.match(item.base, /^#[0-9a-f]{6}$/i);
  }
});
test('custom theme generator normalizes colors, guarantees WCAG contrast, and applies/clears style vars cleanly', async () => {
  const customModule = await import('../src/lib/profiles/custom-theme.ts');
  const {
    CUSTOM_THEME_SURFACES,
    DEFAULT_CUSTOM_THEME,
    normalizeHexColor,
    parseCustomTheme,
    contrastRatio,
    pickReadableText,
    buildCustomThemeVariables,
    applyCustomThemeToStyle,
  } = customModule;

  assert.deepEqual(
    CUSTOM_THEME_SURFACES.map((item) => item.id),
    ['pure', 'warm', 'cool', 'tinted'],
  );
  assert.equal(normalizeHexColor(' #0F8 ', '#112233'), '#00ff88');
  assert.equal(normalizeHexColor('javascript:alert(1)', '#112233'), '#112233');

  const parsedInvalid = parseCustomTheme('{broken-json');
  assert.deepEqual(parsedInvalid, DEFAULT_CUSTOM_THEME);
  assert(Object.isFrozen(parsedInvalid));

  const parsedPartial = parseCustomTheme(
    JSON.stringify({ primary: '#f60', secondary: '#FFB800', surface: 'warm' }),
  );
  assert.deepEqual(parsedPartial, {
    primary: '#ff6600',
    secondary: '#ffb800',
    surface: 'warm',
  });

  for (const color of ['#44d62c', '#5cff42', '#e2f1ff', '#f5c438', '#ff1e42', '#3b82f6', '#7c3aed', '#000000', '#ffffff']) {
    const fg = pickReadableText(color);
    assert(
      contrastRatio(color, fg) >= 4.5,
      `expected WCAG >= 4.5 contrast for ${color} with ${fg}`,
    );
  }

  for (const surface of ['pure', 'warm', 'cool', 'tinted']) {
    const vars = buildCustomThemeVariables({ primary: '#ffffff', secondary: '#00ffb3', surface });
    assert.equal(vars['--app-theme-accent'], '#ffffff');
    assert.equal(vars['--app-theme-accent-2'], '#00ffb3');
    assert(
      contrastRatio(vars['--app-theme-bg'], vars['--app-theme-text']) >= 10,
      `surface ${surface} must stay dark and legible even with bright primary`,
    );
    assert(
      contrastRatio(vars['--app-theme-accent'], vars['--app-theme-on-accent']) >= 4.5,
      'button text on accent must satisfy WCAG contrast',
    );
  }

  const props = new Map([['--layout-keep', '1px']]);
  const fakeStyle = {
    setProperty: (k, v) => props.set(k, v),
    removeProperty: (k) => props.delete(k),
  };
  applyCustomThemeToStyle(fakeStyle, parsedPartial);
  assert.equal(props.get('--app-theme-accent'), '#ff6600');
  assert.equal(props.get('--app-theme-accent-2'), '#ffb800');
  assert.equal(props.get('--layout-keep'), '1px');

  applyCustomThemeToStyle(fakeStyle, null);
  assert.equal(props.has('--app-theme-accent'), false);
  assert.equal(props.has('--app-theme-accent-2'), false);
  assert.equal(props.get('--layout-keep'), '1px');
});
test('custom theme persists per account, clears inline overrides on preset switch, resets cleanly, and survives christmas toggle', async t => {
  const { createAppearancePreferences } = await modulePromise;
  const saved = new Map();
  const events = new EventTarget();
  const appliedThemes = [];
  const appliedCustom = [];
  let account = 'a';
  const client = createAppearancePreferences({
    storage: {
      getItem: (k) => saved.get(k) ?? null,
      setItem: (k, v) => saved.set(k, v),
      removeItem: (k) => saved.delete(k),
    },
    style: { removeProperty: () => {} },
    events,
    authReady: Promise.resolve(),
    accountId: () => account,
    applyTheme: (value) => appliedThemes.push(value),
    applyCustomTheme: (config) => appliedCustom.push(config),
  });
  t.after(client.dispose);
  const auth = (next) => {
    account = next;
    events.dispatchEvent(new Event('trono-auth-change'));
  };

  client.start();
  assert.equal(appliedCustom.at(-1), null);

  client.setCustomTheme({ primary: '#ff6a00', secondary: '#ffb800', surface: 'warm' });
  assert.equal(client.getSnapshot().theme, 'custom');
  assert.equal(saved.get('mnTheme:a'), 'custom');
  assert.deepEqual(JSON.parse(saved.get('mnCustomTheme:a')), {
    primary: '#ff6a00',
    secondary: '#ffb800',
    surface: 'warm',
  });
  assert.deepEqual(appliedCustom.at(-1), {
    primary: '#ff6a00',
    secondary: '#ffb800',
    surface: 'warm',
  });

  // Switching to a preset clears custom CSS vars
  client.selectTheme('green');
  assert.equal(appliedThemes.at(-1), 'green');
  assert.equal(appliedCustom.at(-1), null);

  // Switching back to custom re-applies account a's saved custom config
  client.selectTheme('custom');
  assert.deepEqual(appliedCustom.at(-1), {
    primary: '#ff6a00',
    secondary: '#ffb800',
    surface: 'warm',
  });

  // Christmas toggle from custom clears custom vars during natal, then restores custom on disable
  client.setChristmasEnabled(true);
  assert.equal(client.getSnapshot().theme, 'natal');
  assert.equal(saved.get('mnBaseTheme:a'), 'custom');
  assert.equal(appliedCustom.at(-1), null);
  client.setChristmasEnabled(false);
  assert.equal(client.getSnapshot().theme, 'custom');
  assert.deepEqual(appliedCustom.at(-1), {
    primary: '#ff6a00',
    secondary: '#ffb800',
    surface: 'warm',
  });

  // Account isolation
  auth('b');
  assert.equal(client.getSnapshot().theme, 'purple');
  assert.equal(appliedCustom.at(-1), null);
  client.setCustomTheme({ primary: '#00d8ff', secondary: '#3b82f6', surface: 'cool' });
  assert.deepEqual(client.getCustomTheme(), {
    primary: '#00d8ff',
    secondary: '#3b82f6',
    surface: 'cool',
  });

  // Back to account a retains its own custom theme
  auth('a');
  assert.equal(client.getSnapshot().theme, 'custom');
  assert.deepEqual(client.getCustomTheme(), {
    primary: '#ff6a00',
    secondary: '#ffb800',
    surface: 'warm',
  });

  // Reset restores defaults without touching account b
  client.resetCustomTheme();
  assert.equal(client.getSnapshot().theme, 'custom');
  assert.equal(client.getCustomTheme().primary, '#44d62c');
  assert.deepEqual(JSON.parse(saved.get('mnCustomTheme:b')), {
    primary: '#00d8ff',
    secondary: '#3b82f6',
    surface: 'cool',
  });
});

