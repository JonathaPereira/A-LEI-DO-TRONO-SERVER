(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.AtalaiaEngine = factory(root.AtalaiaData);
  }
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildPathMetrics(points) {
    const segs = [];
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i],
        b = points[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      segs.push({ a, b, len, start: total, end: total + len });
      total += len;
    }
    return { points, segs, total };
  }

  function samplePath(metric, progress) {
    const d = clamp(progress, 0, metric.total);
    for (const s of metric.segs) {
      if (d <= s.end || s === metric.segs[metric.segs.length - 1]) {
        const t = s.len > 0 ? (d - s.start) / s.len : 0;
        return {
          x: s.a.x + (s.b.x - s.a.x) * t,
          y: s.a.y + (s.b.y - s.a.y) * t,
          angle: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x),
        };
      }
    }
    const last = metric.points[metric.points.length - 1];
    return { x: last.x, y: last.y, angle: 0 };
  }

  function nearestPointOnPaths(pathMetrics, x, y) {
    let best = { x, y, dist: Infinity, pathIdx: 0, progress: 0 };
    pathMetrics.forEach((m, pi) => {
      for (const s of m.segs) {
        const dx = s.b.x - s.a.x,
          dy = s.b.y - s.a.y;
        const len2 = dx * dx + dy * dy || 1;
        const t = clamp(((x - s.a.x) * dx + (y - s.a.y) * dy) / len2, 0, 1);
        const px = s.a.x + dx * t,
          py = s.a.y + dy * t;
        const d = Math.hypot(x - px, y - py);
        if (d < best.dist) {
          best = { x: px, y: py, dist: d, pathIdx: pi, progress: s.start + t * s.len };
        }
      }
    });
    return best;
  }

  function createEngine(opts = {}) {
    const map = D.MAP_BY_ID[opts.mapId] || D.MAPS[0];
    const mode = opts.mode || 'chronicle'; // chronicle | endless | daily
    const talents = opts.talents || {};
    const seed =
      opts.seed ??
      (mode === 'daily'
        ? Math.floor(Date.now() / 86400000) * 7919
        : Math.floor(Math.random() * 1e9));
    const rng = makeRng(seed);
    const pathMetrics = map.paths.map(buildPathMetrics);

    const engGold = (talents.eng_gold || 0) * 30;
    const grdHp = (talents.grd_hp || 0) * 4;

    const state = {
      map,
      mode,
      seed,
      time: 0,
      paused: false,
      speed: 1,
      status: 'playing', // playing | victory | defeat
      wave: 0,
      maxWaves: mode === 'endless' ? Infinity : map.waves,
      waveActive: false,
      betweenTimer: 9.0,
      mutator: null,
      gold: map.startGold + engGold + (mode === 'daily' ? 50 : 0),
      crystalMax: 25 + grdHp,
      crystalHp: 25 + grdHp,
      manaMax: 10,
      mana: 6,
      kills: 0,
      combos: 0,
      score: 0,
      totalDamage: 0,
      talents,
      relics: [],
      relicMods: {
        dmgBonus: (talents.eng_damage || 0) * 0.06,
        rateBonus: 0,
        rangeBonus: 0,
        critBonus: 0,
        synergyBonus: (talents.arc_combo || 0) * 0.2,
        goldMult: (talents.grd_bounty || 0) * 0.08,
        manaRegenBonus: (talents.arc_mana || 0) * 0.15,
        upgradeDiscount: (talents.eng_discount || 0) * 0.05,
        manaDiscount: 0,
        waveHeal: 0,
        dotBonus: 0,
        slowVuln: 0,
        bossBonus: 0,
        killManaBonus: 0,
      },
      // Active global spell timers
      buffs: {
        overcharge: 0,
        midas: 0,
        timeSlow: 0,
      },
      // Deckbuilder card hand (4 live spell cards)
      deck: [],
      hand: [],
      discard: [],
      pendingTribute: null, // array of 3 relic cards when drafting
      // Battlefield entities
      pads: map.pads.map((p, idx) => ({ ...p, index: idx, towerId: null })),
      towers: [],
      enemies: [],
      projectiles: [],
      pools: [],
      barricades: [],
      beams: [],
      spawnQueue: [],
      events: [],
      nextId: 1,
      shardsEarned: 0,
      stars: 0,
    };

    function emit(type, payload) {
      state.events.push({ type, time: state.time, ...payload });
    }

    function shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    // Initialize Spell Deck (2 copies of key spells + 1 of legendary = 12 cards)
    function initDeck() {
      const base = [
        'meteor_shower',
        'meteor_shower',
        'ice_prison',
        'ice_prison',
        'runic_overcharge',
        'thorn_barricade',
        'thorn_barricade',
        'midas_chalice',
        'crystal_pulse',
        'orbital_beam',
        'eclipse_hourglass',
        'runic_overcharge',
      ];
      state.deck = shuffle(base);
      state.hand = [];
      state.discard = [];
      for (let i = 0; i < 4; i++) drawCard();
    }

    function drawCard() {
      if (state.hand.length >= 4) return null;
      if (!state.deck.length) {
        if (!state.discard.length) return null;
        state.deck = shuffle(state.discard);
        state.discard = [];
      }
      const cardId = state.deck.pop();
      const card = { uid: state.nextId++, id: cardId, def: D.SPELL_BY_ID[cardId] };
      state.hand.push(card);
      return card;
    }

    initDeck();

    // Daily mode or Arcane Relic talent starts with a Tribute Draft!
    if ((talents.arc_relic || 0) > 0 || mode === 'daily') {
      openTributeDraft();
    }

    function getUpgradeCost(tower) {
      const base = D.TOWER_BY_ID[tower.typeId];
      const discount = 1 - Math.min(0.45, state.relicMods.upgradeDiscount);
      if (tower.level === 1) return Math.round(base.cost * 0.78 * discount);
      if (tower.level === 2) return Math.round(base.cost * 1.15 * discount);
      return 0;
    }

    function getEvolutionCost(tower, branch) {
      const base = D.TOWER_BY_ID[tower.typeId];
      const evo = base.evolutions?.[branch];
      if (!evo) return 0;
      const discount = 1 - Math.min(0.45, state.relicMods.upgradeDiscount);
      return Math.round(evo.cost * discount);
    }

    function computeTowerStats(tower) {
      const base = D.TOWER_BY_ID[tower.typeId];
      const pad = state.pads[tower.padIndex];
      const evo = tower.evolution ? base.evolutions[tower.evolution] : null;
      const lvlMult = 1 + (tower.level - 1) * 0.42;

      // Support sanctuary aura
      let auraDmg = 0,
        auraRate = 0,
        auraRange = 0,
        auraCrit = 0;
      if (!base.isSupport) {
        for (const other of state.towers) {
          if (other.id === tower.id || other.empTimer > 0) continue;
          const oBase = D.TOWER_BY_ID[other.typeId];
          if (!oBase.isSupport) continue;
          const oRange = oBase.range * (1 + (other.level - 1) * 0.1) + (other.evolution ? 35 : 0);
          if (dist(tower, other) <= oRange) {
            const oEvo = other.evolution ? oBase.evolutions[other.evolution] : null;
            auraDmg = Math.max(
              auraDmg,
              (oEvo?.auraDmg || oBase.auraDmg) * (1 + (other.level - 1) * 0.18),
            );
            auraRate = Math.max(
              auraRate,
              (oEvo?.auraRate || oBase.auraRate) * (1 + (other.level - 1) * 0.18),
            );
            auraRange = Math.max(auraRange, oBase.auraRange || 0);
            auraCrit = Math.max(auraCrit, oEvo?.auraCrit || 0);
          }
        }
      }

      const padRangeBonus = pad?.bonus === 'high' ? 0.18 : 0;
      const padDmgBonus = pad?.bonus === 'rune' ? 0.18 : 0;
      const overRate = state.buffs.overcharge > 0 ? 0.9 : 0;
      const overCrit = state.buffs.overcharge > 0 ? 0.35 : 0;

      const dmg =
        base.dmg *
        lvlMult *
        (evo?.dmgMult || 1) *
        (1 + state.relicMods.dmgBonus + auraDmg + padDmgBonus);
      const range =
        (base.range + (tower.level - 1) * 14 + (evo?.rangeBonus || 0)) *
        (1 + state.relicMods.rangeBonus + auraRange + padRangeBonus);
      const rateDenom =
        (1 + state.relicMods.rateBonus + auraRate + overRate) / (evo?.rateMult || 1);
      const rate = Math.max(0.11, base.rate / Math.max(0.4, rateDenom));
      const splash = (base.splash || 0) + (evo?.splashBonus || 0);
      const chain = (base.chain || 0) + (evo?.chainBonus || 0);
      const critChance = clamp(
        (evo?.critChance ?? base.critChance ?? 0.06) +
          state.relicMods.critBonus +
          auraCrit +
          overCrit,
        0,
        0.95,
      );

      return {
        dmg,
        range,
        rate,
        splash,
        chain,
        critChance,
        armorPierce: evo?.armorPierce ?? base.armorPierce ?? 0,
        armorShred: evo?.armorShred ?? 0,
        multiShot: evo?.multiShot ?? 1,
        stunDur: evo?.stunDur ?? 0,
        stunChance: evo?.stunChance ?? 0,
        slowPct: evo?.slowPct ?? base.slowPct ?? 0,
        slowDur: base.slowDur || 2.8,
        rootDur: evo?.rootDur ?? 0,
        brittleBonus: evo?.brittleBonus ?? 0,
        burnDps: (base.burnDps || 0) * lvlMult * (evo?.burnMult || 1) * (1 + state.relicMods.dotBonus),
        burnDur: evo?.id === 'ash_forge' ? 8.0 : base.burnDur || 0,
        poisonDps:
          (base.poisonDps || 0) * lvlMult * (evo?.poisonMult || 1) * (1 + state.relicMods.dotBonus),
        poisonDur: base.poisonDur || 0,
        poolDps: (evo?.poolDps ?? base.poolDps ?? 0) * lvlMult * (1 + state.relicMods.dotBonus),
        poolDur: evo?.poolDur ?? base.poolDur ?? 0,
        contagious: !!evo?.contagious,
        midasBonus: evo?.midasBonus || 0,
        rampMax: evo?.rampMax ?? base.rampMax ?? 1,
        beamTargets: evo?.beamTargets ?? 1,
        spiritBonus: evo?.spiritBonus ?? base.spiritBonus ?? 1,
        bossBonus: (evo?.bossBonus ?? 1) + state.relicMods.bossBonus,
        reveal: !!(base.reveal || evo?.reveal),
        buffed: auraDmg > 0 || state.buffs.overcharge > 0,
      };
    }

    function placeTower(padIndex, typeId) {
      if (state.status !== 'playing') return { ok: false, reason: 'ended' };
      const pad = state.pads[padIndex];
      const base = D.TOWER_BY_ID[typeId];
      if (!pad || pad.towerId !== null || !base) return { ok: false, reason: 'invalid' };
      if (state.gold < base.cost) return { ok: false, reason: 'gold' };
      state.gold -= base.cost;
      const tower = {
        id: state.nextId++,
        padIndex,
        typeId,
        x: pad.x,
        y: pad.y,
        level: 1,
        evolution: null,
        invested: base.cost,
        cooldown: 0.1,
        angle: -Math.PI / 2,
        recoil: 0,
        targetMode: 'first', // first | strong | last | close
        empTimer: 0,
        kills: 0,
        damageDealt: 0,
        beamTargetId: null,
        beamRamp: 0,
      };
      pad.towerId = tower.id;
      state.towers.push(tower);
      emit('build', { x: tower.x, y: tower.y, color: base.color, towerId: tower.id });
      return { ok: true, tower };
    }

    function upgradeTower(towerId) {
      const tower = state.towers.find((t) => t.id === towerId);
      if (!tower || tower.level >= 3) return { ok: false, reason: 'max' };
      const cost = getUpgradeCost(tower);
      if (state.gold < cost) return { ok: false, reason: 'gold' };
      state.gold -= cost;
      tower.level += 1;
      tower.invested += cost;
      emit('upgrade', { x: tower.x, y: tower.y, level: tower.level, color: D.TOWER_BY_ID[tower.typeId].color });
      return { ok: true, tower };
    }

    function evolveTower(towerId, branch) {
      const tower = state.towers.find((t) => t.id === towerId);
      if (!tower || tower.level !== 3 || tower.evolution) return { ok: false, reason: 'locked' };
      const cost = getEvolutionCost(tower, branch);
      if (!cost || state.gold < cost) return { ok: false, reason: 'gold' };
      state.gold -= cost;
      tower.level = 4;
      tower.evolution = branch;
      tower.invested += cost;
      const evo = D.TOWER_BY_ID[tower.typeId].evolutions[branch];
      emit('evolve', { x: tower.x, y: tower.y, name: evo.name, color: D.TOWER_BY_ID[tower.typeId].color });
      return { ok: true, tower };
    }

    function sellTower(towerId) {
      const idx = state.towers.findIndex((t) => t.id === towerId);
      if (idx < 0) return { ok: false };
      const tower = state.towers[idx];
      const refund = Math.round(tower.invested * 0.75);
      state.gold += refund;
      state.pads[tower.padIndex].towerId = null;
      state.towers.splice(idx, 1);
      emit('sell', { x: tower.x, y: tower.y, refund });
      return { ok: true, refund };
    }

    function cycleTargetMode(towerId) {
      const tower = state.towers.find((t) => t.id === towerId);
      if (!tower) return null;
      const modes = ['first', 'strong', 'last', 'close'];
      tower.targetMode = modes[(modes.indexOf(tower.targetMode) + 1) % modes.length];
      return tower.targetMode;
    }

    function getSpellCost(card) {
      return Math.max(1, card.def.mana - state.relicMods.manaDiscount);
    }

    function playCard(handIndex, x, y) {
      if (state.status !== 'playing') return { ok: false, reason: 'ended' };
      const card = state.hand[handIndex];
      if (!card) return { ok: false, reason: 'missing' };
      const cost = getSpellCost(card);
      if (state.mana < cost) return { ok: false, reason: 'mana' };

      const def = card.def;
      state.mana -= cost;

      if (def.id === 'meteor_shower') {
        const baseDmg = 135 + state.wave * 24;
        for (const e of state.enemies) {
          if (e.dead) continue;
          if (dist(e, { x, y }) <= def.radius) {
            damageEnemy(e, baseDmg, 'fire', null, { armorPierce: 0.35, burnDps: 24, burnDur: 4.5 });
          }
        }
        state.pools.push({ x, y, radius: def.radius * 0.72, dps: 22 + state.wave * 3, element: 'fire', ttl: 4.0, maxTtl: 4.0 });
        emit('spell', { spell: def.id, x, y, radius: def.radius, color: def.color });
      } else if (def.id === 'ice_prison') {
        const baseDmg = 55 + state.wave * 10;
        for (const e of state.enemies) {
          if (e.dead) continue;
          if (dist(e, { x, y }) <= def.radius) {
            e.rootTimer = Math.max(e.rootTimer, e.def.boss ? 1.5 : 3.8);
            e.slowTimer = Math.max(e.slowTimer, 5.5);
            e.slowPct = Math.max(e.slowPct, 0.65);
            e.brittleTimer = Math.max(e.brittleTimer, 5.5);
            damageEnemy(e, baseDmg, 'ice', null, {});
          }
        }
        emit('spell', { spell: def.id, x, y, radius: def.radius, color: def.color });
      } else if (def.id === 'runic_overcharge') {
        state.buffs.overcharge = Math.max(state.buffs.overcharge, def.duration);
        for (const t of state.towers) t.empTimer = 0;
        emit('spell', { spell: def.id, x: D.WORLD_W / 2, y: D.WORLD_H / 2, color: def.color });
      } else if (def.id === 'thorn_barricade') {
        const snap = nearestPointOnPaths(pathMetrics, x, y);
        state.barricades.push({
          id: state.nextId++,
          x: snap.x,
          y: snap.y,
          hp: 260 + state.wave * 45,
          maxHp: 260 + state.wave * 45,
          radius: 44,
          ttl: 14,
        });
        emit('spell', { spell: def.id, x: snap.x, y: snap.y, radius: 44, color: def.color });
      } else if (def.id === 'midas_chalice') {
        state.buffs.midas = Math.max(state.buffs.midas, def.duration);
        state.gold += 25;
        emit('spell', { spell: def.id, x: D.WORLD_W / 2, y: D.WORLD_H / 2, color: def.color });
      } else if (def.id === 'crystal_pulse') {
        state.crystalHp = Math.min(state.crystalMax, state.crystalHp + 3);
        const c = state.map.crystal;
        for (const e of state.enemies) {
          if (e.dead) continue;
          if (dist(e, c) <= 240) {
            e.progress = Math.max(0, e.progress - (e.def.boss ? 45 : 135));
            damageEnemy(e, 85 + state.wave * 15, 'solar', null, { armorPierce: 0.5 });
          }
        }
        emit('spell', { spell: def.id, x: c.x, y: c.y, radius: 240, color: def.color });
      } else if (def.id === 'orbital_beam') {
        const baseDmg = 240 + state.wave * 38;
        for (const e of state.enemies) {
          if (e.dead) continue;
          if (dist(e, { x, y }) <= def.radius) {
            e.revealedTimer = Math.max(e.revealedTimer, 8);
            damageEnemy(e, baseDmg, 'solar', null, { armorPierce: 1.0, armorShred: 0.35 });
          }
        }
        emit('spell', { spell: def.id, x, y, radius: def.radius, color: def.color });
      } else if (def.id === 'eclipse_hourglass') {
        state.buffs.timeSlow = Math.max(state.buffs.timeSlow, def.duration);
        for (const t of state.towers) t.empTimer = 0;
        emit('spell', { spell: def.id, x: D.WORLD_W / 2, y: D.WORLD_H / 2, color: def.color });
      }

      state.hand.splice(handIndex, 1);
      state.discard.push(card.id);
      drawCard();
      return { ok: true, spell: def.id };
    }

    function openTributeDraft() {
      const owned = new Set(state.relics.map((r) => r.id));
      const pool = D.RELIC_CARDS.filter((r) => !owned.has(r.id));
      const source = pool.length >= 3 ? pool : D.RELIC_CARDS;
      state.pendingTribute = shuffle(source).slice(0, 3);
      emit('tribute_open', { count: state.pendingTribute.length });
    }

    function chooseTribute(relicId) {
      if (!state.pendingTribute) return { ok: false };
      const relic = state.pendingTribute.find((r) => r.id === relicId);
      if (!relic) return { ok: false };
      state.relics.push(relic);
      const ef = relic.effect;
      if (ef.dmgBonus) state.relicMods.dmgBonus += ef.dmgBonus;
      if (ef.rateBonus) state.relicMods.rateBonus += ef.rateBonus;
      if (ef.rangeBonus) state.relicMods.rangeBonus += ef.rangeBonus;
      if (ef.critBonus) state.relicMods.critBonus += ef.critBonus;
      if (ef.synergyBonus) state.relicMods.synergyBonus += ef.synergyBonus;
      if (ef.goldMult) state.relicMods.goldMult += ef.goldMult;
      if (ef.manaRegenBonus) state.relicMods.manaRegenBonus += ef.manaRegenBonus;
      if (ef.upgradeDiscount) state.relicMods.upgradeDiscount += ef.upgradeDiscount;
      if (ef.manaDiscount) state.relicMods.manaDiscount += ef.manaDiscount;
      if (ef.waveHeal) state.relicMods.waveHeal += ef.waveHeal;
      if (ef.dotBonus) state.relicMods.dotBonus += ef.dotBonus;
      if (ef.slowVuln) state.relicMods.slowVuln += ef.slowVuln;
      if (ef.bossBonus) state.relicMods.bossBonus += ef.bossBonus;
      if (ef.killManaBonus) state.relicMods.killManaBonus += ef.killManaBonus;
      if (ef.instantGold) state.gold += ef.instantGold;
      if (ef.instantMana) state.mana = Math.min(state.manaMax, state.mana + ef.instantMana);
      if (ef.instantHeal) state.crystalHp = Math.min(state.crystalMax, state.crystalHp + ef.instantHeal);
      state.pendingTribute = null;
      emit('tribute_pick', { relic: relic.name, color: relic.color });
      return { ok: true, relic };
    }

    function spawnEnemy(typeId, pathIdx, progress = 0, scale = 1, mutator = null) {
      const def = D.ENEMIES[typeId];
      if (!def) return null;
      const metric = pathMetrics[pathIdx % pathMetrics.length];
      const pos = samplePath(metric, progress);
      const hp = Math.round(def.hp * scale * (mutator?.hpMult || 1));
      const armor = clamp(def.armor + (mutator?.armorAdd || 0), 0, 0.72);
      const shieldMax = def.shieldMax ? Math.round(def.shieldMax * scale) : 0;
      const enemy = {
        id: state.nextId++,
        typeId,
        def,
        pathIdx: pathIdx % pathMetrics.length,
        progress,
        x: pos.x,
        y: pos.y,
        angle: pos.angle,
        hp,
        maxHp: hp,
        shield: shieldMax,
        shieldMax,
        armor,
        shred: 0,
        speed: def.speed * (mutator?.speedMult || 1),
        gold: Math.round(def.gold * (mutator?.goldMult || 1)),
        dead: false,
        phase2Triggered: false,
        empCd: def.empInterval || 0,
        burnDps: 0,
        burnTimer: 0,
        poisonDps: 0,
        poisonTimer: 0,
        contagious: false,
        midasMark: 0,
        slowPct: 0,
        slowTimer: 0,
        rootTimer: 0,
        stunTimer: 0,
        brittleTimer: 0,
        revealedTimer: 0,
        hitFlash: 0,
        walkPhase: rng() * Math.PI * 2,
      };
      state.enemies.push(enemy);
      return enemy;
    }

    function startNextWave(early = false) {
      if (state.status !== 'playing' || state.pendingTribute) return { ok: false };
      if (state.waveActive && !early) return { ok: false };
      if (state.mode !== 'endless' && state.wave >= state.maxWaves) return { ok: false };

      let bonusGold = 0;
      if (early && !state.waveActive && state.wave > 0 && state.betweenTimer > 0.5) {
        bonusGold = Math.round(12 + state.betweenTimer * 3.5);
        state.gold += bonusGold;
        state.mana = Math.min(state.manaMax, state.mana + 1.5);
        emit('early_call', { bonusGold });
      }

      state.wave += 1;
      state.waveActive = true;
      state.betweenTimer = 0;
      const plan = D.buildWave(state.wave, state.map, state.mode);
      state.mutator = plan.mutator;

      let cursor = 0.2;
      let laneCounter = 0;
      for (const grp of plan.groups) {
        for (let i = 0; i < grp.count; i++) {
          state.spawnQueue.push({
            at: state.time + cursor,
            type: grp.type,
            pathIdx: laneCounter % pathMetrics.length,
            scale: plan.scale,
            mutator: plan.mutator,
          });
          laneCounter++;
          cursor += grp.interval;
        }
        cursor += 0.7;
      }

      // Sanctuary Arcane Vault wave gold
      for (const t of state.towers) {
        const evo = t.evolution ? D.TOWER_BY_ID[t.typeId].evolutions[t.evolution] : null;
        if (evo?.waveGold) state.gold += evo.waveGold;
      }

      emit('wave_start', {
        wave: state.wave,
        isBoss: plan.isBoss,
        mutator: plan.mutator?.name || null,
        bonusGold,
      });
      return { ok: true, wave: state.wave, bonusGold };
    }

    function triggerSynergy(synergy, target, baseDmg, sourceTower) {
      state.combos += 1;
      state.score += 120;
      const mult = synergy.bonusMult * (1 + state.relicMods.synergyBonus);
      const comboDmg = Math.max(28, baseDmg * mult);
      for (const e of state.enemies) {
        if (e.dead) continue;
        if (dist(e, target) <= synergy.radius) {
          if (synergy.shred) e.shred = Math.min(0.65, e.shred + synergy.shred);
          if (synergy.stun) e.stunTimer = Math.max(e.stunTimer, e.def.boss ? synergy.stun * 0.4 : synergy.stun);
          applyRawDamage(e, comboDmg, sourceTower, false, synergy.color);
        }
      }
      emit('synergy', {
        id: synergy.id,
        name: synergy.name,
        x: target.x,
        y: target.y,
        radius: synergy.radius,
        color: synergy.color,
        dmg: Math.round(comboDmg),
      });
    }

    function applyRawDamage(enemy, amount, sourceTower, isCrit, color) {
      if (enemy.dead || amount <= 0) return;
      let rem = amount;
      if (enemy.shield > 0) {
        const absorbed = Math.min(enemy.shield, rem);
        enemy.shield -= absorbed;
        rem -= absorbed;
      }
      enemy.hp -= rem;
      enemy.hitFlash = 0.12;
      state.totalDamage += amount;
      if (sourceTower) sourceTower.damageDealt += amount;

      if (isCrit || amount >= 40) {
        emit('hit_text', {
          x: enemy.x + (rng() - 0.5) * 14,
          y: enemy.y - enemy.def.radius - 6,
          text: `${Math.round(amount)}${isCrit ? '!' : ''}`,
          color: isCrit ? '#ffe566' : color || '#ffffff',
          big: isCrit,
        });
      }

      // Boss Phase II at 50% HP
      if (enemy.def.boss && !enemy.phase2Triggered && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
        enemy.phase2Triggered = true;
        if (enemy.def.phase2Armor) enemy.armor = Math.max(enemy.armor, enemy.def.phase2Armor);
        if (enemy.def.phase2Summon) {
          for (let i = 0; i < enemy.def.phase2Summon.count; i++) {
            spawnEnemy(
              enemy.def.phase2Summon.type,
              enemy.pathIdx,
              Math.max(0, enemy.progress - 18 - i * 16),
              1 + state.wave * 0.14,
              state.mutator,
            );
          }
        }
        if (enemy.def.phase2Emp) {
          const near = state.towers
            .slice()
            .sort((a, b) => dist(a, enemy) - dist(b, enemy))
            .slice(0, enemy.def.phase2Emp);
          for (const t of near) t.empTimer = Math.max(t.empTimer, 2.8);
        }
        emit('boss_phase2', {
          name: enemy.def.name,
          text: enemy.def.phase2Text,
          x: enemy.x,
          y: enemy.y,
        });
      }

      if (enemy.hp <= 0) {
        killEnemy(enemy, sourceTower);
      }
    }

    function damageEnemy(enemy, rawDmg, element, sourceTower, mods = {}) {
      if (enemy.dead) return;
      let dmg = rawDmg;

      // Crit
      let isCrit = false;
      if (mods.critChance && rng() < mods.critChance) {
        dmg *= 1.85;
        isCrit = true;
      }

      // Bonuses
      if (enemy.def.spirit && mods.spiritBonus) dmg *= mods.spiritBonus;
      if ((enemy.def.boss || enemy.def.heavy) && mods.bossBonus) dmg *= mods.bossBonus;
      if (enemy.brittleTimer > 0) dmg *= 1.3;
      if ((enemy.slowTimer > 0 || enemy.rootTimer > 0) && state.relicMods.slowVuln) {
        dmg *= 1 + state.relicMods.slowVuln;
      }

      // Armor calculation
      const effArmor = Math.max(0, enemy.armor - enemy.shred) * (1 - (mods.armorPierce || 0));
      dmg *= 1 - effArmor;

      // Apply statuses BEFORE synergy check
      if (mods.armorShred) enemy.shred = Math.min(0.65, enemy.shred + mods.armorShred);
      if (mods.slowPct) {
        enemy.slowPct = Math.max(enemy.slowPct, mods.slowPct);
        enemy.slowTimer = Math.max(enemy.slowTimer, mods.slowDur || 2.8);
      }
      if (mods.rootDur) {
        enemy.rootTimer = Math.max(enemy.rootTimer, enemy.def.boss ? mods.rootDur * 0.35 : mods.rootDur);
      }
      if (mods.brittleBonus) enemy.brittleTimer = Math.max(enemy.brittleTimer, 3.2);
      if (mods.stunDur) {
        enemy.stunTimer = Math.max(enemy.stunTimer, enemy.def.boss ? mods.stunDur * 0.3 : mods.stunDur);
      } else if (mods.stunChance && rng() < mods.stunChance) {
        enemy.stunTimer = Math.max(enemy.stunTimer, enemy.def.boss ? 0.25 : 0.65);
      }
      if (mods.burnDps) {
        enemy.burnDps = Math.max(enemy.burnDps, mods.burnDps);
        enemy.burnTimer = Math.max(enemy.burnTimer, mods.burnDur || 3.5);
      }
      if (mods.poisonDps) {
        enemy.poisonDps = Math.max(enemy.poisonDps, mods.poisonDps);
        enemy.poisonTimer = Math.max(enemy.poisonTimer, mods.poisonDur || 4.5);
        if (mods.contagious) enemy.contagious = true;
      }
      if (mods.midasBonus) {
        enemy.midasMark = Math.max(enemy.midasMark, mods.midasBonus);
      }

      // Check Elemental Synergy Combos!
      if (element === 'fire' && (enemy.slowTimer > 0 || enemy.rootTimer > 0)) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - 1.2);
        triggerSynergy(D.SYNERGIES.thermal_shatter, enemy, dmg, sourceTower);
      } else if (element === 'ice' && enemy.burnTimer > 0) {
        enemy.burnTimer = Math.max(0, enemy.burnTimer - 1.2);
        triggerSynergy(D.SYNERGIES.thermal_shatter, enemy, dmg, sourceTower);
      } else if (element === 'lightning' && enemy.poisonTimer > 0) {
        enemy.poisonTimer = Math.max(0, enemy.poisonTimer - 1.5);
        triggerSynergy(D.SYNERGIES.voltaic_overload, enemy, dmg, sourceTower);
      } else if (element === 'fire' && enemy.poisonTimer > 0) {
        enemy.poisonTimer = Math.max(0, enemy.poisonTimer - 1.5);
        triggerSynergy(D.SYNERGIES.toxic_ignition, enemy, dmg, sourceTower);
      } else if ((element === 'solar' || element === 'lightning') && enemy.shred < 0.2 && enemy.shield > 0) {
        triggerSynergy(D.SYNERGIES.runic_eclipse, enemy, dmg, sourceTower);
      }

      applyRawDamage(enemy, dmg, sourceTower, isCrit, D.ELEMENTS[element]?.color);
    }

    function killEnemy(enemy, sourceTower) {
      if (enemy.dead) return;
      enemy.dead = true;
      state.kills += 1;
      if (sourceTower) sourceTower.kills += 1;

      const midasMult = (state.buffs.midas > 0 ? 2 : 1) * (1 + enemy.midasMark + state.relicMods.goldMult);
      const reward = Math.max(1, Math.round(enemy.gold * midasMult));
      state.gold += reward;
      state.score += enemy.def.boss ? 1200 : 35 + state.wave * 4;
      state.mana = Math.min(
        state.manaMax,
        state.mana + (enemy.def.boss ? 3.5 : 0.24) * (1 + state.relicMods.killManaBonus),
      );

      emit('kill', {
        x: enemy.x,
        y: enemy.y,
        gold: reward,
        color: enemy.def.accent,
        boss: !!enemy.def.boss,
      });

      // Split broodmother
      if (enemy.def.splitCount) {
        for (let i = 0; i < enemy.def.splitCount; i++) {
          spawnEnemy(
            'spiderling',
            enemy.pathIdx,
            Math.max(0, enemy.progress - i * 12),
            1 + state.wave * 0.1,
            state.mutator,
          );
        }
      }

      // Contagious poison burst
      if (enemy.contagious && enemy.poisonTimer > 0) {
        for (const other of state.enemies) {
          if (other.dead || other.id === enemy.id) continue;
          if (dist(other, enemy) <= 95) {
            other.poisonDps = Math.max(other.poisonDps, enemy.poisonDps * 0.9);
            other.poisonTimer = Math.max(other.poisonTimer, 4.0);
            other.contagious = true;
          }
        }
        emit('explosion', { x: enemy.x, y: enemy.y, radius: 95, color: '#6ee663' });
      }

      // Volatile death blast (damages nearby monsters too!)
      if (enemy.def.explodeOnDeath) {
        const blast = 45 + state.wave * 10;
        for (const other of state.enemies) {
          if (other.dead || other.id === enemy.id) continue;
          if (dist(other, enemy) <= 82) {
            applyRawDamage(other, blast, sourceTower, false, '#ff8833');
          }
        }
        emit('explosion', { x: enemy.x, y: enemy.y, radius: 82, color: '#ff7038' });
      }
    }

    function pickTargets(tower, stats, count = 1) {
      const base = D.TOWER_BY_ID[tower.typeId];
      const candidates = [];
      for (const e of state.enemies) {
        if (e.dead) continue;
        if (e.def.flying && !base.canHitAir) continue;
        if (e.def.stealth && e.revealedTimer <= 0 && !stats.reveal) continue;
        const d = dist(tower, e);
        if (d <= stats.range) candidates.push({ e, d });
      }
      if (!candidates.length) return [];
      candidates.sort((a, b) => {
        if (tower.targetMode === 'strong') return b.e.hp + b.e.shield - (a.e.hp + a.e.shield);
        if (tower.targetMode === 'last') return a.e.progress - b.e.progress;
        if (tower.targetMode === 'close') return a.d - b.d;
        return b.e.progress - a.e.progress; // first
      });
      return candidates.slice(0, count).map((c) => c.e);
    }

    function finishRun(won) {
      if (state.status !== 'playing') return;
      state.status = won ? 'victory' : 'defeat';
      const shardMult = 1 + (talents.grd_shards || 0) * 0.2;
      const baseShards = won ? 55 + state.wave * 4 : 12 + state.wave * 3;
      state.shardsEarned = Math.round(baseShards * shardMult);
      const hpRatio = state.crystalHp / state.crystalMax;
      state.stars = won ? (hpRatio >= 0.85 ? 3 : hpRatio >= 0.5 ? 2 : 1) : 0;
      emit(won ? 'victory' : 'defeat', {
        shards: state.shardsEarned,
        stars: state.stars,
        wave: state.wave,
        score: state.score,
      });
    }

    function step(rawDt) {
      if (state.paused || state.status !== 'playing' || state.pendingTribute) return;
      const dt = Math.min(0.05, rawDt) * state.speed;
      state.time += dt;
      state.beams = [];

      // Passive Mana regeneration + Sanctuary Vault bonus
      let vaultMana = 0;
      for (const t of state.towers) {
        const evo = t.evolution ? D.TOWER_BY_ID[t.typeId].evolutions[t.evolution] : null;
        if (evo?.manaRegen) vaultMana += evo.manaRegen;
      }
      const manaRate = (0.34 + vaultMana) * (1 + state.relicMods.manaRegenBonus);
      state.mana = Math.min(state.manaMax, state.mana + manaRate * dt);

      // Decay global buffs
      state.buffs.overcharge = Math.max(0, state.buffs.overcharge - dt);
      state.buffs.midas = Math.max(0, state.buffs.midas - dt);
      state.buffs.timeSlow = Math.max(0, state.buffs.timeSlow - dt);

      // Process spawn queue
      while (state.spawnQueue.length && state.spawnQueue[0].at <= state.time) {
        const item = state.spawnQueue.shift();
        spawnEnemy(item.type, item.pathIdx, 0, item.scale, item.mutator);
      }

      // Reveal stealth enemies inside reveal towers
      for (const t of state.towers) {
        if (t.empTimer > 0) continue;
        const st = computeTowerStats(t);
        if (!st.reveal) continue;
        for (const e of state.enemies) {
          if (!e.dead && e.def.stealth && dist(t, e) <= st.range) {
            e.revealedTimer = Math.max(e.revealedTimer, 1.5);
          }
        }
      }

      // Update Towers
      for (const t of state.towers) {
        t.recoil = Math.max(0, t.recoil - dt * 5);
        if (t.empTimer > 0) {
          t.empTimer = Math.max(0, t.empTimer - dt);
          continue;
        }
        const base = D.TOWER_BY_ID[t.typeId];
        if (base.isSupport) continue;
        const stats = computeTowerStats(t);

        // Continuous Solar Beam
        if (base.beam) {
          const targets = pickTargets(t, stats, stats.beamTargets);
          if (targets.length) {
            const primary = targets[0];
            t.angle = Math.atan2(primary.y - t.y, primary.x - t.x);
            if (t.beamTargetId === primary.id) {
              t.beamRamp = Math.min(stats.rampMax, t.beamRamp + dt * 0.95);
            } else {
              t.beamTargetId = primary.id;
              t.beamRamp = 1;
            }
            for (const target of targets) {
              state.beams.push({
                x1: t.x,
                y1: t.y - 14,
                x2: target.x,
                y2: target.y,
                color: base.color,
                width: 2.5 + t.beamRamp * 1.4,
              });
            }
            t.cooldown -= dt;
            if (t.cooldown <= 0) {
              t.cooldown = stats.rate;
              for (const target of targets) {
                damageEnemy(target, stats.dmg * t.beamRamp, base.element, t, stats);
              }
              emit('shoot', { towerType: t.typeId, x: t.x, y: t.y });
            }
          } else {
            t.beamTargetId = null;
            t.beamRamp = Math.max(1, t.beamRamp - dt * 2);
          }
          continue;
        }

        t.cooldown -= dt;
        if (t.cooldown > 0) continue;

        const targets = pickTargets(t, stats, stats.multiShot);
        if (!targets.length) continue;

        const lead = targets[0];
        t.angle = Math.atan2(lead.y - t.y, lead.x - t.x);
        t.cooldown = stats.rate;
        t.recoil = 1;

        if (base.cone) {
          // Dragon Pyre flame cone
          const coneHalf = 0.56;
          for (const e of state.enemies) {
            if (e.dead) continue;
            const d = dist(t, e);
            if (d > stats.range) continue;
            let diff = Math.atan2(e.y - t.y, e.x - t.x) - t.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= coneHalf) {
              damageEnemy(e, stats.dmg, base.element, t, stats);
            }
          }
          emit('flame_cone', { x: t.x, y: t.y, angle: t.angle, range: stats.range, color: base.color });
          emit('shoot', { towerType: t.typeId, x: t.x, y: t.y });
        } else if (stats.chain > 0) {
          // Tesla Chain Lightning
          const hit = new Set();
          let cur = lead;
          let prev = { x: t.x, y: t.y - 16 };
          let chainDmg = stats.dmg;
          for (let bounce = 0; bounce < stats.chain && cur; bounce++) {
            hit.add(cur.id);
            state.beams.push({
              x1: prev.x,
              y1: prev.y,
              x2: cur.x,
              y2: cur.y,
              color: '#73e8ff',
              lightning: true,
              width: 3 - bounce * 0.25,
            });
            damageEnemy(cur, chainDmg, base.element, t, stats);
            prev = { x: cur.x, y: cur.y };
            chainDmg *= 0.88;
            // Find next unhit enemy
            let best = null,
              bestD = base.chainRange || 120;
            for (const cand of state.enemies) {
              if (cand.dead || hit.has(cand.id)) continue;
              const d = dist(prev, cand);
              if (d <= bestD) {
                bestD = d;
                best = cand;
              }
            }
            cur = best;
          }
          emit('shoot', { towerType: t.typeId, x: t.x, y: t.y });
        } else {
          // Projectile towers (Ballista, Mortar, Frost, Alchemist)
          for (const tgt of targets) {
            state.projectiles.push({
              id: state.nextId++,
              typeId: t.typeId,
              towerId: t.id,
              element: base.element,
              color: base.color,
              x: t.x + Math.cos(t.angle) * 14,
              y: t.y + Math.sin(t.angle) * 14 - 8,
              tx: tgt.x,
              ty: tgt.y,
              targetId: tgt.id,
              speed: base.projSpeed || 480,
              arc: base.id === 'mortar' || base.id === 'alchemist',
              progress: 0,
              sx: t.x,
              sy: t.y - 8,
              stats,
            });
          }
          emit('shoot', { towerType: t.typeId, x: t.x, y: t.y });
        }
      }

      // Update Projectiles
      for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const p = state.projectiles[i];
        const target = state.enemies.find((e) => e.id === p.targetId && !e.dead);
        if (target) {
          p.tx = target.x;
          p.ty = target.y;
        }
        const totalD = Math.max(10, Math.hypot(p.tx - p.sx, p.ty - p.sy));
        p.progress += (p.speed * dt) / totalD;
        if (p.progress >= 1) {
          const sourceTower = state.towers.find((t) => t.id === p.towerId) || null;
          if (p.stats.splash > 0) {
            for (const e of state.enemies) {
              if (e.dead) continue;
              if (e.def.flying && !D.TOWER_BY_ID[p.typeId].canHitAir) continue;
              if (dist(e, { x: p.tx, y: p.ty }) <= p.stats.splash) {
                damageEnemy(e, p.stats.dmg, p.element, sourceTower, p.stats);
              }
            }
            if (p.stats.poolDps > 0) {
              state.pools.push({
                x: p.tx,
                y: p.ty,
                radius: p.stats.splash * 0.85,
                dps: p.stats.poolDps,
                element: p.element,
                ttl: p.stats.poolDur,
                maxTtl: p.stats.poolDur,
                towerId: p.towerId,
              });
            }
            emit('explosion', { x: p.tx, y: p.ty, radius: p.stats.splash, color: p.color });
          } else if (target) {
            damageEnemy(target, p.stats.dmg, p.element, sourceTower, p.stats);
          }
          state.projectiles.splice(i, 1);
        } else {
          p.x = p.sx + (p.tx - p.sx) * p.progress;
          p.y =
            p.sy +
            (p.ty - p.sy) * p.progress -
            (p.arc ? Math.sin(p.progress * Math.PI) * 52 : 0);
        }
      }

      // Update Acid / Fire Pools
      for (let i = state.pools.length - 1; i >= 0; i--) {
        const pool = state.pools[i];
        pool.ttl -= dt;
        if (pool.ttl <= 0) {
          state.pools.splice(i, 1);
          continue;
        }
        const src = state.towers.find((t) => t.id === pool.towerId) || null;
        for (const e of state.enemies) {
          if (e.dead || e.def.flying) continue;
          if (dist(e, pool) <= pool.radius) {
            if (pool.element === 'poison') {
              e.poisonDps = Math.max(e.poisonDps, pool.dps);
              e.poisonTimer = Math.max(e.poisonTimer, 1.4);
            } else {
              e.burnDps = Math.max(e.burnDps, pool.dps);
              e.burnTimer = Math.max(e.burnTimer, 1.4);
            }
            applyRawDamage(e, pool.dps * 0.45 * dt, src, false, pool.element === 'fire' ? '#ff7038' : '#6ee663');
          }
        }
      }

      // Update Barricades
      for (let i = state.barricades.length - 1; i >= 0; i--) {
        const b = state.barricades[i];
        b.ttl -= dt;
        if (b.ttl <= 0 || b.hp <= 0) {
          state.barricades.splice(i, 1);
        }
      }

      // Update Enemies
      for (let i = state.enemies.length - 1; i >= 0; i--) {
        const e = state.enemies[i];
        if (e.dead) {
          state.enemies.splice(i, 1);
          continue;
        }
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.revealedTimer = Math.max(0, e.revealedTimer - dt);
        e.brittleTimer = Math.max(0, e.brittleTimer - dt);
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowPct = 0;
        e.rootTimer = Math.max(0, e.rootTimer - dt);
        e.stunTimer = Math.max(0, e.stunTimer - dt);

        // Regeneration & Shield regen
        if (e.def.regen && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.def.regen * dt);

        // DoTs
        if (e.burnTimer > 0) {
          e.burnTimer -= dt;
          applyRawDamage(e, e.burnDps * dt, null, false, '#ff7038');
          if (e.dead) continue;
        }
        if (e.poisonTimer > 0) {
          e.poisonTimer -= dt;
          applyRawDamage(e, e.poisonDps * dt, null, false, '#6ee663');
          if (e.dead) continue;
        }

        // Saboteur EMP
        if (e.def.empInterval && e.stunTimer <= 0) {
          e.empCd -= dt;
          if (e.empCd <= 0) {
            const near = state.towers
              .filter((t) => t.empTimer <= 0 && dist(t, e) <= e.def.empRange)
              .sort((a, b) => dist(a, e) - dist(b, e))[0];
            if (near) {
              near.empTimer = e.def.empDur;
              e.empCd = e.def.empInterval;
              emit('emp', { x1: e.x, y1: e.y, x2: near.x, y2: near.y });
            } else {
              e.empCd = 0.6;
            }
          }
        }

        // Barricade collision (ground only)
        let blocked = false;
        if (!e.def.flying) {
          for (const b of state.barricades) {
            if (dist(e, b) <= b.radius) {
              blocked = true;
              b.hp -= (e.def.boss ? 55 : 22) * dt;
              e.poisonDps = Math.max(e.poisonDps, 14 + state.wave * 2);
              e.poisonTimer = Math.max(e.poisonTimer, 2.0);
              applyRawDamage(e, (16 + state.wave * 2.5) * dt, null, false, '#6ee663');
              break;
            }
          }
        }
        if (e.dead) continue;

        // Movement
        if (e.stunTimer <= 0 && e.rootTimer <= 0 && !blocked) {
          let spd = e.speed;
          // Herald haste aura
          for (const other of state.enemies) {
            if (!other.dead && other.def.hasteAura && dist(e, other) <= other.def.hasteRange) {
              spd *= 1 + other.def.hasteAura;
              break;
            }
          }
          if (e.slowPct > 0) spd *= 1 - e.slowPct;
          if (state.buffs.timeSlow > 0) spd *= 0.45;

          const metric = pathMetrics[e.pathIdx];
          e.progress += spd * dt;
          e.walkPhase += dt * (spd * 0.14);
          const pos = samplePath(metric, e.progress);
          e.x = pos.x;
          e.y = pos.y;
          e.angle = pos.angle;

          if (e.progress >= metric.total) {
            state.crystalHp = Math.max(0, state.crystalHp - e.def.damage);
            e.dead = true;
            emit('crystal_hit', { damage: e.def.damage, hp: state.crystalHp });
            if (state.crystalHp <= 0) {
              finishRun(false);
              return;
            }
          }
        }
      }

      // Check wave clear
      if (state.waveActive && !state.spawnQueue.length && !state.enemies.length) {
        state.waveActive = false;
        const waveBonus = 24 + state.wave * 6;
        state.gold += waveBonus;
        if (state.relicMods.waveHeal && state.wave % 2 === 0) {
          state.crystalHp = Math.min(state.crystalMax, state.crystalHp + state.relicMods.waveHeal);
        }
        emit('wave_clear', { wave: state.wave, bonus: waveBonus });

        if (state.mode !== 'endless' && state.wave >= state.maxWaves) {
          finishRun(true);
          return;
        }
        // Every 2 waves, offer Roguelike Tribute Relic Draft!
        if (state.wave % 2 === 0) {
          openTributeDraft();
        }
        state.betweenTimer = 11.0;
      }

      if (!state.waveActive && state.wave > 0 && !state.pendingTribute) {
        state.betweenTimer -= dt;
        if (state.betweenTimer <= 0) {
          startNextWave(false);
        }
      }
    }

    function drainEvents() {
      const out = state.events.slice();
      state.events.length = 0;
      return out;
    }

    return {
      state,
      pathMetrics,
      placeTower,
      upgradeTower,
      evolveTower,
      sellTower,
      cycleTargetMode,
      getUpgradeCost,
      getEvolutionCost,
      computeTowerStats,
      getSpellCost,
      playCard,
      chooseTribute,
      startNextWave,
      step,
      drainEvents,
    };
  }

  return { createEngine, samplePath, buildPathMetrics, nearestPointOnPaths };
});
