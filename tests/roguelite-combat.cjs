const test = require('node:test');
const assert = require('node:assert/strict');
const Levels = require('../public/roguelite/levels.js');
const Abyss = require('../public/roguelite/core.js');

const { Engine, AFFIXES, COMBO_RANKS } = Abyss;

test('Horda rotaciona pelos 5 biomas e 7 regras de onda dinamicas', () => {
  assert.equal(Levels.WAVE_RULES.length, 7);
  assert.ok(Levels.WAVE_RULES.some((r) => r.id === 'bloodhunt'));
  assert.ok(Levels.WAVE_RULES.some((r) => r.id === 'cataclysm'));

  const engine = new Engine();
  engine.start({ mode: 'horde', seed: 'horde-biomes-test' });
  const expectedBgs = ['forestHD', 'ruins', 'forge', 'glacier', 'bastion'];
  for (let b = 0; b < 5; b++) {
    engine.stage = b * 5;
    engine.loadStage();
    assert.equal(engine.biome, b);
    assert.equal(engine.background, expectedBgs[b]);
  }
});

test('Esquiva perfeita ativa Reflexo das Cinzas e garante critico 2.4x imbloqueavel', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'reflex-test' });
  engine.enemies = [];
  const p = engine.player;
  p.dashTime = 0.18;
  p.skillCd = 5;
  p.invuln = 0;
  engine.events = [];

  const hit = engine.hurtPlayer(20, p.x + 60, 'physical');
  assert.equal(hit, false, 'dano deve ser evitado durante esquiva');
  assert.ok(p.reflexBuff > 3, 'Reflexo das Cinzas deve ser ativado');
  assert.ok(p.skillCd <= 2.6, 'recarga de habilidade deve reduzir em 2.5s');
  assert.equal(engine.perfectDodges, 1);
  assert.ok(engine.events.some((e) => e.type === 'perfectdodge'));

  // Next melee strike consumes reflexBuff and bypasses Bulwark shield as critical
  const bulwark = engine.addEnemy('bulwark', p.x + 55, p.y);
  bulwark.dir = -1; // facing hero
  const hpBefore = bulwark.hp;
  p.dir = 1;
  engine.resolveAttack({ weapon: 'blade', combo: 0, airborne: false });
  assert.equal(p.reflexBuff, 0, 'Reflexo deve ser consumido no golpe');
  assert.ok(bulwark.hp < hpBefore - 40, 'golpe com Reflexo deve atravessar escudo com critico alto');
});

test('Queda sismica aerea (S + J) quebra postura e gera onda de choque', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'slam-test' });
  engine.enemies = [];
  const p = engine.player;
  const gy = engine.groundY(p.x + p.w / 2);
  p.ground = false;
  p.y = gy - p.h - 140;
  p.vy = -50;
  p.attackCd = 0;

  const brute = engine.addEnemy('brute', p.x + 40, gy - 68);
  const poiseBefore = brute.poise;

  engine.update(1 / 60, { down: true, attack: true });
  assert.equal(p.slam, true, 'ataque com S no ar deve iniciar queda sismica');

  for (let i = 0; i < 60 && p.slam; i++) {
    engine.update(1 / 60, {});
  }
  assert.equal(p.slam, false, 'queda sismica deve encerrar ao tocar o solo');
  assert.ok(brute.poise < poiseBefore, 'queda sismica deve reduzir postura do Bruto');
  assert.ok(engine.effects.some((ef) => ef.type === 'quake'));
});

test('Todas as 4 reacoes elementais disparam com efeitos proprios', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'reactions-test' });
  engine.enemies = [];

  const cases = [
    { setup: (e) => { e.slow = 3; }, incoming: 'fire', expected: 'thermal' },
    { setup: (e) => { e.venom = 4; }, incoming: 'fire', expected: 'combustion' },
    { setup: (e) => { e.slow = 3; }, incoming: 'lightning', expected: 'superconduct' },
    { setup: (e) => { e.venom = 4; }, incoming: 'lightning', expected: 'voltaic' }
  ];

  for (const c of cases) {
    const target = engine.addEnemy('brute', engine.player.x + 80, engine.player.y);
    target.maxHp = 5000;
    target.hp = 5000;
    c.setup(target);
    engine.events = [];
    engine.fields = [];
    engine.triggerElementalReaction(target, c.incoming, 60);
    const ev = engine.events.find((x) => x.type === 'reaction');
    assert.ok(ev, `reacao ${c.expected} deve disparar`);
    assert.equal(ev.kind, c.expected);
    if (c.expected === 'voltaic') {
      assert.ok(engine.fields.length > 0, 'Nuvem Voltaica deve criar campo persistente');
    }
  }
});

