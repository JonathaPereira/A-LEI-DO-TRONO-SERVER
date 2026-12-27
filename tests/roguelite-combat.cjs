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

test('Subterraneo possui passagem de descida/subida, teto/chao isolados e ambiente cavernoso', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'underground-test' });
  const down = engine.passages.find((p) => p.kind === 'down');
  const up = engine.passages.find((p) => p.kind === 'up');
  assert.ok(down && up, 'capitulo de exploracao deve ter passagem para o subterraneo e retorno');

  const p = engine.player;
  assert.equal(engine.environment().underground, false, 'heroi comeca na superficie');

  p.x = down.x - p.w / 2;
  p.y = down.y - p.h;
  const target = engine.interactable();
  assert.equal(target?.type, 'passage', 'passagem de descida deve ser interativa');
  assert.equal(engine.useCheckpoint(), true);

  assert.ok(p.y > 1180, 'heroi deve ser teleportado para a camara subterranea');
  assert.equal(engine.environment().underground, true, 'ambiente deve sinalizar subterraneo');
  assert.ok(engine.groundY(p.x + p.w / 2, p.y) >= 1480, 'chao subterraneo deve ser isolado do chao da superficie');

  // Return to surface via upward shaft
  p.x = up.x - p.w / 2;
  p.y = up.y - p.h;
  assert.equal(engine.useCheckpoint(), true);
  assert.ok(p.y < 1100, 'passagem de subida deve retornar a superficie');
  assert.equal(engine.environment().underground, false);
});

test('Puzzles de superficie, portao fisico subterraneo e ritual da Horda funcionam corretamente', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'puzzles-test' });
  engine.enemies = [];

  // 1. Surface puzzle (braziers or conduits) unlocks vault
  const surfacePuzzle = engine.puzzles.find((pz) => !pz.underground);
  assert.ok(surfacePuzzle && surfacePuzzle.nodes.length >= 2, 'deve existir puzzle de superficie');
  for (const node of surfacePuzzle.nodes) {
    assert.equal(engine.activatePuzzleNode(surfacePuzzle, node, 'fire'), true);
  }
  assert.equal(surfacePuzzle.solved, true, 'ativar todos os nos deve resolver puzzle');
  assert.ok(engine.puzzlesSolved >= 1);

  // Open unlocked surface vault
  const p = engine.player;
  p.x = surfacePuzzle.vault.x - p.w / 2;
  p.y = surfacePuzzle.vault.y - p.h;
  const rerollsBefore = engine.rerolls;
  assert.equal(engine.useCheckpoint(), true);
  assert.equal(surfacePuzzle.vault.opened, true);
  assert.equal(engine.rerolls, rerollsBefore + 1, 'cofre do puzzle deve conceder +1 reroll');

  // 2. Underground puzzle gate physically blocks movement until solved
  const ugPuzzle = engine.puzzles.find((pz) => pz.underground && pz.gate);
  assert.ok(ugPuzzle, 'deve existir puzzle subterraneo com portao fisico');
  p.x = ugPuzzle.gate.x - p.w - 4;
  p.y = ugPuzzle.gate.y + ugPuzzle.gate.h - p.h;
  p.vx = 600;
  engine.moveBody(p, 0.1);
  assert.ok(p.x + p.w <= ugPuzzle.gate.x, 'portao fechado deve bloquear passagem do heroi');

  for (const node of ugPuzzle.nodes) {
    engine.activatePuzzleNode(ugPuzzle, node, 'arcane');
  }
  assert.equal(ugPuzzle.solved, true);
  for (let i = 0; i < 90; i++) engine.update(1 / 60, {});
  assert.ok(ugPuzzle.gate.open >= 0.9, 'portao deve abrir apos resolver o mecanismo subterraneo');

  // 3. Horde Arena Ritual triggers storm across enemies and enters cooldown
  const horde = new Engine();
  horde.start({ mode: 'horde', seed: 'horde-ritual-test' });
  horde.enemies = [];
  const dummy = horde.addEnemy('brute', horde.player.x + 120, horde.player.y);
  dummy.maxHp = 2000;
  dummy.hp = 2000;
  const ritual = horde.puzzles.find((pz) => pz.reward === 'arenaBlast');
  assert.ok(ritual && ritual.nodes.length === 2, 'Horda deve ter ritual de arena com 2 pilares');
  for (const node of ritual.nodes) {
    horde.activatePuzzleNode(ritual, node, 'lightning');
  }
  assert.ok(dummy.hp < 2000, 'Tempestade da Arena deve causar dano aos inimigos');
  assert.ok(ritual.cooldown >= 30, 'ritual da Horda deve entrar em recarga apos disparar');
});

