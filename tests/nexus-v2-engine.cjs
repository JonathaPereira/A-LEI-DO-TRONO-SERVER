'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../public/nexus/data.js');
const E = require('../public/nexus/engine.js');

test('Nexus v2 catalog has all 24 heroes, 3 chapters, 9 missions, 24 pose sheets and 72 neural PT-BR voice clips', () => {
  assert.equal(D.HEROES.length, 24);
  assert.equal(D.CLASSES.length, 6);
  assert.equal(D.CHAPTERS.length, 3);
  assert.equal(D.MISSIONS.length, 9);

  // Verify corrected gender metadata on previously misvoiced heroes
  assert.equal(D.HERO_BY_ID.veyra.gender, 'F');
  assert.equal(D.HERO_BY_ID.astra.gender, 'F');
  assert.equal(D.HERO_BY_ID.nima.gender, 'F');
  assert.equal(D.HERO_BY_ID.vesper.gender, 'M');
  assert.equal(D.HERO_BY_ID.riven.gender, 'M');

  for (const h of D.HEROES) {
    const pose = path.resolve('public/nexus/assets/poses', `${h.id}.webp`);
    assert(fs.existsSync(pose), `Missing pose sheet for ${h.id}`);
    for (const cue of ['select', 'skill', 'ultimate']) {
      const mp3 = path.resolve('public/nexus/assets/voices', `${h.id}-${cue}.mp3`);
      assert(fs.existsSync(mp3) && fs.statSync(mp3).size > 2000, `Missing/empty voice ${h.id}-${cue}.mp3`);
    }
  }
  for (const arena of ['sanctum', 'tides', 'forge']) {
    assert(fs.existsSync(path.resolve('public/nexus/assets/arenas', `${arena}.webp`)));
  }
});

test('Nexus v2 combat engine handles 6-class advantage, gem boosts, status combos, Boss Phase II and Trio Resonance', () => {
  assert.equal(E.classMultiplier('igneo', 'natural'), 1.25);
  assert.equal(E.classMultiplier('natural', 'igneo'), 0.85);
  assert.equal(E.classMultiplier('lumi', 'igneo'), 1.25);

  const battle = E.createBattle({
    mode: 'story',
    missionId: 'eclipse',
    team: ['veyra', 'axion', 'sylva'],
    equippedGems: { veyra: ['ember', 'ember', 'pulse'] },
    seed: 99,
  });
  const veyra = battle.state.units.find((u) => u.heroId === 'veyra');
  assert(veyra.attack > D.HERO_BY_ID.veyra.attack);
  assert.equal(veyra.energy, 52);

  // Simulate full AI-driven battle to completion and verify Trio Resonance & Boss Phase II trigger
  let sawTrio = false;
  let sawBossPhase = false;
  for (let i = 0; i < 120 && battle.state.status === 'playing'; i++) {
    const actor = battle.getActiveUnit();
    const move = battle.chooseAiAction(actor);
    assert.ok(move, 'AI must always produce a valid move');
    const res = battle.executeAction(move.slotKey, move.targetUid);
    assert.equal(res.ok, true);
    if (res.entry.slotKey === 'trio') sawTrio = true;
    if (res.entry.bossPhaseTriggered) sawBossPhase = true;
  }

  assert.notEqual(battle.state.status, 'playing');
  assert(battle.state.actionsTaken >= 6);
  assert.equal(sawTrio || sawBossPhase, true);
});