test('Quebra de postura atordoa inimigos pesados e aplica +35% de dano', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'poise-test' });
  engine.enemies = [];
  const brute = engine.addEnemy('brute', engine.player.x + 70, engine.player.y);
  brute.maxHp = 5000;
  brute.hp = 5000;
  brute.poise = 20;
  engine.events = [];

  engine.damageEnemy(brute, 20, false, false, 'physical', false, { poiseDamage: 30 });
  assert.ok(brute.stagger > 1, 'inimigo deve entrar em atordoamento');
  assert.ok(engine.events.some((e) => e.type === 'stagger'));

  const hpBefore = brute.hp;
  engine.damageEnemy(brute, 100, false, false, 'physical', false);
  assert.equal(Math.round(hpBefore - brute.hp), 135, 'alvo atordoado deve receber +35% de dano');
});

test('Combo sobe de rank e 100% de Chama ativa Overdrive (Chama Desperta)', () => {
  assert.ok(COMBO_RANKS.length >= 6);
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'combo-overdrive-test' });
  engine.player.hp = 60;
  engine.player.skillCd = 5;
  engine.events = [];

  for (let i = 0; i < 18; i++) {
    engine.addCombo(1, 6);
  }
  assert.equal(engine.comboRank().rank, 'A');
  assert.ok(engine.player.overdrive > 7, 'Chama Desperta deve ativar ao atingir 100 de furia');
  assert.ok(engine.player.hp > 60, 'Chama Desperta deve curar 8% da vida maxima');
  assert.ok(engine.events.some((e) => e.type === 'overdrive'));
  assert.ok(engine.events.some((e) => e.type === 'rankup'));
});

test('Elites recebem afixos, soltam orbes magneticos e afixos agem em combate', () => {
  const engine = new Engine();
  engine.start({ mode: 'horde', seed: 'affix-orb-test' });
  engine.enemies = [];
  const elite = engine.addEnemy('crawler', engine.player.x + 80, engine.player.y, { elite: true });
  assert.ok(elite.affix && Object.hasOwn(AFFIXES, elite.affix));

  // Vampiric affix heals elite on hitting player
  elite.affix = 'vampiric';
  elite.hp = elite.maxHp * 0.5;
  engine.player.invuln = 0;
  engine.hurtPlayer(10, elite.x, 'physical', elite);
  assert.ok(elite.hp > elite.maxHp * 0.5, 'elite vampirico deve se curar ao acertar o heroi');

  // Igneous affix drops emberblast hazard & crimson orbs on death
  elite.affix = 'igneous';
  engine.hazards = [];
  engine.orbs = [];
  engine.killEnemy(elite);
  assert.ok(engine.hazards.some((h) => h.kind === 'emberblast'), 'elite igneo deve criar explosao de brasa ao morrer');
  assert.equal(engine.orbs.length, 3, 'elite deve soltar 3 orbes de essencia');

  // Orbs pull toward hero and grant score/frenzy on pickup
  const scoreBefore = engine.score;
  engine.orbs[0].x = engine.player.x + engine.player.w / 2;
  engine.orbs[0].y = engine.player.y + engine.player.h * 0.45;
  engine.update(1 / 60, {});
  assert.ok(engine.score > scoreBefore, 'coletar orbe deve somar pontos');
});

test('Guardiao entra em Fase II (Furia) abaixo de 50% de vida e checkpoints permanecem compativeis', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'boss-phase2-test' });
  engine.stage = 4; // Boss chapter
  engine.loadStage();
  const boss = engine.enemies.find((e) => e.type === 'boss');
  assert.ok(boss, 'capitulo 5 deve ter guardiao');
  boss.hp = boss.maxHp * 0.45;
  engine.events = [];
  engine.bossAI(boss, 1 / 60);
  assert.equal(boss.phase, 2);
  assert.equal(boss.enraged, true);
  assert.ok(engine.events.some((e) => e.type === 'bossphase'));

  // Checkpoint compatibility
  const cp = engine.checkpointData();
  const restored = new Engine();
  assert.equal(restored.restoreCheckpoint(cp), true, 'checkpoint de campanha deve restaurar sem erro');

  const horde = new Engine();
  horde.start({ mode: 'horde', seed: 'horde-cp-test' });
  const hcp = horde.checkpointData();
  assert.equal(new Engine().restoreCheckpoint(hcp), true, 'checkpoint de horda deve restaurar sem erro');
});
