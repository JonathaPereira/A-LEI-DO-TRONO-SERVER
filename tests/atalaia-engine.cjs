'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../public/atalaia/data.js');
const E = require('../public/atalaia/engine.js');

test('Atalaia v2 catalog exposes 8 towers, 16 evolutions, 4 elemental combos, 22 cards, 5 maps and 9 talents', () => {
  assert.equal(D.TOWERS.length, 8);
  let evoCount = 0;
  for (const t of D.TOWERS) {
    assert.ok(t.evolutions.A && t.evolutions.B, `Missing evolutions on ${t.id}`);
    evoCount += 2;
  }
  assert.equal(evoCount, 16);
  assert.equal(Object.keys(D.SYNERGIES).length, 4);
  assert.equal(D.SPELL_CARDS.length, 8);
  assert.equal(D.RELIC_CARDS.length, 14);
  assert.equal(D.MAPS.length, 5);
  assert.equal(D.TALENTS.length, 9);
});

test('Atalaia v2 tower placement, Lv.1->3 upgrades, Tier-4 branching evolution and sell refund', () => {
  const eng = E.createEngine({ mapId: 'forest', mode: 'chronicle', seed: 101 });
  eng.state.gold = 2000;
  const placed = eng.placeTower(0, 'ballista');
  assert.equal(placed.ok, true);
  assert.equal(placed.tower.level, 1);

  assert.equal(eng.upgradeTower(placed.tower.id).ok, true);
  assert.equal(placed.tower.level, 2);
  assert.equal(eng.upgradeTower(placed.tower.id).ok, true);
  assert.equal(placed.tower.level, 3);
  assert.equal(eng.upgradeTower(placed.tower.id).ok, false);

  const evolved = eng.evolveTower(placed.tower.id, 'A');
  assert.equal(evolved.ok, true);
  assert.equal(placed.tower.level, 4);
  assert.equal(placed.tower.evolution, 'A');
  const stats = eng.computeTowerStats(placed.tower);
  assert.equal(stats.armorPierce, 1.0);

  const goldBefore = eng.state.gold;
  const sold = eng.sellTower(placed.tower.id);
  assert.equal(sold.ok, true);
  assert.equal(eng.state.gold, goldBefore + sold.refund);
  assert.equal(eng.state.pads[0].towerId, null);
});

test('Atalaia v2 elemental synergy combos, active spell cards, wave clear and tribute draft work deterministically', () => {
  const eng = E.createEngine({ mapId: 'forest', mode: 'chronicle', seed: 42 });
  eng.state.gold = 2500;
  // Place Frost + Flame + Ballista near entrance for Thermal Shatter combo!
  assert.equal(eng.placeTower(0, 'frost').ok, true);
  assert.equal(eng.placeTower(1, 'flame').ok, true);
  assert.equal(eng.placeTower(2, 'ballista').ok, true);
  assert.equal(eng.placeTower(3, 'tesla').ok, true);

  assert.equal(eng.state.hand.length, 4);
  assert.equal(eng.startNextWave(false).ok, true);

  // Advance simulation through waves 1 and 2
  let sawCombo = false;
  let playedCard = false;
  for (let i = 0; i < 3600; i++) {
    eng.step(0.05);
    const evs = eng.drainEvents();
    if (evs.some((ev) => ev.type === 'synergy')) sawCombo = true;
    if (!playedCard && eng.state.enemies.length >= 2 && eng.state.mana >= 5) {
      const target = eng.state.enemies[0];
      const res = eng.playCard(0, target.x, target.y);
      assert.equal(res.ok, true);
      assert.equal(eng.state.hand.length, 4);
      playedCard = true;
    }
    if (eng.state.pendingTribute) {
      assert.equal(eng.state.pendingTribute.length, 3);
      const pick = eng.chooseTribute(eng.state.pendingTribute[0].id);
      assert.equal(pick.ok, true);
      assert.equal(eng.state.relics.length, 1);
      break;
    }
    if (!eng.state.waveActive && eng.state.wave === 1) {
      const early = eng.startNextWave(true);
      assert.equal(early.ok, true);
      assert(early.bonusGold > 0);
    }
  }

  assert.equal(playedCard, true);
  assert(eng.state.kills >= 12, `Expected kills >= 12, got ${eng.state.kills}`);
  assert.equal(eng.state.relics.length, 1, 'Expected Tribute Relic draft after wave 2');
  assert.equal(sawCombo, true, 'Expected Thermal Shatter elemental combo to trigger');
});

