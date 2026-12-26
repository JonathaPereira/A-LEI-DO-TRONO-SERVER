(function (root) {
  'use strict';

  const D = root.AtalaiaData;

  class AtalaiaRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.particles = [];
      this.floatTexts = [];
      this.rings = [];
      this.cones = [];
      this.ambient = [];
      this.shake = 0;
      this.towerSheet = new Image();
      this.towerSheet.src = './assets/towers.webp';
      this.towerSheetReady = false;
      this.towerSheet.onload = () => {
        this.towerSheetReady = true;
      };
      this.initAmbient();
    }

    initAmbient() {
      this.ambient = Array.from({ length: 44 }, () => ({
        x: Math.random() * D.WORLD_W,
        y: Math.random() * D.WORLD_H,
        r: 1.2 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      }));
    }

    ingestEvents(events, audio) {
      for (const ev of events) {
        if (ev.type === 'shoot') {
          audio?.shoot(ev.towerType || ev.type);
        }
        if (ev.type === 'build') {
          audio?.build();
          this.spawnBurst(ev.x, ev.y, ev.color, 18, 95);
          this.rings.push({ x: ev.x, y: ev.y, r: 10, maxR: 54, color: ev.color, ttl: 0.42, maxTtl: 0.42 });
        } else if (ev.type === 'upgrade') {
          audio?.upgrade();
          this.spawnBurst(ev.x, ev.y, '#ffe57a', 24, 120);
          this.rings.push({ x: ev.x, y: ev.y, r: 14, maxR: 68, color: '#ffe57a', ttl: 0.48, maxTtl: 0.48 });
          this.floatTexts.push({ x: ev.x, y: ev.y - 26, text: `NV. ${ev.level}`, color: '#ffe57a', ttl: 1.0, maxTtl: 1.0, big: true });
        } else if (ev.type === 'evolve') {
          audio?.evolve();
          this.shake = Math.max(this.shake, 7);
          this.spawnBurst(ev.x, ev.y, '#ffe57a', 38, 165);
          this.rings.push({ x: ev.x, y: ev.y, r: 16, maxR: 98, color: ev.color, ttl: 0.65, maxTtl: 0.65 });
          this.floatTexts.push({ x: ev.x, y: ev.y - 34, text: `✦ ${ev.name}`, color: '#ffe885', ttl: 1.6, maxTtl: 1.6, big: true });
        } else if (ev.type === 'explosion') {
          this.shake = Math.max(this.shake, ev.radius > 80 ? 6 : 3);
          this.spawnBurst(ev.x, ev.y, ev.color, 20, ev.radius * 1.4);
          this.rings.push({ x: ev.x, y: ev.y, r: 10, maxR: ev.radius, color: ev.color, ttl: 0.36, maxTtl: 0.36 });
        } else if (ev.type === 'flame_cone') {
          this.cones.push({ x: ev.x, y: ev.y, angle: ev.angle, range: ev.range, color: ev.color, ttl: 0.16, maxTtl: 0.16 });
        } else if (ev.type === 'synergy') {
          audio?.synergy();
          this.shake = Math.max(this.shake, 6);
          this.spawnBurst(ev.x, ev.y, ev.color, 26, 150);
          this.rings.push({ x: ev.x, y: ev.y, r: 12, maxR: ev.radius + 14, color: ev.color, ttl: 0.55, maxTtl: 0.55 });
          this.floatTexts.push({ x: ev.x, y: ev.y - 30, text: `✦ ${ev.name}!`, color: ev.color, ttl: 1.25, maxTtl: 1.25, big: true });
        } else if (ev.type === 'spell') {
          audio?.spell();
          this.shake = Math.max(this.shake, 9);
          this.spawnBurst(ev.x, ev.y, ev.color, 36, 180);
          this.rings.push({ x: ev.x, y: ev.y, r: 14, maxR: ev.radius || 180, color: ev.color, ttl: 0.6, maxTtl: 0.6 });
        } else if (ev.type === 'kill') {
          audio?.kill(ev.boss);
          this.spawnBurst(ev.x, ev.y, ev.color, ev.boss ? 48 : 12, ev.boss ? 190 : 85);
          if (ev.boss) this.shake = Math.max(this.shake, 11);
          this.floatTexts.push({ x: ev.x, y: ev.y - 10, text: `+${ev.gold}g`, color: '#ffd954', ttl: 0.85, maxTtl: 0.85, big: ev.boss });
        } else if (ev.type === 'hit_text') {
          this.floatTexts.push({ x: ev.x, y: ev.y, text: ev.text, color: ev.color, ttl: 0.68, maxTtl: 0.68, big: ev.big });
        } else if (ev.type === 'crystal_hit') {
          audio?.crystalHit();
          this.shake = Math.max(this.shake, 9);
        } else if (ev.type === 'wave_start') {
          if (ev.isBoss) audio?.bossHorn();
        } else if (ev.type === 'wave_clear') {
          audio?.waveClear();
        } else if (ev.type === 'boss_phase2') {
          audio?.bossHorn();
          this.shake = Math.max(this.shake, 10);
          this.rings.push({ x: ev.x, y: ev.y, r: 20, maxR: 150, color: '#ff4d6d', ttl: 0.75, maxTtl: 0.75 });
          this.floatTexts.push({ x: ev.x, y: ev.y - 44, text: ev.text, color: '#ff7a8a', ttl: 2.2, maxTtl: 2.2, big: true });
        } else if (ev.type === 'emp') {
          this.rings.push({ x: ev.x2, y: ev.y2, r: 6, maxR: 48, color: '#d58cff', ttl: 0.45, maxTtl: 0.45 });
        } else if (ev.type === 'victory') {
          audio?.victory();
        } else if (ev.type === 'defeat') {
          audio?.defeat();
        }
      }
    }

    spawnBurst(x, y, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.3 + Math.random() * 0.7);
        const ttl = 0.28 + Math.random() * 0.42;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 2 + Math.random() * 3.4,
          color,
          ttl,
          maxTtl: ttl,
        });
      }
    }

    updateVfx(dt) {
      this.shake = Math.max(0, this.shake - dt * 24);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.ttl -= dt;
        if (p.ttl <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.ttl -= dt;
        if (r.ttl <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.cones.length - 1; i >= 0; i--) {
        const c = this.cones[i];
        c.ttl -= dt;
        if (c.ttl <= 0) this.cones.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const f = this.floatTexts[i];
        f.ttl -= dt;
        f.y -= 28 * dt;
        if (f.ttl <= 0) this.floatTexts.splice(i, 1);
      }
      for (const a of this.ambient) {
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        a.phase += dt * 2.2;
        if (a.y < -10) a.y = D.WORLD_H + 10;
        if (a.x < -10) a.x = D.WORLD_W + 10;
        if (a.x > D.WORLD_W + 10) a.x = -10;
      }
    }

    render(engine, uiState) {
      const ctx = this.ctx;
      const s = engine.state;
      const pal = s.map.palette;

      ctx.save();
      if (this.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      // 1. Atmospheric biome background
      const grad = ctx.createLinearGradient(0, 0, 0, D.WORLD_H);
      grad.addColorStop(0, pal.bgTop);
      grad.addColorStop(1, pal.bgBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, D.WORLD_W, D.WORLD_H);

      // Subtle tactical grid & radial vignette glow
      const glow = ctx.createRadialGradient(s.map.crystal.x, s.map.crystal.y, 20, s.map.crystal.x, s.map.crystal.y, 440);
      glow.addColorStop(0, pal.accent + '28');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, D.WORLD_W, D.WORLD_H);

      this.drawBiomeDecor(ctx, s.map, s.time);

      // 2. Winding stone roads
      this.drawRoads(ctx, s.map, s.time, !s.waveActive);

      // 3. Pools (acid / napalm)
      for (const pool of s.pools) {
        const alpha = Math.min(0.62, (pool.ttl / pool.maxTtl) * 0.72);
        const pg = ctx.createRadialGradient(pool.x, pool.y, 4, pool.x, pool.y, pool.radius);
        const c = pool.element === 'fire' ? '255,105,40' : '90,235,95';
        pg.addColorStop(0, `rgba(${c},${alpha})`);
        pg.addColorStop(0.7, `rgba(${c},${alpha * 0.5})`);
        pg.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pool.x, pool.y, pool.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Barricades
      for (const b of s.barricades) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.fillStyle = '#204a2b';
        ctx.strokeStyle = '#6cf07a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const r = k % 2 === 0 ? 24 : 14;
          ctx[k === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // HP bar
        const pct = Math.max(0, b.hp / b.maxHp);
        ctx.fillStyle = '#09120c';
        ctx.fillRect(-18, -28, 36, 5);
        ctx.fillStyle = '#6cf07a';
        ctx.fillRect(-18, -28, 36 * pct, 5);
        ctx.restore();
      }

      // 5. Build Pads
      this.drawPads(ctx, engine, uiState);

      // 6. Selected Tower Range & Synergy Preview Lines
      this.drawRangeAndSynergies(ctx, engine, uiState);

      // 7. Crystal Citadel
      this.drawCrystal(ctx, s.map.crystal, s.crystalHp / s.crystalMax, s.time);

      // 8. Towers (layered pedestal + painted sprite + live weapon/aura!)
      for (const t of s.towers) {
        this.drawTower(ctx, engine, t, uiState.selectedTowerId === t.id, s.time);
      }

      // 9. Flame Cones
      for (const c of this.cones) {
        const a = c.ttl / c.maxTtl;
        ctx.save();
        ctx.translate(c.x, c.y - 8);
        ctx.rotate(c.angle);
        const cg = ctx.createRadialGradient(12, 0, 4, 12, 0, c.range);
        cg.addColorStop(0, `rgba(255,245,170,${0.7 * a})`);
        cg.addColorStop(0.55, `rgba(255,110,40,${0.55 * a})`);
        cg.addColorStop(1, 'rgba(255,50,15,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, c.range, -0.52, 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 10. Enemies (sorted by Y for clean isometric depth, flying on top!)
      const sortedEnemies = s.enemies.slice().sort((a, b) => (a.def.flying ? 1 : 0) - (b.def.flying ? 1 : 0) || a.y - b.y);
      for (const e of sortedEnemies) {
        this.drawEnemy(ctx, e, s.time);
      }

      // 11. Beams (Solar & Chain Lightning)
      for (const b of s.beams) {
        ctx.save();
        if (b.lightning) {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = b.width;
          ctx.shadowBlur = 12;
          ctx.shadowColor = b.color;
          ctx.beginPath();
          ctx.moveTo(b.x1, b.y1);
          const steps = 5;
          for (let k = 1; k < steps; k++) {
            const t = k / steps;
            const jx = (Math.random() - 0.5) * 16;
            const jy = (Math.random() - 0.5) * 16;
            ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + jx, b.y1 + (b.y2 - b.y1) * t + jy);
          }
          ctx.lineTo(b.x2, b.y2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = b.width;
          ctx.shadowBlur = 16;
          ctx.shadowColor = b.color;
          ctx.beginPath();
          ctx.moveTo(b.x1, b.y1);
          ctx.lineTo(b.x2, b.y2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1, b.width * 0.42);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 12. Projectiles
      for (const p of s.projectiles) {
        ctx.save();
        ctx.translate(p.x, p.y);
        const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);
        ctx.rotate(ang);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        if (p.typeId === 'ballista') {
          ctx.fillRect(-10, -2, 18, 4);
          ctx.fillStyle = '#fff5cc';
          ctx.beginPath();
          ctx.moveTo(11, 0);
          ctx.lineTo(4, -4);
          ctx.lineTo(4, 4);
          ctx.fill();
        } else if (p.typeId === 'mortar') {
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff3b0';
          ctx.beginPath();
          ctx.arc(-2, -1, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 13. Shockwave Rings & Particles
      for (const r of this.rings) {
        const t = 1 - r.ttl / r.maxTtl;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = 3.5 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * t, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.ttl / p.maxTtl);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 14. Spell Target Reticle
      if (uiState.activeSpellIndex !== null && uiState.mouse) {
        const card = s.hand[uiState.activeSpellIndex];
        if (card && (card.def.target === 'ground' || card.def.target === 'road')) {
          const rad = card.def.radius || 90;
          ctx.save();
          ctx.strokeStyle = card.def.color;
          ctx.fillStyle = card.def.color + '24';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(uiState.mouse.x, uiState.mouse.y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 15. Global Buff Screen Rim (Overcharge / Time Slow / Midas)
      if (s.buffs.overcharge > 0 || s.buffs.timeSlow > 0 || s.buffs.midas > 0) {
        const tint = s.buffs.overcharge > 0 ? '#ffd954' : s.buffs.timeSlow > 0 ? '#b88aff' : '#f5c74c';
        ctx.save();
        ctx.strokeStyle = tint + '66';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, D.WORLD_W - 8, D.WORLD_H - 8);
        ctx.restore();
      }

      // 16. Ambient biome motes
      for (const a of this.ambient) {
        ctx.save();
        ctx.globalAlpha = 0.2 + Math.sin(a.phase) * 0.16;
        ctx.fillStyle = pal.particle;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 17. Floating Combat Text
      for (const f of this.floatTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (f.ttl / f.maxTtl) * 1.4);
        ctx.font = f.big ? '800 15px system-ui, sans-serif' : '700 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#070a0d';
        ctx.fillText(f.text, f.x + 1.5, f.y + 1.5);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }

      ctx.restore();
    }

    drawBiomeDecor(ctx, map, time) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      // Subtle contour rings
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = map.palette.accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(210 + i * 195, 110 + (i % 2) * 480, 120 + i * 18, 65, 0.2 * i, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Subtle decorative rocks/trees outside road & pads
      ctx.globalAlpha = 0.4;
      const props = [
        [75, 70], [1120, 75], [85, 650], [1125, 645], [530, 58], [665, 658],
        [45, 355], [475, 655], [860, 68], [1025, 650],
      ];
      for (const [px, py] of props) {
        ctx.fillStyle = '#070c0f';
        ctx.beginPath();
        ctx.ellipse(px, py + 12, 22, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = map.palette.roadOuter;
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = map.palette.accent;
        ctx.globalAlpha = 0.22 + Math.sin(time * 1.5 + px) * 0.08;
        ctx.beginPath();
        ctx.arc(px - 4, py - 4, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.4;
      }
      ctx.restore();
    }

    drawRoads(ctx, map, time, showArrows) {
      const pal = map.palette;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const pts of map.paths) {
        // Outer drop shadow
        ctx.strokeStyle = 'rgba(0,0,0,0.48)';
        ctx.lineWidth = 56;
        ctx.beginPath();
        pts.forEach((p, i) => ctx[i === 0 ? 'moveTo' : 'lineTo'](p.x, p.y + 4));
        ctx.stroke();

        // Outer curb
        ctx.strokeStyle = pal.roadOuter;
        ctx.lineWidth = 50;
        ctx.beginPath();
        pts.forEach((p, i) => ctx[i === 0 ? 'moveTo' : 'lineTo'](p.x, p.y));
        ctx.stroke();

        // Inner road bed
        ctx.strokeStyle = pal.roadInner;
        ctx.lineWidth = 40;
        ctx.stroke();

        // Dashed cobblestone center line
        ctx.strokeStyle = pal.roadStone;
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 16]);
        ctx.lineDashOffset = showArrows ? -time * 28 : 0;
        ctx.stroke();
        ctx.setLineDash([]);

        // Spawn portal vortex at entry
        const start = pts[0];
        const px = Math.max(16, start.x + 28);
        const py = start.y;
        const pg = ctx.createRadialGradient(px, py, 4, px, py, 30);
        pg.addColorStop(0, '#ff4d6d');
        pg.addColorStop(0.55, '#8a2be288');
        pg.addColorStop(1, 'transparent');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, 30, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawPads(ctx, engine, uiState) {
      const s = engine.state;
      for (const pad of s.pads) {
        if (pad.towerId !== null) continue;
        const hovered = uiState.hoverPadIndex === pad.index;
        const placing = uiState.selectedBuildType !== null;
        ctx.save();
        ctx.translate(pad.x, pad.y);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(0, 8, 28, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        // Stone octagon base
        ctx.fillStyle = hovered && placing ? '#364d3e' : '#212b33';
        ctx.strokeStyle =
          pad.bonus === 'high'
            ? '#f0c45d'
            : pad.bonus === 'rune'
              ? '#c48bff'
              : hovered
                ? '#a8e6cf'
                : '#4a5c6b';
        ctx.lineWidth = hovered ? 2.8 : 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner emblem
        ctx.fillStyle =
          pad.bonus === 'high' ? '#ffd966' : pad.bonus === 'rune' ? '#d4a6ff' : '#6c8091';
        ctx.font = '800 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pad.bonus === 'high' ? '▲ +ALC' : pad.bonus === 'rune' ? '✦ +DANO' : '+', 0, 3);
        ctx.restore();
      }
    }

    drawRangeAndSynergies(ctx, engine, uiState) {
      const s = engine.state;
      let focusX = null,
        focusY = null,
        focusRange = 0,
        focusElement = null,
        focusColor = '#ffd954';

      if (uiState.selectedTowerId) {
        const t = s.towers.find((x) => x.id === uiState.selectedTowerId);
        if (t) {
          const st = engine.computeTowerStats(t);
          const base = D.TOWER_BY_ID[t.typeId];
          focusX = t.x;
          focusY = t.y;
          focusRange = st.range;
          focusElement = base.element;
          focusColor = base.color;
        }
      } else if (uiState.selectedBuildType && uiState.hoverPadIndex !== null) {
        const pad = s.pads[uiState.hoverPadIndex];
        const base = D.TOWER_BY_ID[uiState.selectedBuildType];
        if (pad && pad.towerId === null && base) {
          focusX = pad.x;
          focusY = pad.y;
          focusRange = base.range * (pad.bonus === 'high' ? 1.18 : 1);
          focusElement = base.element;
          focusColor = base.color;
        }
      }

      if (focusX === null) return;

      ctx.save();
      ctx.fillStyle = focusColor + '16';
      ctx.strokeStyle = focusColor + '99';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(focusX, focusY, focusRange, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Highlight elemental synergy partner towers!
      for (const other of s.towers) {
        const oBase = D.TOWER_BY_ID[other.typeId];
        if (other.x === focusX && other.y === focusY) continue;
        const d = Math.hypot(other.x - focusX, other.y - focusY);
        if (d > focusRange + oBase.range * 0.8) continue;
        for (const syn of Object.values(D.SYNERGIES)) {
          if (
            (syn.elements[0] === focusElement && syn.elements[1] === oBase.element) ||
            (syn.elements[1] === focusElement && syn.elements[0] === oBase.element)
          ) {
            ctx.strokeStyle = syn.color;
            ctx.lineWidth = 2.4;
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.moveTo(focusX, focusY);
            ctx.lineTo(other.x, other.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = syn.color;
            ctx.font = '800 10px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`✦ ${syn.name}`, (focusX + other.x) / 2, (focusY + other.y) / 2 - 6);
          }
        }
      }
      ctx.restore();
    }

    drawCrystal(ctx, pos, hpRatio, time) {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      const pulse = 1 + Math.sin(time * 3.2) * 0.06;

      // Ground sanctuary aura
      const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 62 * pulse);
      aura.addColorStop(0, hpRatio > 0.35 ? 'rgba(92,205,255,0.55)' : 'rgba(255,80,100,0.6)');
      aura.addColorStop(1, 'transparent');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 62 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Rotating runic ring
      ctx.save();
      ctx.rotate(time * 0.6);
      ctx.strokeStyle = '#ffd966aa';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 4, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Stone pedestal
      ctx.fillStyle = '#253142';
      ctx.strokeStyle = '#d4b46c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 12, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Faceted Crystal Spire
      const bob = Math.sin(time * 2.6) * 4;
      ctx.translate(0, bob - 8);
      ctx.fillStyle = hpRatio > 0.35 ? '#58caff' : '#ff5e78';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(18, -4);
      ctx.lineTo(0, 20);
      ctx.lineTo(-18, -4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hpRatio > 0.35 ? '#c7f2ff' : '#ffc2cc';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(10, -4);
      ctx.lineTo(0, 12);
      ctx.lineTo(-6, -4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ffffffcc';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    drawTower(ctx, engine, tower, selected, time) {
      const base = D.TOWER_BY_ID[tower.typeId];
      const stats = engine.computeTowerStats(tower);
      ctx.save();
      ctx.translate(tower.x, tower.y);

      // Sanctuary buff aura ring
      if (base.isSupport && tower.empTimer <= 0) {
        const pulse = 0.2 + Math.sin(time * 2.5) * 0.08;
        ctx.strokeStyle = `rgba(196,138,255,${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, stats.range, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Selection glow
      if (selected) {
        ctx.strokeStyle = '#ffe57a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 4, 31, 20, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Pedestal shadow
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 10, 27, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tier ring glow
      ctx.fillStyle = tower.evolution ? '#3b2c12' : '#1b242c';
      ctx.strokeStyle = tower.evolution ? '#ffe066' : base.color;
      ctx.lineWidth = tower.evolution ? 3 : 2;
      ctx.beginPath();
      ctx.ellipse(0, 4, 26, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Painted isometric sprite cropped cleanly from assets/towers.webp inside a crisp emblem!
      const recoilY = -tower.recoil * 3;
      if (this.towerSheetReady) {
        const col = base.artIndex % 4;
        const row = Math.floor(base.artIndex / 4);
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, -10 + recoilY, 24, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(this.towerSheet, col * 256, row * 256, 256, 256, -26, -36 + recoilY, 52, 52);
        ctx.restore();
        // Rim around painted medallion
        ctx.strokeStyle = tower.evolution ? '#ffe066' : base.color;
        ctx.lineWidth = tower.evolution ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(0, -10 + recoilY, 24, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = base.color;
        ctx.beginPath();
        ctx.arc(0, -10 + recoilY, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Live directional aiming chevron on turret rim (gives immediate combat feedback!)
      if (!base.isSupport) {
        const ax = Math.cos(tower.angle) * 26;
        const ay = -10 + recoilY + Math.sin(tower.angle) * 26;
        ctx.fillStyle = '#fff6cc';
        ctx.beginPath();
        ctx.arc(ax, ay, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Level stars / Evolution Crown
      ctx.textAlign = 'center';
      if (tower.evolution) {
        ctx.fillStyle = '#ffe566';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.fillText('★ IV', 0, -37);
      } else {
        ctx.fillStyle = '#ffd966';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.fillText('★'.repeat(tower.level), 0, -36);
      }

      // Buffed indicator
      if (stats.buffed) {
        ctx.fillStyle = '#d8a6ff';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.fillText('⚡', 22, -24);
      }

      // EMP Disabled overlay
      if (tower.empTimer > 0) {
        ctx.strokeStyle = '#d58cff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -10, 27, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#f0c4ff';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.fillText('EMP', 0, 22);
      }

      ctx.restore();
    }

    drawEnemy(ctx, e, time) {
      const def = e.def;
      const r = def.radius;
      const bob = Math.sin(e.walkPhase) * (def.flying ? 4.5 : 2.2);
      const lift = def.flying ? -14 : 0;

      ctx.save();
      ctx.translate(e.x, e.y);

      if (def.stealth && e.revealedTimer <= 0) ctx.globalAlpha = 0.28;

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.7, r * 0.9, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Boss Phase II crimson aura
      if (def.boss && e.phase2Triggered) {
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, lift + bob, r + 8 + Math.sin(time * 9) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Herald Haste aura
      if (def.hasteAura) {
        ctx.strokeStyle = '#ffe07844';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, def.hasteRange * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(0, lift + bob);

      // Animated wings for Gargoyle
      if (def.flying) {
        const flap = Math.sin(time * 14 + e.id) * 9;
        ctx.fillStyle = '#4c3859';
        ctx.strokeStyle = def.accent;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(-r - 12, -8 + flap);
        ctx.lineTo(-r - 4, 6 + flap * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(r + 12, -8 + flap);
        ctx.lineTo(r + 4, 6 + flap * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Animated legs for Spiders / Broodmother
      if (e.typeId === 'spider' || e.typeId === 'broodmother' || e.typeId === 'spiderling') {
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        for (let leg = -1; leg <= 1; leg++) {
          const swing = Math.sin(e.walkPhase + leg * 1.4) * 3;
          ctx.beginPath();
          ctx.moveTo(-r * 0.5, leg * 4);
          ctx.lineTo(-r - 6, leg * 7 + swing);
          ctx.moveTo(r * 0.5, leg * 4);
          ctx.lineTo(r + 6, leg * 7 - swing);
          ctx.stroke();
        }
      }

      // Main silhouette body
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : def.color;
      ctx.strokeStyle = e.slowTimer > 0 ? '#80eaff' : e.burnTimer > 0 ? '#ff7038' : def.accent;
      ctx.lineWidth = def.boss ? 3 : 2;
      ctx.beginPath();
      if (def.boss || e.typeId === 'golem' || e.typeId === 'dreadknight') {
        // Armored hex torso
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 - Math.PI / 6;
          ctx[k === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
      } else {
        ctx.arc(0, 0, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      // Boss Crown / Horns
      if (def.boss) {
        ctx.fillStyle = def.accent;
        ctx.beginPath();
        ctx.moveTo(-12, -r + 2);
        ctx.lineTo(-16, -r - 11);
        ctx.lineTo(-5, -r - 2);
        ctx.lineTo(0, -r - 14);
        ctx.lineTo(5, -r - 2);
        ctx.lineTo(16, -r - 11);
        ctx.lineTo(12, -r + 2);
        ctx.closePath();
        ctx.fill();
      }

      // Glowing Eyes
      ctx.fillStyle = e.hitFlash > 0 ? '#111' : def.accent;
      const eyeR = def.boss ? 3.5 : 2.2;
      ctx.beginPath();
      ctx.arc(-r * 0.3, -2, eyeR, 0, Math.PI * 2);
      ctx.arc(r * 0.3, -2, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // Arcane Shield Bubble
      if (e.shield > 0) {
        ctx.strokeStyle = '#73c6ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rooted vines
      if (e.rootTimer > 0) {
        ctx.strokeStyle = '#6cf07a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 3, r + 2, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }

      ctx.restore();

      // Status icons & Health / Shield bar
      const barW = def.boss ? 58 : Math.max(26, r * 2.1);
      const barY = lift - r - 12;
      ctx.fillStyle = '#090d12';
      ctx.fillRect(-barW / 2 - 1, barY - 1, barW + 2, 6);
      const hpPct = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = def.boss ? '#ff4d6d' : hpPct > 0.5 ? '#57e37c' : hpPct > 0.25 ? '#f5c74c' : '#ff5252';
      ctx.fillRect(-barW / 2, barY, barW * hpPct, 4);
      if (e.shieldMax > 0 && e.shield > 0) {
        ctx.fillStyle = '#6bc8ff';
        ctx.fillRect(-barW / 2, barY - 3, barW * (e.shield / e.shieldMax), 2.5);
      }

      // Mini elemental status dots
      let dotX = -barW / 2 + 2;
      const dotY = barY - 6;
      if (e.burnTimer > 0) {
        ctx.fillStyle = '#ff7038';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2.5, 0, Math.PI * 2);
        ctx.fill();
        dotX += 7;
      }
      if (e.slowTimer > 0) {
        ctx.fillStyle = '#7be8ff';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2.5, 0, Math.PI * 2);
        ctx.fill();
        dotX += 7;
      }
      if (e.poisonTimer > 0) {
        ctx.fillStyle = '#6ee663';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2.5, 0, Math.PI * 2);
        ctx.fill();
        dotX += 7;
      }
      if (e.shred > 0) {
        ctx.fillStyle = '#ffd954';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  root.AtalaiaRenderer = AtalaiaRenderer;
})(window);