test('Chefe rebalanceado possui vida elevada, armadura de furia na Fase II e novos golpes de bioma', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'boss-v6-test' });
  engine.stage = 4;
  engine.loadStage();
  const boss = engine.enemies.find((e) => e.type === 'boss');
  assert.ok(boss && boss.maxHp >= 1500, 'guardiao rebalanceado deve ter vida base >= 1500');

  // Phase II triggers below 55% HP and applies 15% fury armor outside stagger
  boss.hp = boss.maxHp * 0.52;
  engine.bossAI(boss, 1 / 60);
  assert.equal(boss.phase, 2, 'Fase II deve ativar abaixo de 55% de vida');
  const hpBefore = boss.hp;
  engine.damageEnemy(boss, 100, false, false, 'physical', false);
  const dmgDealt = hpBefore - boss.hp;
  assert.ok(dmgDealt <= 88, `armadura de furia na Fase II deve reduzir dano recebido (recebeu ${dmgDealt})`);

  // Verify new biome moves execute without errors and emit hazards/effects
  for (const move of ['vineCage', 'blinkSlash', 'lightningStorm', 'lavaRain']) {
    engine.hazards = [];
    engine.effects = [];
    boss.action = 'windup';
    boss.actionTime = 0;
    boss.nextAction = move;
    engine.bossAI(boss, 1 / 60);
    if (move === 'blinkSlash') {
      assert.ok(engine.effects.some((ef) => ef.type === 'slash'), 'blinkSlash deve gerar corte apos teleporte');
    } else {
      assert.ok(engine.hazards.length >= 4, `${move} deve gerar hazards na arena`);
    }
  }
});

test('Manifesto de SFX organicos v6 possui todos os 24 arquivos MP3 no disco e no asset-manifest', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const AudioMod = require('../public/roguelite/audio.js');
  const root = path.resolve(__dirname, '../public/roguelite');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'asset-manifest.json'), 'utf8'));
  const manifestPaths = new Set(manifest.files.map((f) => f.path));

  const entries = Object.entries(AudioMod.SFX_MANIFEST);
  assert.equal(entries.length, 24, 'devem existir 24 efeitos sonoros organicos v6');
  for (const [key, rel] of entries) {
    const abs = path.join(root, rel);
    assert.ok(fs.existsSync(abs), `arquivo de audio ausente para ${key}: ${rel}`);
    assert.ok(fs.statSync(abs).size > 500, `arquivo de audio vazio para ${key}: ${rel}`);
    assert.ok(manifestPaths.has(rel), `asset-manifest.json deve incluir ${rel}`);
  }
  const sum = manifest.files.reduce((acc, f) => acc + f.bytes, 0);
  assert.equal(sum, manifest.bytes, 'bytes totais do asset-manifest.json devem bater com a soma dos arquivos');
});

test('Egide regenerativa do Guerreiro absorve dano, pune dano consecutivo e recarrega ao recuar', () => {
  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'warrior-aegis-test' });
  engine.enemies = [];
  const p = engine.player;

  // Blade starts with 36 Aegis shield; hammer gives 48; bow/staff give 0
  assert.equal(p.weapon, 'blade');
  assert.equal(p.maxShield, 36);
  assert.equal(p.shield, 36);

  p.weapon = 'hammer';
  engine.syncShield(true);
  assert.equal(p.maxShield, 48);
  assert.equal(p.shield, 48);

  p.weapon = 'bow';
  engine.syncShield(true);
  assert.equal(p.maxShield, 0);
  assert.equal(p.shield, 0);

  // Back to blade for combat pacing test
  p.weapon = 'blade';
  engine.syncShield(true);
  p.invuln = 0;
  engine.events = [];

  // First hit absorbed completely by Aegis without losing HP
  const hpBefore = p.hp;
  assert.equal(engine.hurtPlayer(20, p.x + 60, 'physical'), true);
  assert.equal(p.hp, hpBefore, 'dano dentro da Egide nao deve reduzir vida');
  assert.equal(p.shield, 16);
  assert.ok(p.shieldDelay >= 3.9, 'receber golpe deve iniciar tempo de espera da recarga');
  assert.ok(engine.events.some((e) => e.type === 'shieldblock'));

  // Rapid consecutive hit resets delay, breaks shield and spills excess into HP
  p.invuln = 0;
  engine.events = [];
  assert.equal(engine.hurtPlayer(26, p.x + 60, 'physical'), true);
  assert.equal(p.shield, 0, 'Egide deve quebrar apos dano consecutivo');
  assert.equal(p.hp, hpBefore - 10, 'dano excedente apos quebra deve atingir a vida');
  assert.ok(engine.events.some((e) => e.type === 'shieldbreak'));
  assert.ok(p.shieldDelay >= 3.9, 'novo golpe deve reiniciar tempo de espera da recarga');

  // Waiting 2s is not enough to recharge yet (must disengage ~4s)
  for (let i = 0; i < 60; i++) engine.update(1 / 30, {});
  assert.equal(p.shield, 0, 'enquanto a espera nao termina, Egide nao recarrega');

  // Disengaging for 5s more fully recharges Aegis and emits shieldfull
  engine.events = [];
  for (let i = 0; i < 160; i++) engine.update(1 / 30, {});
  assert.equal(p.shield, p.maxShield, 'recuar fora de dano deve recarregar a Egide completamente');
  assert.ok(engine.events.some((e) => e.type === 'shieldfull'));
});

