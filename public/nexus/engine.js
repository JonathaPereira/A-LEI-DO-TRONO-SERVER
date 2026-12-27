(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.NexusEngine = factory(root.NexusData);
  }
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 0x1234567;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function classMultiplier(attackerClassId, defenderClassId) {
    const cls = D.CLASS_BY_ID[attackerClassId];
    if (!cls) return 1;
    if (cls.strongAgainst === defenderClassId) return 1.25;
    if (cls.weakAgainst === defenderClassId) return 0.85;
    return 1;
  }

  function buildUnit(heroId, team, slot, opts = {}) {
    const def = D.HERO_BY_ID[heroId] || D.HEROES[0];
    const scale = opts.scale || 1;
    const gems = (opts.gems || []).map((id) => D.GEM_BY_ID[id]).filter(Boolean);
    let atkBonus = 0,
      hpBonus = 0,
      enBonus = 0,
      critBonus = 0;
    for (const g of gems) {
      if (g.stat === 'attack') atkBonus += g.pct;
      if (g.stat === 'hp') hpBonus += g.pct;
      if (g.stat === 'energy') enBonus += g.flat;
      if (g.stat === 'crit') critBonus += g.pct;
    }
    const maxHp = Math.round(def.hp * scale * (1 + hpBonus));
    const attack = Math.round(def.attack * scale * (1 + atkBonus));
    const defense = Math.round(def.defense * scale);
    const critChance = clamp((def.classId === 'igneo' ? 0.17 : 0.12) + critBonus, 0.05, 0.85);

    return {
      uid: `${team}-${slot}-${def.id}`,
      heroId: def.id,
      name: opts.customName || def.name,
      team, // 0 = player, 1 = enemy/rival
      slot,
      def,
      classId: def.classId,
      role: def.role,
      maxHp,
      hp: maxHp,
      shield: 0,
      energy: clamp(40 + enBonus, 0, 100),
      maxEnergy: 100,
      attack,
      defense,
      speed: def.speed,
      critChance,
      cooldowns: { skill: 0 },
      statuses: {}, // { burn: 2, bleed: 2, regen: 2, taunt: 2, vulnerable: 2, atkUp: 2 }
      guarding: false,
      alive: true,
      isBoss: !!opts.isBoss,
      phase2Triggered: false,
      totalDamage: 0,
    };
  }

  function createBattle(opts = {}) {
    const mode = opts.mode || 'story'; // story | arena | local
    const mission = opts.missionId ? D.MISSION_BY_ID[opts.missionId] : null;
    const arena = mission?.arena || opts.arena || 'sanctum';
    const rng = makeRng(opts.seed || 2026);
    const teamIds = (opts.team || D.DEFAULT_TEAM).slice(0, 3);
    const enemyIds = (mission?.enemies || opts.enemies || D.DEFAULT_RIVAL).slice(0, 3);
    const equippedGems = opts.equippedGems || {};

    const units = [
      ...teamIds.map((id, slot) =>
        buildUnit(id, 0, slot, { scale: 1, gems: equippedGems[id] || [] }),
      ),
      ...enemyIds.map((id, slot) =>
        buildUnit(id, 1, slot, {
          scale: mission?.scale || 1,
          customName: mission?.enemyNames?.[slot],
          isBoss: !!(mission?.boss && slot === 0),
        }),
      ),
    ];

    const state = {
      mode,
      mission,
      arena,
      round: 1,
      fractureRound: 12,
      status: 'playing', // playing | victory | defeat
      winner: null,
      units,
      turnOrder: [],
      turnCursor: 0,
      resonance: [0, 0], // Team Resonance meter 0..100 for Trio Combination!
      actionsTaken: 0,
      log: [],
    };

    function computeTurnOrder() {
      state.turnOrder = state.units
        .filter((u) => u.alive)
        .sort((a, b) => b.speed - a.speed || a.team - b.team || a.slot - b.slot)
        .map((u) => u.uid);
      state.turnCursor = 0;
    }

    computeTurnOrder();

    function getUnit(uid) {
      return state.units.find((u) => u.uid === uid) || null;
    }

    function getActiveUnit() {
      if (state.status !== 'playing') return null;
      while (state.turnCursor < state.turnOrder.length) {
        const u = getUnit(state.turnOrder[state.turnCursor]);
        if (u && u.alive) return u;
        state.turnCursor++;
      }
      startNewRound();
      return getActiveUnit();
    }

    function alliesOf(team) {
      return state.units.filter((u) => u.team === team && u.alive);
    }

    function enemiesOf(team) {
      return state.units.filter((u) => u.team !== team && u.alive);
    }

    function startNewRound() {
      state.round += 1;
      for (const u of state.units) {
        if (!u.alive) continue;
        u.guarding = false;
        // Shields expire partially on new round (keeps tank & guard turns strategic!)
        u.shield = Math.floor(u.shield * 0.5);
        if (u.cooldowns.skill > 0) u.cooldowns.skill -= 1;

        // Classic Nexus Fracture hazard at round 12+ (bypasses shield, prevents healing stalemates!)
        if (state.round >= state.fractureRound) {
          const pct = Math.min(0.6, 0.04 + (state.round - state.fractureRound) * 0.025);
          const frac = Math.min(u.hp, Math.ceil(u.maxHp * pct));
          u.hp -= frac;
          if (u.hp <= 0) {
            u.hp = 0;
            u.alive = false;
            u.shield = 0;
            u.statuses = {};
            continue;
          }
        }

        // Tick statuses
        if (u.statuses.burn > 0) {
          const dot = Math.round(u.maxHp * 0.06);
          applyDamage(u, dot, null);
          u.statuses.burn -= 1;
          if (u.statuses.burn <= 0) delete u.statuses.burn;
        }
        if (u.alive && u.statuses.bleed > 0) {
          const dot = Math.round(u.maxHp * 0.055);
          applyDamage(u, dot, null);
          u.statuses.bleed -= 1;
          if (u.statuses.bleed <= 0) delete u.statuses.bleed;
        }
        if (u.alive && u.statuses.regen > 0) {
          const heal = Math.round(u.maxHp * 0.08);
          u.hp = Math.min(u.maxHp, u.hp + heal);
          u.statuses.regen -= 1;
          if (u.statuses.regen <= 0) delete u.statuses.regen;
        }
        for (const k of ['taunt', 'vulnerable', 'atkUp']) {
          if (u.statuses[k] > 0) {
            u.statuses[k] -= 1;
            if (u.statuses[k] <= 0) delete u.statuses[k];
          }
        }
      }
      checkVictory();
      if (state.status === 'playing') computeTurnOrder();
    }

    function applyDamage(target, amount, attacker) {
      if (!target.alive || amount <= 0) return { hpLost: 0, shieldLost: 0, shieldBroken: false };
      let rem = Math.round(amount);
      let shieldLost = 0;
      const hadShield = target.shield > 0;
      if (hadShield) {
        shieldLost = Math.min(target.shield, rem);
        target.shield -= shieldLost;
        rem -= shieldLost;
      }
      const shieldBroken = hadShield && target.shield === 0;
      const hpLost = Math.min(target.hp, rem);
      target.hp -= hpLost;
      if (attacker) attacker.totalDamage += hpLost + shieldLost;

      // Sombrio life-steal passive (15% of direct HP damage)
      if (attacker && attacker.classId === 'sombrio' && hpLost > 0) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(hpLost * 0.15));
      }

      if (target.hp <= 0) {
        target.hp = 0;
        target.alive = false;
        target.shield = 0;
        target.guarding = false;
        target.statuses = {};
      }
      return { hpLost, shieldLost, shieldBroken };
    }

    function checkVictory() {
      const pAlive = alliesOf(0).length;
      const eAlive = alliesOf(1).length;
      if (eAlive === 0) {
        state.status = 'victory';
        state.winner = 0;
      } else if (pAlive === 0) {
        state.status = 'defeat';
        state.winner = 1;
      }
    }

    function getSkillDef(unit, slotKey) {
      if (slotKey === 'guard') {
        return {
          id: 'guard',
          name: 'Postura defensiva',
          kind: 'guard',
          power: 0.14,
          cost: 0,
          description: 'Ergue escudo de 14% da vida, reduz dano recebido em 35% e recupera +25 de energia.',
        };
      }
      if (slotKey === 'trio') {
        return {
          id: 'trio',
          name: 'Ressonância do Trio',
          kind: 'trio',
          power: 1.55,
          cost: 0,
          description: 'Todos os heróis vivos atacam juntos em um golpe combinado e erguem escudo!',
        };
      }
      return unit.def[slotKey];
    }

    function isAllySkill(skill) {
      const k = skill?.kind || '';
      return (
        k === 'guard' ||
        k.startsWith('heal') ||
        k.startsWith('shield') ||
        k.startsWith('support') ||
        k === 'buff' ||
        k === 'cleanse'
      );
    }

    function isAllTargets(slotKey, sk) {
      const k = sk?.kind || '';
      return (
        slotKey === 'trio' ||
        k === 'aoe' ||
        k === 'healAll' ||
        k === 'shieldAll' ||
        k === 'supportAll' ||
        (isAllySkill(sk) && slotKey === 'ultimate')
      );
    }

    function canUseSkill(unit, slotKey) {
      if (!unit || !unit.alive || state.status !== 'playing') return false;
      if (slotKey === 'guard') return true;
      if (slotKey === 'trio') return state.resonance[unit.team] >= 100;
      const sk = getSkillDef(unit, slotKey);
      if (!sk) return false;
      if (unit.energy < (sk.cost || 0)) return false;
      if (slotKey === 'skill' && unit.cooldowns.skill > 0) return false;
      return true;
    }

    function validTargets(unit, slotKey) {
      const sk = getSkillDef(unit, slotKey);
      if (!sk) return [];
      if (slotKey === 'guard') return [unit];
      if (slotKey === 'trio' || sk.kind === 'aoe') return enemiesOf(unit.team);
      if (isAllySkill(sk)) return alliesOf(unit.team);
      const foes = enemiesOf(unit.team);
      const taunters = foes.filter((f) => f.statuses.taunt > 0);
      return taunters.length ? taunters : foes;
    }

    function inferStatusFromHero(unit, slotKey) {
      if (slotKey === 'basic' || slotKey === 'guard') return null;
      if (unit.classId === 'igneo') return 'burn';
      if (unit.classId === 'natural') return 'bleed';
      if (unit.classId === 'tecnico') return 'vulnerable';
      if (unit.classId === 'arcano') return 'vulnerable';
      if (unit.classId === 'sombrio') return 'bleed';
      return null;
    }

    function calcOffensiveDamage(actor, target, slotKey, sk, critMult) {
      if (slotKey === 'trio') {
        const teamAllies = alliesOf(actor.team);
        const avgAtk = teamAllies.reduce((s, u) => s + u.attack, 0) / Math.max(1, teamAllies.length);
        const mult = classMultiplier(actor.classId, target.classId);
        const defMit = 100 / (100 + target.defense * 0.55);
        const guardMult = target.guarding ? 0.65 : 1.0;
        const dmg = Math.max(14, Math.round(avgAtk * 1.75 * mult * defMit * guardMult));
        return { dmg, mult, comboTriggered: false };
      }
      const basePower = sk.power || (slotKey === 'ultimate' ? 1.85 : slotKey === 'skill' ? 1.45 : 1.0);
      const atkBuff = actor.statuses.atkUp ? 1.2 : 1.0;
      const mult = classMultiplier(actor.classId, target.classId);
      const ignoreDef = actor.classId === 'arcano' ? 0.75 : 1.0;
      const vulnMult = target.statuses.vulnerable ? 1.2 : 1.0;
      const guardMult = target.guarding ? 0.65 : 1.0;
      const defMit = 100 / (100 + target.defense * ignoreDef * 0.75);

      let comboMult = 1.0;
      let comboTriggered = false;
      const comboStatuses = sk.combo?.statuses || (sk.combo?.status ? [sk.combo.status] : []);
      for (const st of comboStatuses) {
        if (target.statuses[st] > 0) {
          comboMult = sk.combo.multiplier || 1.35;
          comboTriggered = true;
          break;
        }
      }
      const raw = actor.attack * basePower * atkBuff * mult * vulnMult * guardMult * comboMult * critMult * defMit;
      return { dmg: Math.max(12, Math.round(raw)), mult, comboTriggered };
    }

    function previewAction(actorUid, slotKey, targetUid) {
      const actor = getUnit(actorUid) || getActiveUnit();
      if (!actor) return null;
      const sk = getSkillDef(actor, slotKey);
      if (!sk) return null;
      const valids = validTargets(actor, slotKey);
      const target = valids.find((u) => u.uid === targetUid) || valids[0];
      if (!target) return null;

      if (slotKey === 'guard') {
        const shieldCap = Math.round(actor.maxHp * 0.6);
        const shieldGain = Math.max(0, Math.min(shieldCap, actor.shield + Math.round(actor.maxHp * 0.14)) - actor.shield);
        return {
          kind: 'guard',
          skillName: sk.name,
          cost: 0,
          targetName: actor.name,
          shieldGain,
          energyGain: 25,
        };
      }
      if (isAllySkill(sk)) {
        const isHeal = sk.kind.startsWith('heal') || sk.kind === 'cleanse';
        const all = isAllTargets(slotKey, sk);
        const amount = isHeal
          ? Math.round(target.maxHp * Math.max(0.14, sk.power || 0.2) + actor.attack * 0.35)
          : Math.round(target.maxHp * Math.max(0.14, sk.power || 0.2) + actor.defense * 0.65);
        return {
          kind: isHeal ? 'heal' : 'shield',
          skillName: sk.name,
          cost: sk.cost || 0,
          targetName: all ? 'Todos os aliados' : target.name,
          amount,
        };
      }
      const norm = calcOffensiveDamage(actor, target, slotKey, sk, 1.0);
      const crit = calcOffensiveDamage(actor, target, slotKey, sk, 1.55);
      const normShield = Math.min(target.shield, norm.dmg);
      const normHp = Math.max(0, norm.dmg - normShield);
      const critShield = Math.min(target.shield, crit.dmg);
      const critHp = Math.max(0, crit.dmg - critShield);
      return {
        kind: slotKey === 'trio' || sk.kind === 'aoe' ? 'aoe' : 'damage',
        skillName: sk.name,
        cost: sk.cost || 0,
        targetName: slotKey === 'trio' || sk.kind === 'aoe' ? 'Todos os rivais' : target.name,
        normalHp: normHp,
        normalShield: normShield,
        critHp,
        critShield,
        advantage: norm.mult > 1 ? 'strong' : norm.mult < 1 ? 'weak' : 'neutral',
        combo: norm.comboTriggered,
      };
    }

    function executeAction(slotKey, targetUid) {
      const actor = getActiveUnit();
      if (!actor || !canUseSkill(actor, slotKey)) return { ok: false, reason: 'invalid' };
      const sk = getSkillDef(actor, slotKey);
      const valids = validTargets(actor, slotKey);
      if (!valids.length) return { ok: false, reason: 'no-target' };

      // Clear actor's own previous guard when acting again
      actor.guarding = false;

      const primary = valids.find((u) => u.uid === targetUid) || valids[0];
      const targets =
        slotKey === 'guard'
          ? [actor]
          : isAllTargets(slotKey, sk)
            ? isAllySkill(sk)
              ? alliesOf(actor.team)
              : enemiesOf(actor.team)
            : [primary];

      // Pay cost / gain energy
      if (slotKey === 'trio') {
        state.resonance[actor.team] = 0;
      } else if (slotKey === 'guard') {
        actor.energy = Math.min(actor.maxEnergy, actor.energy + 25);
      } else if (slotKey === 'basic') {
        const bonus = state.mission?.field?.basicEnergyBonus || 0;
        actor.energy = Math.min(actor.maxEnergy, actor.energy + 24 + bonus);
      } else {
        actor.energy = Math.max(0, actor.energy - (sk.cost || 0));
        if (slotKey === 'skill') actor.cooldowns.skill = sk.cooldown || 2;
      }

      // Build resonance meter
      if (slotKey !== 'trio') {
        const gain = slotKey === 'ultimate' ? 28 : slotKey === 'skill' ? 20 : slotKey === 'guard' ? 10 : 12;
        state.resonance[actor.team] = Math.min(100, state.resonance[actor.team] + gain);
      }

      const impacts = [];
      let bossPhaseTriggered = null;

      if (slotKey === 'guard') {
        actor.guarding = true;
        const shieldCap = Math.round(actor.maxHp * 0.6);
        const before = actor.shield;
        actor.shield = Math.min(shieldCap, before + Math.round(actor.maxHp * 0.14));
        if (actor.role === 'Tanque') actor.statuses.taunt = Math.max(actor.statuses.taunt || 0, 1);
        impacts.push({ targetUid: actor.uid, shield: Math.max(1, actor.shield - before), guard: true });
      } else if (slotKey === 'trio') {
        // Trio Combination Attack: sum attack power across living allies!
        const teamAllies = alliesOf(actor.team);
        for (const a of teamAllies) {
          a.shield = Math.min(Math.round(a.maxHp * 0.6), a.shield + Math.round(a.maxHp * 0.14));
        }
        for (const t of targets) {
          const calc = calcOffensiveDamage(actor, t, 'trio', sk, 1.0);
          const res = applyDamage(t, calc.dmg, actor);
          impacts.push({
            targetUid: t.uid,
            damage: res.hpLost + res.shieldLost,
            shieldLost: res.shieldLost,
            shieldBroken: res.shieldBroken,
            crit: true,
            advantage: calc.mult > 1 ? 'strong' : calc.mult < 1 ? 'weak' : 'neutral',
            statusApplied: 'vulnerable',
            killed: !t.alive,
          });
          if (t.alive) t.statuses.vulnerable = 2;
        }
      } else if (isAllySkill(sk)) {
        for (const t of targets) {
          if (sk.kind.startsWith('heal') || sk.kind === 'cleanse') {
            const healAmt = Math.round(t.maxHp * Math.max(0.14, sk.power || 0.2) + actor.attack * 0.35);
            t.hp = Math.min(t.maxHp, t.hp + healAmt);
            delete t.statuses.burn;
            delete t.statuses.bleed;
            delete t.statuses.vulnerable;
            t.statuses.regen = Math.max(t.statuses.regen || 0, 2);
            impacts.push({ targetUid: t.uid, heal: healAmt });
          } else {
            const shieldAmt = Math.round(t.maxHp * Math.max(0.14, sk.power || 0.2) + actor.defense * 0.65);
            t.shield = Math.min(Math.round(t.maxHp * 0.6), t.shield + shieldAmt);
            t.statuses.atkUp = 2;
            if (actor.role === 'Tanque') actor.statuses.taunt = 2;
            impacts.push({ targetUid: t.uid, shield: shieldAmt });
          }
        }
      } else {
        // Offensive skill (basic / skill / ultimate)
        if (actor.role === 'Tanque' && slotKey !== 'basic') {
          actor.shield = Math.min(Math.round(actor.maxHp * 0.6), actor.shield + Math.round(actor.maxHp * 0.18));
          actor.statuses.taunt = 2;
        }

        for (const t of targets) {
          const isCrit = rng() < actor.critChance;
          const calc = calcOffensiveDamage(actor, t, slotKey, sk, isCrit ? 1.55 : 1.0);
          if (calc.comboTriggered) {
            const comboStatuses = sk.combo?.statuses || (sk.combo?.status ? [sk.combo.status] : []);
            for (const st of comboStatuses) {
              if (t.statuses[st] > 0) {
                if (sk.combo.consume) delete t.statuses[st];
                state.resonance[actor.team] = Math.min(100, state.resonance[actor.team] + 14);
                break;
              }
            }
          }
          const res = applyDamage(t, calc.dmg, actor);

          let applied = null;
          if (t.alive && !calc.comboTriggered) {
            applied = inferStatusFromHero(actor, slotKey);
            if (applied) t.statuses[applied] = 2;
          }

          // Boss Phase-II check!
          if (
            t.alive &&
            t.isBoss &&
            !t.phase2Triggered &&
            state.mission?.bossPhase &&
            t.hp <= t.maxHp * state.mission.bossPhase.ratio
          ) {
            t.phase2Triggered = true;
            t.shield += Math.round(t.maxHp * 0.25);
            t.statuses.atkUp = 3;
            bossPhaseTriggered = {
              bossName: t.name,
              phaseName: state.mission.bossPhase.name,
            };
          }

          impacts.push({
            targetUid: t.uid,
            damage: res.hpLost + res.shieldLost,
            shieldLost: res.shieldLost,
            shieldBroken: res.shieldBroken,
            crit: isCrit,
            combo: calc.comboTriggered,
            advantage: calc.mult > 1 ? 'strong' : calc.mult < 1 ? 'weak' : 'neutral',
            statusApplied: applied,
            killed: !t.alive,
          });
        }
      }

      state.actionsTaken += 1;
      const entry = {
        actorUid: actor.uid,
        actorName: actor.name,
        actorHeroId: actor.heroId,
        actorTeam: actor.team,
        actorClassId: actor.classId,
        actorWeapon: actor.def.weapon,
        slotKey,
        skillName: sk.name,
        skillKind: sk.kind,
        isAllyAction: isAllySkill(sk),
        impacts,
        bossPhaseTriggered,
      };
      state.log.unshift(entry);
      if (state.log.length > 24) state.log.pop();

      state.turnCursor += 1;
      checkVictory();
      return { ok: true, entry };
    }

    function chooseAiAction(unit) {
      if (!unit) return null;
      // 1. Trio resonance if ready!
      if (canUseSkill(unit, 'trio')) {
        const foes = enemiesOf(unit.team);
        return { slotKey: 'trio', targetUid: foes[0]?.uid };
      }
      // 2. Guard if low HP tank/support with low energy
      if (unit.hp / unit.maxHp < 0.34 && unit.energy < 40 && unit.shield === 0) {
        return { slotKey: 'guard', targetUid: unit.uid };
      }
      // 3. Heal endangered ally if support
      for (const key of ['ultimate', 'skill']) {
        if (!canUseSkill(unit, key)) continue;
        const sk = getSkillDef(unit, key);
        if (isAllySkill(sk)) {
          const hurt = alliesOf(unit.team).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
          if (hurt && hurt.hp / hurt.maxHp < 0.72) return { slotKey: key, targetUid: hurt.uid };
        }
      }
      // 4. Offensive ultimate > skill > basic targeting best advantage or lowest HP
      for (const key of ['ultimate', 'skill', 'basic']) {
        if (!canUseSkill(unit, key)) continue;
        const sk = getSkillDef(unit, key);
        if (isAllySkill(sk) && key !== 'basic') {
          const allies = alliesOf(unit.team);
          return { slotKey: key, targetUid: allies[0]?.uid };
        }
        const targets = validTargets(unit, key);
        if (!targets.length) continue;
        const best = targets.slice().sort((a, b) => {
          const scoreA = classMultiplier(unit.classId, a.classId) * 100 - (a.hp / a.maxHp) * 50;
          const scoreB = classMultiplier(unit.classId, b.classId) * 100 - (b.hp / b.maxHp) * 50;
          return scoreB - scoreA;
        })[0];
        return { slotKey: key, targetUid: best.uid };
      }
      return { slotKey: 'guard', targetUid: unit.uid };
    }

    return {
      state,
      getUnit,
      getActiveUnit,
      alliesOf,
      enemiesOf,
      classMultiplier,
      getSkillDef,
      canUseSkill,
      validTargets,
      previewAction,
      executeAction,
      chooseAiAction,
    };
  }

  return { createBattle, classMultiplier };
});
