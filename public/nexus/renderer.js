(function (root) {
  'use strict';

  const D = root.NexusData;

  const WORLD_W = 1280;
  const WORLD_H = 720;

  // Staggered 2.5D perspective formation slots (Player left facing right, Enemy right facing left!)
  const FORMATION = [
    [
      { x: 350, y: 465, scale: 0.92 },
      { x: 255, y: 555, scale: 1.0 },
      { x: 170, y: 635, scale: 1.08 },
    ],
    [
      { x: 930, y: 465, scale: 0.92 },
      { x: 1025, y: 555, scale: 1.0 },
      { x: 1110, y: 635, scale: 1.08 },
    ],
  ];

  const STATUS_META = {
    burn: { icon: '🔥', color: '#ff7038', label: 'Queimadura' },
    bleed: { icon: '🩸', color: '#ff4d6d', label: 'Sangramento' },
    regen: { icon: '✦', color: '#69e682', label: 'Regeneração' },
    taunt: { icon: '🛡', color: '#ffd954', label: 'Provocação' },
    vulnerable: { icon: '⚡', color: '#c58cff', label: 'Vulnerável' },
    atkUp: { icon: '▲', color: '#67d8ff', label: '+Ataque' },
  };

  class NexusRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.poseCache = new Map();
      this.arenaCache = new Map();
      this.particles = [];
      this.slashes = [];
      this.floatTexts = [];
      this.afterimages = [];
      this.shake = 0;
      this.hitStop = 0;
      this.anim = null; // Active choreographed attack animation!
      this.cutIn = null; // Cinematic Ultimate / Trio cut-in banner!
      this.unitVisual = new Map(); // uid -> { hitFlash, knockX, deathAlpha }
      this.time = 0;
      this.motes = Array.from({ length: 36 }, () => ({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        r: 1.2 + Math.random() * 2.5,
        vy: -8 - Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      }));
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

    getUnitRect(unit) {
      const p = this.slotPos(unit);
      const sz = 228 * p.scale;
      return { x: p.x - sz * 0.42, y: p.y - sz * 0.92, w: sz * 0.84, h: sz * 0.92, cx: p.x, cy: p.y - sz * 0.45 };
    }

    hitTestUnit(battle, x, y) {
      // Check front-to-back (higher Y first)
      const list = battle.state.units.filter((u) => u.alive).sort((a, b) => this.slotPos(b).y - this.slotPos(a).y);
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
      const isSkill = entry.slotKey === 'skill';
      const totalDur = (isUlt ? 1.15 : isSkill ? 0.82 : 0.66) / (speed || 1);

      // Voice cue!
      audio?.playVoice(actor.heroId, entry.slotKey);

      if (isUlt) {
        this.cutIn = {
          heroId: actor.heroId,
          name: actor.name,
          title: entry.slotKey === 'trio' ? '✦ RESSONÂNCIA DO TRIO ✦' : entry.skillName,
          line: actor.def.lines?.ultimate || '',
          color: cls.color,
          team: actor.team,
          ttl: 0.72 / (speed || 1),
          maxTtl: 0.72 / (speed || 1),
        };
      }

      const firstImpact = entry.impacts[0];
      const firstTarget = firstImpact ? battle.getUnit(firstImpact.targetUid) : null;
      const startPos = this.slotPos(actor);
      const tgtPos = firstTarget ? this.slotPos(firstTarget) : { x: actor.team === 0 ? 920 : 360, y: 540 };
      const melee = !entry.isAllyAction && ['dual', 'hammer', 'blade', 'scythe', 'spear', 'fist', 'sword'].includes(actor.def.weapon);

      this.anim = {
        entry,
        actorUid: actor.uid,
        color: cls.color,
        melee,
        startPos,
        strikeX: melee ? tgtPos.x + (actor.team === 0 ? -105 : 105) : startPos.x + (actor.team === 0 ? 55 : -55),
        strikeY: melee ? tgtPos.y : startPos.y,
        elapsed: 0,
        dur: totalDur,
        impacted: false,
        audio,
        battle,
        onComplete,
      };
    }

    spawnBurst(x, y, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.25 + Math.random() * 0.85);
        const ttl = 0.28 + Math.random() * 0.42;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 20,
          r: 2.2 + Math.random() * 4.5,
          color,
          ttl,
          maxTtl: ttl,
        });
      }
    }

    triggerImpacts(anim) {
      const { entry, battle, color, audio } = anim;
      const anyCrit = entry.impacts.some((i) => i.crit);
      const isUlt = entry.slotKey === 'ultimate' || entry.slotKey === 'trio';
      this.hitStop = isUlt ? 0.095 : anyCrit ? 0.065 : 0.038;
      this.shake = isUlt ? 16 : anyCrit ? 11 : 6;

      audio?.hit(entry.isAllyAction ? (entry.skillKind === 'heal' ? 'heal' : 'shield') : entry.slotKey, anyCrit);

      for (const imp of entry.impacts) {
        const u = battle.getUnit(imp.targetUid);
        if (!u) continue;
        const p = this.slotPos(u);
        const cy = p.y - 115 * p.scale;

        if (imp.heal) {
          this.spawnBurst(p.x, cy, '#69e682', 20, 110);
          this.floatTexts.push({ x: p.x, y: cy - 35, text: `+${imp.heal} HP`, color: '#7dff99', ttl: 1.1, maxTtl: 1.1, big: true });
        } else if (imp.shield) {
          this.spawnBurst(p.x, cy, '#67d8ff', 20, 110);
          this.floatTexts.push({ x: p.x, y: cy - 35, text: `+${imp.shield} ESCUDO`, color: '#8ee5ff', ttl: 1.1, maxTtl: 1.1, big: true });
        } else {
          const vis = this.unitVisual.get(u.uid) || { hitFlash: 0, knockX: 0 };
          vis.hitFlash = 0.22;
          vis.knockX = u.team === 1 ? 26 : -26;
          this.unitVisual.set(u.uid, vis);

          this.slashes.push({
            x: p.x,
            y: cy,
            color,
            angle: (Math.random() - 0.5) * 0.9 + (u.team === 1 ? -0.45 : 0.45),
            size: isUlt ? 155 : imp.crit ? 120 : 88,
            ttl: 0.34,
            maxTtl: 0.34,
          });
          this.spawnBurst(p.x, cy, imp.crit ? '#ffe670' : color, isUlt ? 34 : 20, isUlt ? 240 : 155);

          const tag = imp.combo ? `COMBO ${imp.damage}!` : imp.crit ? `CRÍTICO ${imp.damage}!` : `-${imp.damage}`;
          this.floatTexts.push({
            x: p.x + (Math.random() - 0.5) * 20,
            y: cy - 42,
            text: tag,
            color: imp.combo ? '#ff94f2' : imp.crit ? '#ffe566' : '#ffffff',
            ttl: 1.15,
            maxTtl: 1.15,
            big: imp.crit || imp.combo || isUlt,
          });
          if (imp.advantage === 'strong') {
            this.floatTexts.push({ x: p.x, y: cy - 68, text: '+25% VANTAGEM', color: '#7dff99', ttl: 0.95, maxTtl: 0.95, big: false });
          } else if (imp.advantage === 'weak') {
            this.floatTexts.push({ x: p.x, y: cy - 68, text: 'RESISTIDO', color: '#9eb0c4', ttl: 0.9, maxTtl: 0.9, big: false });
          }
        }
      }

      if (entry.bossPhaseTriggered) {
        this.shake = 18;
        this.floatTexts.push({
          x: WORLD_W / 2,
          y: 190,
          text: `☠ FASE II: ${entry.bossPhaseTriggered.phaseName.toUpperCase()}!`,
          color: '#ff6e84',
          ttl: 2.0,
          maxTtl: 2.0,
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

      this.shake = Math.max(0, this.shake - dt * 36);
      if (this.cutIn) {
        this.cutIn.ttl -= dt;
        if (this.cutIn.ttl <= 0) this.cutIn = null;
      }

      // Advance choreographed attack animation
      if (this.anim) {
        this.anim.elapsed += dt;
        const p = Math.min(1, this.anim.elapsed / this.anim.dur);
        if (!this.anim.impacted && p >= 0.48) {
          this.anim.impacted = true;
          this.triggerImpacts(this.anim);
        }
        if (p >= 1) {
          const done = this.anim.onComplete;
          this.anim = null;
          done?.();
        }
      }

      for (const vis of this.unitVisual.values()) {
        vis.hitFlash = Math.max(0, vis.hitFlash - dt);
        vis.knockX *= Math.pow(0.02, dt);
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].ttl -= dt;
        if (this.afterimages[i].ttl <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].ttl -= dt;
        if (this.slashes[i].ttl <= 0) this.slashes.splice(i, 1);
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
        p.vy += 180 * dt;
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const f = this.floatTexts[i];
        f.ttl -= dt;
        f.y -= 36 * dt;
        if (f.ttl <= 0) this.floatTexts.splice(i, 1);
      }
      for (const m of this.motes) {
        m.y += m.vy * dt;
        m.phase += dt * 2.2;
        if (m.y < -10) m.y = WORLD_H + 10;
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
      if (this.shake > 0.3) {
        ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      // 1. Painted Arena Backdrop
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

      // Atmospheric depth gradient so characters POP razor-sharp!
      const vig = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      vig.addColorStop(0, 'rgba(6, 12, 22, 0.45)');
      vig.addColorStop(0.55, 'rgba(6, 12, 22, 0.16)');
      vig.addColorStop(1, 'rgba(5, 9, 16, 0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Spotlight darken during Ultimate
      if (this.cutIn || (this.anim && (this.anim.entry.slotKey === 'ultimate' || this.anim.entry.slotKey === 'trio'))) {
        ctx.fillStyle = 'rgba(4, 8, 18, 0.52)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // 2. Ambient luminous motes
      for (const m of this.motes) {
        ctx.save();
        ctx.globalAlpha = 0.25 + Math.sin(m.phase) * 0.15;
        ctx.fillStyle = s.arena === 'forge' ? '#ffae52' : s.arena === 'tides' ? '#70f5e8' : '#79ceef';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Motion-blur afterimages
      for (const g of this.afterimages) {
        const sheet = this.getPoseSheet(g.heroId);
        if (!sheet.complete || !sheet.naturalWidth) continue;
        ctx.save();
        ctx.globalAlpha = (g.ttl / g.maxTtl) * 0.36;
        ctx.translate(g.x, g.y);
        if (g.flip) ctx.scale(-1, 1);
        const col = g.frame % 4, row = Math.floor(g.frame / 4);
        ctx.drawImage(sheet, col * 256, row * 256, 256, 256, -g.sz / 2, -g.sz, g.sz, g.sz);
        ctx.restore();
      }

      // 4. Units sorted back-to-front by Y (acting unit always on top!)
      const sorted = s.units
        .filter((u) => u.alive)
        .sort((a, b) => {
          if (this.anim?.actorUid === a.uid) return 1;
          if (this.anim?.actorUid === b.uid) return -1;
          return this.slotPos(a).y - this.slotPos(b).y;
        });

      for (const u of sorted) {
        this.drawUnit(ctx, battle, u, {
          isActive: activeUnit?.uid === u.uid && !this.anim,
          isValidTarget: validUids.has(u.uid) && !this.anim,
          isHovered: uiState.hoverUid === u.uid,
          activeUnit,
        });
      }

      // 5. Elemental Slash Arcs & Particles
      for (const sl of this.slashes) {
        const t = 1 - sl.ttl / sl.maxTtl;
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.globalAlpha = (1 - t) * 0.95;
        ctx.strokeStyle = sl.color;
        ctx.shadowBlur = 22;
        ctx.shadowColor = sl.color;
        ctx.lineWidth = (1 - t * 0.6) * 14;
        ctx.beginPath();
        ctx.arc(0, 0, sl.size * (0.65 + t * 0.45), -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (1 - t * 0.6) * 5;
        ctx.stroke();
        ctx.restore();
      }

      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.ttl / p.maxTtl);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Cinematic Ultimate / Trio Cut-In Banner!
      if (this.cutIn) {
        this.drawCutIn(ctx, this.cutIn);
      }

      // 7. Floating Combat Numbers
      for (const f of this.floatTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (f.ttl / f.maxTtl) * 1.45);
        ctx.font = f.big ? '900 26px system-ui, sans-serif' : '800 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#05080f';
        ctx.fillText(f.text, f.x + 2, f.y + 2);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }

      ctx.restore();
    }

    drawUnit(ctx, battle, u, flags) {
      const p = this.slotPos(u);
      const cls = D.CLASS_BY_ID[u.classId] || { color: '#79ceef', name: '' };
      const vis = this.unitVisual.get(u.uid) || { hitFlash: 0, knockX: 0 };
      const sz = 236 * p.scale;

      let drawX = p.x + vis.knockX;
      let drawY = p.y;
      let frame = 0;
      let scaleX = 1;
      let scaleY = 1;

      const isActing = this.anim && this.anim.actorUid === u.uid;
      if (isActing) {
        const prog = Math.min(1, this.anim.elapsed / this.anim.dur);
        // Step cleanly through all 8 hand-painted poses (0..7)!
        frame = Math.min(7, Math.floor(prog * 8));
        if (prog < 0.35) {
          const t = prog / 0.35;
          const ease = 1 - Math.pow(1 - t, 3);
          drawX = p.x + (this.anim.strikeX - p.x) * ease;
          drawY = p.y + (this.anim.strikeY - p.y) * ease - Math.sin(t * Math.PI) * 18;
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
        } else if (prog < 0.65) {
          drawX = this.anim.strikeX;
          drawY = this.anim.strikeY;
          scaleX = 1.07;
          scaleY = 0.96;
        } else {
          const t = (prog - 0.65) / 0.35;
          const ease = t * t * (3 - 2 * t);
          drawX = this.anim.strikeX + (p.x - this.anim.strikeX) * ease;
          drawY = this.anim.strikeY + (p.y - this.anim.strikeY) * ease;
        }
      } else {
        // Living organic idle breathing & subtle cloak buoyancy!
        const breathe = Math.sin(this.time * 2.8 + u.slot * 1.7 + u.team * 2.1);
        scaleY = 1 + breathe * 0.022;
        scaleX = 1 - breathe * 0.012;
        if (vis.hitFlash > 0) {
          scaleX = 0.92;
          scaleY = 1.06;
        }
      }

      // Ground Pedestal & Shadow
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(0, -6, 68 * p.scale, 18 * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Active turn glowing cyan/gold ring
      if (flags.isActive) {
        const pulse = 1 + Math.sin(this.time * 5.2) * 0.07;
        ctx.strokeStyle = '#79e6ff';
        ctx.shadowBlur = 16;
        ctx.shadowColor = '#79e6ff';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(0, -6, 76 * p.scale * pulse, 21 * p.scale * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Valid target reticle
      if (flags.isValidTarget) {
        const col = flags.isHovered ? '#ffe566' : u.team === 1 ? '#ff647c' : '#69e682';
        ctx.strokeStyle = col;
        ctx.lineWidth = flags.isHovered ? 3.5 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.ellipse(0, -6, 80 * p.scale, 23 * p.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Painted 8-Frame Transparent Sprite!
      const sheet = this.getPoseSheet(u.heroId);
      ctx.save();
      if (u.team === 1) ctx.scale(-scaleX, scaleY);
      else ctx.scale(scaleX, scaleY);

      if (sheet.complete && sheet.naturalWidth > 0) {
        const col = frame % 4;
        const row = Math.floor(frame / 4);
        if (vis.hitFlash > 0) {
          ctx.filter = 'brightness(2.2) saturate(0.4)';
        }
        ctx.drawImage(sheet, col * 256, row * 256, 256, 256, -sz / 2, -sz + 14, sz, sz);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = cls.color;
        ctx.beginPath();
        ctx.arc(0, -sz * 0.45, 42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Shield bubble aura
      if (u.shield > 0) {
        ctx.strokeStyle = 'rgba(103, 216, 255, 0.72)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -sz * 0.44, 62 * p.scale, 88 * p.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      // Clean Tactical Floating HUD Plate under/above feet
      const plateY = drawY + 12;
      const barW = 114;
      ctx.save();
      ctx.translate(drawX, plateY);

      // Name + Class dot
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#05080f';
      ctx.fillText(u.name, 1, -2);
      ctx.fillStyle = u.isBoss ? '#ff99a8' : '#f2f6fc';
      ctx.fillText(u.name, 0, -3);

      // HP Bar
      ctx.fillStyle = 'rgba(6, 10, 18, 0.9)';
      ctx.fillRect(-barW / 2 - 1, 2, barW + 2, 10);
      const hpPct = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = u.team === 0 ? '#5ce68a' : '#ff5e78';
      ctx.fillRect(-barW / 2, 3, barW * hpPct, 8);

      // Shield overlay bar
      if (u.shield > 0) {
        const shPct = Math.min(1, u.shield / u.maxHp);
        ctx.fillStyle = '#67d8ff';
        ctx.fillRect(-barW / 2, 3, barW * shPct, 3);
      }

      // Energy Bar
      ctx.fillStyle = 'rgba(6, 10, 18, 0.9)';
      ctx.fillRect(-barW / 2 - 1, 13, barW + 2, 5);
      ctx.fillStyle = '#5cc8ff';
      ctx.fillRect(-barW / 2, 14, barW * (u.energy / u.maxEnergy), 3);

      // Status Pills
      const stKeys = Object.keys(u.statuses);
      if (stKeys.length) {
        let sx = -((stKeys.length - 1) * 18) / 2;
        for (const k of stKeys) {
          const m = STATUS_META[k];
          if (!m) continue;
          ctx.fillStyle = '#0b1220';
          ctx.strokeStyle = m.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(sx, -24, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = '700 9px system-ui, sans-serif';
          ctx.fillStyle = m.color;
          ctx.fillText(String(u.statuses[k]), sx, -21);
          sx += 20;
        }
      }

      // Hover Advantage Preview Pill
      if (flags.isValidTarget && flags.isHovered && flags.activeUnit && u.team !== flags.activeUnit.team) {
        const mult = battle.classMultiplier(flags.activeUnit.classId, u.classId);
        if (mult !== 1) {
          const label = mult > 1 ? '+25% VANTAGEM' : '-15% RESISTIDO';
          const bgCol = mult > 1 ? '#153b27' : '#3b1d26';
          const fgCol = mult > 1 ? '#7dff9e' : '#ff99a8';
          ctx.fillStyle = bgCol;
          ctx.strokeStyle = fgCol;
          ctx.lineWidth = 1.5;
          ctx.fillRect(-58, -sz - 12, 116, 20);
          ctx.strokeRect(-58, -sz - 12, 116, 20);
          ctx.font = '800 10px system-ui, sans-serif';
          ctx.fillStyle = fgCol;
          ctx.fillText(label, 0, -sz + 2);
        }
      }

      ctx.restore();
    }

    drawCutIn(ctx, c) {
      const p = 1 - c.ttl / c.maxTtl;
      const slide = p < 0.2 ? p / 0.2 : p > 0.82 ? (1 - p) / 0.18 : 1;
      const y = 215;
      const h = 152;
      ctx.save();
      ctx.globalAlpha = Math.min(1, slide * 1.2);

      // Diagonal speed stripe band
      ctx.fillStyle = 'rgba(7, 13, 24, 0.92)';
      ctx.beginPath();
      ctx.moveTo(0, y + 18);
      ctx.lineTo(WORLD_W, y - 14);
      ctx.lineTo(WORLD_W, y + h - 14);
      ctx.lineTo(0, y + h + 18);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = c.color;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Hero close-up portrait inside cut-in
      const sheet = this.getPoseSheet(c.heroId);
      if (sheet.complete && sheet.naturalWidth > 0) {
        const px = c.team === 0 ? 190 * slide : WORLD_W - 190 * slide;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, y + 18);
        ctx.lineTo(WORLD_W, y - 14);
        ctx.lineTo(WORLD_W, y + h - 14);
        ctx.lineTo(0, y + h + 18);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(sheet, 512, 0, 256, 256, px - 135, y - 35, 270, 270);
        ctx.restore();
      }

      // Ultimate Title + Voiced Line
      ctx.textAlign = 'center';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillStyle = c.color;
      ctx.fillText(c.name.toUpperCase(), WORLD_W / 2, y + 48);
      ctx.font = '900 34px Georgia, serif';
      ctx.fillStyle = '#fff6dc';
      ctx.fillText(c.title, WORLD_W / 2, y + 92);
      if (c.line) {
        ctx.font = 'italic 600 15px system-ui, sans-serif';
        ctx.fillStyle = '#cfe4f7';
        ctx.fillText(`“${c.line}”`, WORLD_W / 2, y + 124);
      }

      ctx.restore();
    }
  }

  root.NexusRenderer = NexusRenderer;
})(window);
