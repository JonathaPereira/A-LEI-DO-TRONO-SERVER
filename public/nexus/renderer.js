(function (root) {
  'use strict';

  const D = root.NexusData;
  const WORLD_W = 1280;
  const WORLD_H = 720;

  // Classic Nexus V-Formation (FRENTE toward center, ATRÁS ↑ upper back, ATRÁS ↓ lower back) — zero overlap!
  const FORMATION = [
    [
      { x: 486, y: 576, scale: 1.06, posLabel: 'FRENTE' },
      { x: 318, y: 472, scale: 0.94, posLabel: 'ATRÁS ↑' },
      { x: 314, y: 658, scale: 1.02, posLabel: 'ATRÁS ↓' },
    ],
    [
      { x: 794, y: 576, scale: 1.06, posLabel: 'FRENTE' },
      { x: 962, y: 472, scale: 0.94, posLabel: 'ATRÁS ↑' },
      { x: 966, y: 658, scale: 1.02, posLabel: 'ATRÁS ↓' },
    ],
  ];

  // Physical stature calibration so colossal titans loom impressively over agile fighters!
  const HERO_STATURE = {
    bast: 1.24,
    oren: 1.24,
    noct: 1.22,
    rhazen: 1.18,
    torv: 1.16,
    vesper: 1.15,
    solen: 1.12,
    axion: 1.08,
    auren: 1.08,
    elun: 1.05,
    brin: 1.04,
    vektor: 1.04,
    ivo: 1.02,
    riven: 1.02,
    saira: 1.06,
    sylva: 1.06,
    astra: 1.05,
    maura: 1.06,
    elyra: 1.08,
    zaya: 1.10,
    cindra: 1.02,
    nima: 1.02,
    veyra: 0.98,
    kira: 0.95,
  };

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== '#') return `rgba(121,206,239,${alpha})`;
    const h = hex.length === 4 ? hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3] : hex.slice(1);
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  class NexusRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.poseCache = new Map();
      this.arenaCache = new Map();
      this.particles = [];
      this.slashes = [];
      this.beams = [];
      this.rings = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.shake = 0;
      this.hitStop = 0;
      this.camZoom = 1.0;
      this.camFocusX = WORLD_W * 0.5;
      this.camFocusY = WORLD_H * 0.56;
      this.anim = null;
      this.cutIn = null;
      this.unitVisual = new Map();
      this.time = 0;

      // Preload arenas
      for (const a of ['sanctum', 'tides', 'forge']) this.getArena(a);

      this.motes = Array.from({ length: 44 }, (_, i) => ({
        x: ((i * 193.7) % WORLD_W),
        y: ((i * 127.3) % WORLD_H),
        r: 1.1 + (i % 4) * 0.65,
        vy: -7 - (i % 5) * 3.2,
        vx: ((i % 3) - 1) * 4,
        phase: i * 1.41,
      }));
      window.__nexusRenderer = this;
    }

    getArena(name) {
      if (!this.arenaCache.has(name)) {
        const img = new Image();
        img.src = `./assets/arenas/${name}.webp`;
        this.arenaCache.set(name, img);
      }
      return this.arenaCache.get(name);
    }

    getPoseSheet(heroId) {
      if (!this.poseCache.has(heroId)) {
        const img = new Image();
        img.src = `./assets/poses/${heroId}.webp`;
        this.poseCache.set(heroId, img);
      }
      return this.poseCache.get(heroId);
    }

    slotPos(unit) {
      return FORMATION[unit.team][unit.slot] || FORMATION[0][0];
    }

    getUnitSize(unit) {
      const p = this.slotPos(unit);
      const stature = HERO_STATURE[unit.heroId] || 1.04;
      return 232 * p.scale * stature;
    }

    getUnitRect(unit) {
      const p = this.slotPos(unit);
      const sz = this.getUnitSize(unit);
      return {
        x: p.x - sz * 0.36,
        y: p.y - sz * 0.92,
        w: sz * 0.72,
        h: sz * 0.92,
        cx: p.x,
        cy: p.y - sz * 0.46,
      };
    }

    hitTestUnit(battle, x, y) {
      const list = battle.state.units
        .filter((u) => u.alive)
        .sort((a, b) => this.slotPos(b).y - this.slotPos(a).y);
      for (const u of list) {
        const r = this.getUnitRect(u);
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return u;
      }
      return null;
    }

    playActionAnimation(battle, entry, audio, speed, onComplete) {
      const actor = battle.getUnit(entry.actorUid);
      if (!actor) {
        onComplete?.();
        return;
      }
      const cls = D.CLASS_BY_ID[actor.classId] || { color: '#79ceef' };
      const isUlt = entry.slotKey === 'ultimate' || entry.slotKey === 'trio';
      const isGuard = entry.slotKey === 'guard';
      const isSkill = entry.slotKey === 'skill';
      const totalDur = (isUlt ? 1.18 : isGuard ? 0.56 : isSkill ? 0.86 : 0.68) / (speed || 1);

      // Play sculpted PT-BR hero voice cue!
      if (!isGuard) {
        audio?.playVoice(actor.heroId, entry.slotKey);
      }

      if (isUlt) {
        this.cutIn = {
          heroId: actor.heroId,
          name: actor.name,
          title: entry.slotKey === 'trio' ? '✦ RESSONÂNCIA DO TRIO ✦' : entry.skillName,
          line: actor.def.lines?.ultimate || '',
          color: cls.color,
          team: actor.team,
          ttl: 0.78 / (speed || 1),
          maxTtl: 0.78 / (speed || 1),
        };
      }

      const firstImpact = entry.impacts[0];
      const firstTarget = firstImpact ? battle.getUnit(firstImpact.targetUid) : null;
      const startPos = this.slotPos(actor);
      const tgtPos = firstTarget ? this.slotPos(firstTarget) : { x: actor.team === 0 ? 820 : 460, y: 560 };
      const melee =
        !entry.isAllyAction &&
        !isGuard &&
        ['dual', 'hammer', 'blade', 'scythe', 'spear', 'gauntlet', 'fist', 'sword'].includes(actor.def.weapon);

      this.anim = {
        entry,
        actorUid: actor.uid,
        classId: actor.classId,
        weapon: actor.def.weapon,
        color: cls.color,
        melee,
        isGuard,
        startPos,
        strikeX: isGuard
          ? startPos.x
          : melee
            ? tgtPos.x + (actor.team === 0 ? -115 : 115)
            : startPos.x + (actor.team === 0 ? 52 : -52),
        strikeY: isGuard ? startPos.y : melee ? tgtPos.y + 4 : startPos.y,
        elapsed: 0,
        dur: totalDur,
        impacted: false,
        audio,
        battle,
        onComplete,
      };
    }

    spawnBurst(x, y, color, count, speed, gravity = 160) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.25 + Math.random() * 0.9);
        const ttl = 0.28 + Math.random() * 0.44;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 24,
          gravity,
          r: 2.2 + Math.random() * 4.5,
          color,
          ttl,
          maxTtl: ttl,
        });
      }
      if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
    }

    spawnRing(x, y, radius, color, dur = 0.42, lineW = 4) {
      this.rings.push({ x, y, radius, color, t: 0, dur, lineW });
    }

    triggerImpacts(anim) {
      const { entry, battle, color, audio, classId, weapon } = anim;
      const actor = battle.getUnit(entry.actorUid);
      const anyCrit = entry.impacts.some((i) => i.crit);
      const anyShieldHit = entry.impacts.some((i) => i.shieldLost > 0);
      const anyShieldBroken = entry.impacts.some((i) => i.shieldBroken);
      const isUlt = entry.slotKey === 'ultimate' || entry.slotKey === 'trio';
      const isGuard = entry.slotKey === 'guard';

      if (!isGuard) {
        this.hitStop = isUlt ? 0.095 : anyCrit ? 0.065 : 0.036;
        this.shake = isUlt ? 16 : anyCrit ? 11 : 6;
      }

      audio?.hit(
        isGuard
          ? 'guard'
          : entry.isAllyAction
            ? entry.skillKind === 'heal' || entry.skillKind === 'cleanse'
              ? 'heal'
              : 'shield'
            : entry.slotKey,
        anyCrit,
        { classId, weapon, shieldHit: anyShieldHit, shieldBroken: anyShieldBroken },
      );

      const srcPos = actor ? this.slotPos(actor) : anim.startPos;

      for (const imp of entry.impacts) {
        const u = battle.getUnit(imp.targetUid);
        if (!u) continue;
        const p = this.slotPos(u);
        const sz = this.getUnitSize(u);
        const cy = p.y - sz * 0.48;

        if (imp.guard) {
          this.spawnRing(p.x, p.y - 12, 84, '#67d8ff', 0.48, 4.5);
          this.spawnBurst(p.x, cy, '#8ee5ff', 18, 95, -40);
          this.floatTexts.push({
            x: p.x,
            y: cy - 36,
            text: `🛡 +${imp.shield} ESC · +25 EN`,
            color: '#8ee5ff',
            ttl: 1.15,
            maxTtl: 1.15,
            big: false,
          });
        } else if (imp.heal) {
          this.spawnRing(p.x, p.y - 10, 78, '#69e682', 0.55, 4);
          this.spawnBurst(p.x, cy, '#7dff99', 24, 115, -65);
          this.beams.push({ x1: p.x, y1: 0, x2: p.x, y2: p.y, color: '#69e682', pillar: true, t: 0, dur: 0.48 });
          this.floatTexts.push({
            x: p.x,
            y: cy - 36,
            text: `+${imp.heal} PV`,
            color: '#7dff99',
            ttl: 1.15,
            maxTtl: 1.15,
            big: true,
          });
        } else if (imp.shield) {
          this.spawnRing(p.x, p.y - 10, 82, '#67d8ff', 0.5, 4.5);
          this.spawnBurst(p.x, cy, '#8ee5ff', 20, 110, -40);
          this.floatTexts.push({
            x: p.x,
            y: cy - 36,
            text: `+${imp.shield} ESCUDO`,
            color: '#8ee5ff',
            ttl: 1.15,
            maxTtl: 1.15,
            big: true,
          });
        } else {
          const vis = this.unitVisual.get(u.uid) || { hitFlash: 0, knockX: 0 };
          vis.hitFlash = 0.26;
          vis.knockX = u.team === 1 ? 28 : -28;
          this.unitVisual.set(u.uid, vis);

          // Ranged / Elemental beam or pillar!
          if (!anim.melee || isUlt) {
            if (classId === 'lumi' || isUlt) {
              this.beams.push({ x1: p.x, y1: 0, x2: p.x, y2: p.y, color, pillar: true, t: 0, dur: 0.52 });
            } else {
              this.beams.push({
                x1: srcPos.x + (actor?.team === 0 ? 40 : -40),
                y1: srcPos.y - 115,
                x2: p.x,
                y2: cy,
                color,
                pillar: false,
                t: 0,
                dur: 0.34,
              });
            }
          }

          // Multi-layered elemental slash + shockwave ring!
          this.slashes.push({
            x: p.x,
            y: cy,
            color,
            angle: (Math.random() - 0.5) * 0.8 + (u.team === 1 ? -0.45 : 0.45),
            size: isUlt ? 158 : imp.crit ? 124 : 92,
            ttl: 0.36,
            maxTtl: 0.36,
          });
          if (isUlt || imp.crit || imp.combo) {
            this.slashes.push({
              x: p.x,
              y: cy,
              color: '#fff4c2',
              angle: u.team === 1 ? 0.55 : -0.55,
              size: isUlt ? 132 : 98,
              ttl: 0.3,
              maxTtl: 0.3,
            });
            this.spawnRing(p.x, p.y - 10, isUlt ? 125 : 88, imp.combo ? '#ff94f2' : color, 0.46, 5);
          }

          this.spawnBurst(p.x, cy, imp.crit ? '#ffe670' : color, isUlt ? 38 : 22, isUlt ? 255 : 165);
          if (imp.shieldBroken) {
            this.spawnRing(p.x, cy, 86, '#7ce8ff', 0.42, 4);
            this.floatTexts.push({
              x: p.x,
              y: cy - 72,
              text: 'ESCUDO QUEBRADO!',
              color: '#7ce8ff',
              ttl: 1.0,
              maxTtl: 1.0,
              big: false,
            });
          }

          const tag = imp.combo
            ? `COMBO -${imp.damage}!`
            : imp.crit
              ? `CRÍTICO -${imp.damage}!`
              : `-${imp.damage}`;
          this.floatTexts.push({
            x: p.x + (Math.random() - 0.5) * 18,
            y: cy - 42,
            text: tag,
            color: imp.combo ? '#ff94f2' : imp.crit ? '#ffe566' : '#ffffff',
            ttl: 1.18,
            maxTtl: 1.18,
            big: imp.crit || imp.combo || isUlt,
          });
          if (imp.advantage === 'strong') {
            this.floatTexts.push({
              x: p.x,
              y: cy - 70,
              text: '+25% VANTAGEM',
              color: '#7dff99',
              ttl: 0.95,
              maxTtl: 0.95,
              big: false,
            });
          } else if (imp.advantage === 'weak') {
            this.floatTexts.push({
              x: p.x,
              y: cy - 70,
              text: '-15% RESISTIDO',
              color: '#9eb0c4',
              ttl: 0.9,
              maxTtl: 0.9,
              big: false,
            });
          }
        }
      }

      if (entry.bossPhaseTriggered) {
        this.shake = 18;
        this.floatTexts.push({
          x: WORLD_W / 2,
          y: 175,
          text: `☠ FASE II: ${entry.bossPhaseTriggered.phaseName.toUpperCase()}!`,
          color: '#ff6e84',
          ttl: 2.1,
          maxTtl: 2.1,
          big: true,
        });
      }
    }

    update(dt) {
      this.time += dt;
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
        return;
      }

      this.shake = Math.max(0, this.shake - dt * 38);
      if (this.cutIn) {
        this.cutIn.ttl -= dt;
        if (this.cutIn.ttl <= 0) this.cutIn = null;
      }

      // Smooth dynamic camera zoom during attacks/ultimates
      let desiredZoom = 1.0;
      let desiredFx = WORLD_W * 0.5;
      let desiredFy = WORLD_H * 0.56;
      if (this.anim) {
        this.anim.elapsed += dt;
        const p = Math.min(1, this.anim.elapsed / this.anim.dur);
        const isUlt = this.anim.entry.slotKey === 'ultimate' || this.anim.entry.slotKey === 'trio';
        if (!this.anim.isGuard && p > 0.14 && p < 0.78) {
          desiredZoom = isUlt ? 1.09 : 1.045;
          desiredFx = WORLD_W * 0.5 + (this.anim.strikeX - WORLD_W * 0.5) * 0.25;
          desiredFy = WORLD_H * 0.56 + (this.anim.strikeY - WORLD_H * 0.56) * 0.18;
        }
        if (!this.anim.impacted && p >= 0.45) {
          this.anim.impacted = true;
          this.triggerImpacts(this.anim);
        }
        if (p >= 1) {
          const done = this.anim.onComplete;
          this.anim = null;
          done?.();
        }
      }
      const k = 1 - Math.exp(-dt * 9);
      this.camZoom += (desiredZoom - this.camZoom) * k;
      this.camFocusX += (desiredFx - this.camFocusX) * k;
      this.camFocusY += (desiredFy - this.camFocusY) * k;

      for (const vis of this.unitVisual.values()) {
        vis.hitFlash = Math.max(0, vis.hitFlash - dt);
        vis.knockX *= Math.pow(0.015, dt);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].ttl -= dt;
        if (this.afterimages[i].ttl <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].ttl -= dt;
        if (this.slashes[i].ttl <= 0) this.slashes.splice(i, 1);
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        this.beams[i].t += dt;
        if (this.beams[i].t >= this.beams[i].dur) this.beams.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        this.rings[i].t += dt;
        if (this.rings[i].t >= this.rings[i].dur) this.rings.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.ttl -= dt;
        if (p.ttl <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const f = this.floatTexts[i];
        f.ttl -= dt;
        f.y -= 34 * dt;
        if (f.ttl <= 0) this.floatTexts.splice(i, 1);
      }
      for (const m of this.motes) {
        m.y += m.vy * dt;
        m.x += m.vx * dt;
        m.phase += dt * 2.1;
        if (m.y < -10) m.y = WORLD_H + 10;
        if (m.x < -10) m.x = WORLD_W + 10;
        if (m.x > WORLD_W + 10) m.x = -10;
      }
    }

    render(battle, uiState) {
      const ctx = this.ctx;
      const s = battle.state;
      const activeUnit = battle.getActiveUnit();
      const validUids = new Set(
        activeUnit && uiState.selectedSkill
          ? battle.validTargets(activeUnit, uiState.selectedSkill).map((u) => u.uid)
          : [],
      );

      ctx.save();
      // Dynamic camera zoom & hit-shake
      const shx = this.shake > 0.3 ? (Math.random() - 0.5) * this.shake : 0;
      const shy = this.shake > 0.3 ? (Math.random() - 0.5) * this.shake : 0;
      ctx.translate(WORLD_W * 0.5 + shx, WORLD_H * 0.5 + shy);
      ctx.scale(this.camZoom, this.camZoom);
      ctx.translate(-this.camFocusX, -this.camFocusY);

      // 1. 2K Painted Arena Backdrop
      const bg = this.getArena(s.arena);
      if (bg.complete && bg.naturalWidth > 0) {
        ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
        g.addColorStop(0, '#101c2d');
        g.addColorStop(1, '#080e18');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // Subtle cinematic vignette framing the central duel floor
      const vig = ctx.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.52, 260, WORLD_W * 0.5, WORLD_H * 0.52, 760);
      vig.addColorStop(0, 'rgba(6, 12, 22, 0.02)');
      vig.addColorStop(1, 'rgba(4, 8, 16, 0.58)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Dramatic spotlight darken during Ultimate / Trio
      if (this.cutIn || (this.anim && (this.anim.entry.slotKey === 'ultimate' || this.anim.entry.slotKey === 'trio'))) {
        ctx.fillStyle = 'rgba(4, 7, 16, 0.46)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // 2. Ambient Arena Motes
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const moteColor = s.arena === 'forge' ? '#ffaa4a' : s.arena === 'tides' ? '#7cf5ec' : '#85d4ff';
      for (const m of this.motes) {
        ctx.globalAlpha = 0.22 + Math.sin(m.phase) * 0.14;
        ctx.fillStyle = moteColor;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Afterimages
      for (const g of this.afterimages) {
        const sheet = this.getPoseSheet(g.heroId);
        if (!sheet.complete || !sheet.naturalWidth) continue;
        ctx.save();
        ctx.globalAlpha = (g.ttl / g.maxTtl) * 0.34;
        ctx.translate(g.x, g.y);
        if (g.flip) ctx.scale(-1, 1);
        const col = g.frame % 4;
        const row = Math.floor(g.frame / 4);
        ctx.drawImage(sheet, col * 256, row * 256, 256, 256, -g.sz / 2, -g.sz, g.sz, g.sz);
        ctx.restore();
      }

      // 4. Units sorted back-to-front by Y (KO'd units drawn beneath alive; acting unit on top!)
      const sorted = s.units.slice().sort((a, b) => {
        if (this.anim?.actorUid === a.uid) return 1;
        if (this.anim?.actorUid === b.uid) return -1;
        if (a.alive !== b.alive) return a.alive ? 1 : -1;
        return this.slotPos(a).y - this.slotPos(b).y;
      });

      for (const u of sorted) {
        this.drawUnit(ctx, battle, u, {
          isActive: activeUnit?.uid === u.uid && !this.anim,
          isValidTarget: validUids.has(u.uid) && !this.anim,
          isSelectedTarget: uiState.selectedTargetUid === u.uid && validUids.has(u.uid) && !this.anim,
          isHovered: uiState.hoverUid === u.uid,
        });
      }

      // 5. Elemental Beams, Pillars, Shockwave Rings, Slashes & Particles
      this.drawVfx(ctx);

      ctx.restore();

      // 6. Screen-space Ultimate Cut-In & Floating Damage Numbers (crisp & unzoomed!)
      if (this.cutIn) this.drawCutIn(ctx, this.cutIn);
      this.drawFloatTexts(ctx);
    }

    drawUnit(ctx, battle, u, flags) {
      const p = this.slotPos(u);
      const cls = D.CLASS_BY_ID[u.classId] || { color: '#79ceef' };
      const vis = this.unitVisual.get(u.uid) || { hitFlash: 0, knockX: 0 };
      const sz = this.getUnitSize(u);

      let drawX = p.x + vis.knockX;
      let drawY = p.y;
      let frame = 0; // Frame 0 = Ready Idle
      let scaleX = 1;
      let scaleY = 1;

      const isActing = this.anim && this.anim.actorUid === u.uid;

      if (!u.alive) {
        // Frame 7 (bottom-right) is ONLY used for defeated/kneeling units!
        frame = 7;
      } else if (isActing) {
        const prog = Math.min(1, this.anim.elapsed / this.anim.dur);
        if (this.anim.isGuard) {
          // Braced defensive guard stance (Frame 6)
          frame = 6;
          scaleX = 1.04;
          scaleY = 0.97;
        } else {
          // Proper attack choreography across Frames 1 -> 2 -> 3 -> 4 -> 5 -> 0 (NEVER Frame 7!)
          if (prog < 0.16) frame = 1;
          else if (prog < 0.34) frame = 2;
          else if (prog < 0.54) frame = 3;
          else if (prog < 0.72) frame = 4;
          else if (prog < 0.88) frame = 5;
          else frame = 0;

          if (prog < 0.34) {
            const t = prog / 0.34;
            const ease = 1 - Math.pow(1 - t, 3);
            drawX = p.x + (this.anim.strikeX - p.x) * ease;
            drawY = p.y + (this.anim.strikeY - p.y) * ease - Math.sin(t * Math.PI) * 20;
            if (Math.random() < 0.45) {
              this.afterimages.push({
                heroId: u.heroId,
                x: drawX,
                y: drawY,
                sz,
                frame,
                flip: u.team === 1,
                ttl: 0.16,
                maxTtl: 0.16,
              });
            }
          } else if (prog < 0.68) {
            drawX = this.anim.strikeX;
            drawY = this.anim.strikeY;
            scaleX = 1.08;
            scaleY = 0.95;
          } else {
            const t = (prog - 0.68) / 0.32;
            const ease = t * t * (3 - 2 * t);
            drawX = this.anim.strikeX + (p.x - this.anim.strikeX) * ease;
            drawY = this.anim.strikeY + (p.y - this.anim.strikeY) * ease;
          }
        }
      } else if (vis.hitFlash > 0) {
        frame = 6; // Hit recoil pose!
        scaleX = 0.93;
        scaleY = 1.05;
      } else if (u.guarding) {
        frame = 6; // Defensive guard pose!
        const breathe = Math.sin(this.time * 2.4 + u.slot);
        scaleY = 1 + breathe * 0.014;
      } else {
        // Living organic idle breathing
        const breathe = Math.sin(this.time * 2.7 + u.slot * 1.9 + u.team * 2.3);
        scaleY = 1 + breathe * 0.022;
        scaleX = 1 - breathe * 0.011;
      }

      ctx.save();
      ctx.translate(drawX, drawY);
      if (!u.alive) ctx.globalAlpha = 0.42;

      // Ground Contact Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, -6, 66 * p.scale, 16 * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle Class Aura Pedestal Ring under active / selected units
      if (u.alive && flags.isActive) {
        const pulse = 1 + Math.sin(this.time * 5.0) * 0.06;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = '#ffe588';
        ctx.shadowBlur = 16;
        ctx.shadowColor = '#ffd866';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, -6, 74 * p.scale * pulse, 18 * p.scale * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (u.alive && (flags.isSelectedTarget || flags.isHovered) && flags.isValidTarget) {
        const col = u.team === 1 ? '#79e6ff' : '#69e682';
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = col;
        ctx.shadowBlur = 14;
        ctx.shadowColor = col;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(0, -6, 76 * p.scale, 19 * p.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (u.alive && flags.isValidTarget) {
        ctx.strokeStyle = u.team === 1 ? 'rgba(255, 118, 134, 0.55)' : 'rgba(105, 230, 130, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.ellipse(0, -6, 72 * p.scale, 17 * p.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw Crisp Hand-Painted 256x256 Pose Frame
      const sheet = this.getPoseSheet(u.heroId);
      ctx.save();
      if (u.team === 1) ctx.scale(-1, 1);
      ctx.scale(scaleX, scaleY);
      if (sheet.complete && sheet.naturalWidth > 0) {
        const col = frame % 4;
        const row = Math.floor(frame / 4);
        ctx.drawImage(sheet, col * 256, row * 256, 256, 256, -sz * 0.5, -sz * 0.98, sz, sz);
        if (vis.hitFlash > 0) {
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = Math.min(0.65, vis.hitFlash * 2.5);
          ctx.drawImage(sheet, col * 256, row * 256, 256, 256, -sz * 0.5, -sz * 0.98, sz, sz);
        }
      } else {
        ctx.fillStyle = cls.color;
        ctx.beginPath();
        ctx.arc(0, -sz * 0.45, 36, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Shimmering Shield / Guard Dome Overlay!
      if (u.alive && (u.shield > 0 || u.guarding)) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const sa = u.guarding ? 0.48 : 0.28;
        const sg = ctx.createRadialGradient(0, -sz * 0.48, sz * 0.15, 0, -sz * 0.48, sz * 0.46);
        sg.addColorStop(0, 'rgba(103, 216, 255, 0)');
        sg.addColorStop(0.8, `rgba(103, 216, 255, ${sa * 0.45})`);
        sg.addColorStop(1, `rgba(160, 238, 255, ${sa})`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(0, -sz * 0.48, sz * 0.42, sz * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(135, 228, 255, ${sa + 0.2})`;
        ctx.lineWidth = u.guarding ? 2.2 : 1.3;
        ctx.stroke();
        ctx.restore();
      }

      // Target arrow indicator above selected rival/ally (clean, never covers feet!)
      if (u.alive && flags.isSelectedTarget && flags.isValidTarget) {
        const ay = -sz * 0.98 - 14 + Math.sin(this.time * 6.5) * 4;
        ctx.fillStyle = u.team === 1 ? '#79e6ff' : '#69e682';
        ctx.beginPath();
        ctx.moveTo(0, ay + 10);
        ctx.lineTo(-8, ay - 2);
        ctx.lineTo(8, ay - 2);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    drawVfx(ctx) {
      // Beams & Solar/Heal Pillars
      for (const b of this.beams) {
        const p = b.t / b.dur;
        const a = Math.sin(p * Math.PI);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        if (b.pillar) {
          const w = 52 * (1 - p * 0.25);
          const g = ctx.createLinearGradient(b.x1 - w, 0, b.x1 + w, 0);
          g.addColorStop(0, hexToRgba(b.color, 0));
          g.addColorStop(0.35, hexToRgba(b.color, a * 0.55));
          g.addColorStop(0.5, `rgba(255,255,255,${a * 0.9})`);
          g.addColorStop(0.65, hexToRgba(b.color, a * 0.55));
          g.addColorStop(1, hexToRgba(b.color, 0));
          ctx.fillStyle = g;
          ctx.fillRect(b.x1 - w, 0, w * 2, b.y2 + 12);
        } else {
          ctx.strokeStyle = hexToRgba(b.color, a * 0.45);
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.x1, b.y1);
          ctx.lineTo(b.x2, b.y2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Shockwave Rings
      for (const r of this.rings) {
        const p = r.t / r.dur;
        const rad = r.radius * (0.25 + p * 0.85);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = hexToRgba(r.color, (1 - p) * 0.9);
        ctx.lineWidth = r.lineW * (1 - p * 0.55);
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rad, rad * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Elemental Slash Arcs
      for (const sl of this.slashes) {
        const t = 1 - sl.ttl / sl.maxTtl;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.globalAlpha = (1 - t) * 0.95;
        ctx.strokeStyle = sl.color;
        ctx.shadowBlur = 22;
        ctx.shadowColor = sl.color;
        ctx.lineWidth = (1 - t * 0.6) * 14;
        ctx.beginPath();
        ctx.arc(0, 0, sl.size * (0.62 + t * 0.48), -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (1 - t * 0.6) * 4.5;
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const p of this.particles) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = Math.max(0, p.ttl / p.maxTtl);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawCutIn(ctx, cut) {
      const p = 1 - cut.ttl / cut.maxTtl;
      const slide = p < 0.18 ? p / 0.18 : p > 0.82 ? (1 - p) / 0.18 : 1;
      const bandY = WORLD_H * 0.34;
      const bandH = 148;
      ctx.save();
      ctx.globalAlpha = Math.min(1, slide * 1.15);

      const g = ctx.createLinearGradient(0, bandY, WORLD_W, bandY + bandH);
      g.addColorStop(0, 'rgba(7, 11, 20, 0.92)');
      g.addColorStop(0.5, hexToRgba(cut.color, 0.36));
      g.addColorStop(1, 'rgba(7, 11, 20, 0.92)');
      ctx.fillStyle = g;
      ctx.fillRect(0, bandY, WORLD_W, bandH);

      ctx.fillStyle = cut.color;
      ctx.fillRect(0, bandY, WORLD_W, 3);
      ctx.fillRect(0, bandY + bandH - 3, WORLD_W, 3);

      const sheet = this.getPoseSheet(cut.heroId);
      if (sheet.complete && sheet.naturalWidth > 0) {
        const px = cut.team === 0 ? 150 + (1 - slide) * -120 : WORLD_W - 150 + (1 - slide) * 120;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, bandY, WORLD_W, bandH);
        ctx.clip();
        ctx.translate(px, bandY + bandH + 42);
        if (cut.team === 1) ctx.scale(-1, 1);
        ctx.drawImage(sheet, 3 * 256, 0, 256, 256, -125, -245, 250, 250);
        ctx.restore();
      }

      ctx.textAlign = 'center';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillStyle = cut.color;
      ctx.fillText(cut.name.toUpperCase(), WORLD_W / 2, bandY + 42);
      ctx.font = '900 34px Georgia, serif';
      ctx.fillStyle = '#fff9e6';
      ctx.fillText(cut.title, WORLD_W / 2, bandY + 86);
      if (cut.line) {
        ctx.font = 'italic 600 15px system-ui, sans-serif';
        ctx.fillStyle = '#dce9f8';
        ctx.fillText(`“${cut.line}”`, WORLD_W / 2, bandY + 120);
      }
      ctx.restore();
    }

    drawFloatTexts(ctx) {
      for (const f of this.floatTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (f.ttl / f.maxTtl) * 1.45);
        ctx.font = f.big ? '900 26px system-ui, sans-serif' : '800 14.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(5, 8, 15, 0.92)';
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }
    }
  }

  root.NexusRenderer = NexusRenderer;
})(window);