test('Cartas novas do Guerreiro: magias de espada (Lamina Lunar / Espada das Cinzas), escudo e tank', () => {
  const { CARDS } = Abyss;
  const newIds = ['bladewave', 'swordflurry', 'ironbastion', 'siphonedge', 'bastionburst', 'obsidianplate', 'juggernaut'];
  for (const id of newIds) {
    assert.ok(CARDS.some((c) => c.id === id), `carta ${id} deve existir no catalogo`);
  }

  const engine = new Engine();
  engine.start({ mode: 'adventure', seed: 'warrior-cards-test' });
  engine.enemies = [];
  const p = engine.player;

  // Apply all Warrior cards via catalog
  for (const id of newIds) {
    const card = CARDS.find((c) => c.id === id);
    card.apply(p);
    engine.owned[id] = 1;
    engine.chosenHistory.push(id);
  }
  engine.syncShield(true);
  assert.equal(p.maxShield, 36 + 28, 'Egide reforcada deve somar +28 ao escudo base da lamina');
  assert.ok(p.maxHp >= 115, 'Couraca de espinhos deve conceder +15 vida maxima');
  assert.ok(p.armor >= 0.08, 'Couraca de espinhos deve conceder +8% resistencia');

  // 1) Lamina Lunar fires crescent slashWave projectile; Espada das Cinzas spawns runepillar on combo 3; Corte de Bastiao siphons shield
  const enemy = engine.addEnemy('brute', p.x + 85, p.y);
  enemy.maxHp = 5000;
  enemy.hp = 5000;
  p.dir = 1;
  p.shield = 20;
  engine.projectiles = [];
  engine.effects = [];
  engine.resolveAttack({ weapon: 'blade', combo: 2, airborne: false });
  assert.ok(engine.projectiles.some((s) => s.kind === 'slashWave'), 'Lamina Lunar deve disparar projetil slashWave');
  assert.ok(engine.effects.some((ef) => ef.type === 'runepillar'), 'Espada das Cinzas deve invocar pilares runicos no 3o golpe');
  assert.ok(p.shield > 20, 'Corte de Bastiao deve restaurar escudo ao acertar corpo a corpo');

  // 2) Ruptura do Bastiao + Couraca de Espinhos trigger on shield break & hit
  p.shield = 5;
  p.invuln = 0;
  const enemyHpBefore = enemy.hp;
  engine.events = [];
  engine.hurtPlayer(25, enemy.x, 'physical', enemy);
  assert.equal(p.shield, 0);
  assert.ok(enemy.hp < enemyHpBefore - 60, 'Ruptura do Bastiao + Espinhos devem causar dano ao atacante ao quebrar escudo');
  assert.ok(enemy.stagger > 0, 'Ruptura do Bastiao deve atordoar inimigos proximos');

  // 3) Checkpoint compatibility with new Warrior cards in history
  engine.upgradeCount = engine.chosenHistory.length;
  const cp = engine.checkpointData();
  const restored = new Engine();
  assert.equal(restored.restoreCheckpoint(cp), true, 'checkpoint com novas cartas do Guerreiro deve restaurar corretamente');
  assert.equal(restored.player.maxShield, 64);
});