test('Atalaia v2 endless mode applies dynamic mutators and awards crystal shards on defeat', () => {
  const eng = E.createEngine({ mapId: 'eclipse', mode: 'endless', seed: 77, talents: { grd_shards: 2 } });
  const w3 = D.buildWave(3, eng.state.map, 'endless');
  assert.ok(w3.mutator, 'Wave 3 in endless mode should have a dynamic mutator');

  // Let wave 1 & bosses breach crystal to verify defeat + shards calculation
  eng.state.crystalHp = 1;
  eng.startNextWave(false);
  for (let i = 0; i < 1500 && eng.state.status === 'playing'; i++) eng.step(0.05);
  assert.equal(eng.state.status, 'defeat');
  assert(eng.state.shardsEarned >= 15, `Expected shardsEarned >= 15, got ${eng.state.shardsEarned}`);
});

test('Atalaia HD 2.5D engine bundles renderer-25d.js, 2K map, 16 HD cutout sprites, and 16 organic MP3 SFX', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const AudioMod = require('../public/atalaia/audio.js');
  const root = path.resolve(__dirname, '../public/atalaia');

  for (const rel of [
    'renderer-25d.js',
    'assets/hd/map_forest.webp',
    'assets/hd/map_canyon.webp',
    'assets/hd/map_swamp.webp',
    'assets/hd/map_glacier.webp',
    'assets/hd/map_eclipse.webp',
    'assets/hd/turret_ballista.webp',
    'assets/hd/turret_mortar.webp',
    'assets/hd/turret_flame.webp',
    'assets/hd/turret_tesla.webp',
    'assets/hd/turret_frost.webp',
    'assets/hd/turret_alchemist.webp',
    'assets/hd/turret_solar.webp',
    'assets/hd/turret_sanctuary.webp',
    'assets/hd/mob_skeleton.webp',
    'assets/hd/mob_wolf.webp',
    'assets/hd/mob_spider.webp',
    'assets/hd/mob_golem.webp',
    'assets/hd/mob_dreadknight.webp',
    'assets/hd/mob_gargoyle.webp',
    'assets/hd/mob_wraith.webp',
    'assets/hd/mob_boss_roots.webp',
  ]) {
    const abs = path.join(root, rel);
    assert.ok(fs.existsSync(abs), `Missing Atalaia HD 2.5D asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 2000, `Empty Atalaia HD 2.5D asset: ${rel}`);
  }

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('renderer-25d.js'), 'index.html must load renderer-25d.js');

  const entries = Object.entries(AudioMod.SFX_MANIFEST);
  assert.equal(entries.length, 16, 'Atalaia must expose 16 organic SFX files');
  for (const [key, rel] of entries) {
    const abs = path.join(root, rel);
    assert.ok(fs.existsSync(abs), `Missing Atalaia SFX for ${key}: ${rel}`);
    assert.ok(fs.statSync(abs).size > 500, `Empty Atalaia SFX for ${key}: ${rel}`);
  }
});

test('AtalaiaAudio implements every audio hook referenced by renderer-25d.js', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const AudioMod = require('../public/atalaia/audio.js');
  const rendererSrc = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'atalaia', 'renderer-25d.js'),
    'utf8',
  );
  const audio = new AudioMod();
  const called = new Set();
  for (const match of rendererSrc.matchAll(/audio(?:\?\.|\.)([a-zA-Z0-9_]+)(?:\?\.)?\(/g)) {
    called.add(match[1]);
  }
  assert.ok(called.size >= 10, 'Expected renderer-25d.js to invoke audio hooks');
  for (const method of called) {
    assert.equal(
      typeof audio[method],
      'function',
      `AtalaiaAudio is missing method "${method}" invoked by renderer-25d.js`,
    );
    assert.doesNotThrow(() => audio[method]('ballista'), `audio.${method}() threw unexpectedly`);
  }
});

test('All 5 Atalaia acts spawn and advance enemies cleanly on Wave 1', () => {
  for (const map of D.MAPS) {
    const engine = E.createEngine({ mapId: map.id, mode: 'chronicle', seed: 42 });
    const started = engine.startNextWave(true);
    assert.equal(started.ok, true, `Map ${map.id} should start Wave 1`);
    assert.ok(engine.state.spawnQueue.length >= 6, `Map ${map.id} should queue Wave 1 enemies`);
    for (let i = 0; i < 120; i++) engine.step(0.05);
    assert.ok(
      engine.state.enemies.length > 0,
      `Map ${map.id} should spawn visible enemies along its paths`,
    );
    const moved = engine.state.enemies.some((e) => e.progress > 20);
    assert.equal(moved, true, `Enemies on ${map.id} should move along the path`);
  }
});
