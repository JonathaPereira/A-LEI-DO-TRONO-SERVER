(function (root) {
  'use strict';

  const D = root.AtalaiaData;
  const WORLD_W = D.WORLD_W;
  const WORLD_H = D.WORLD_H;

  // All 8 HD Isometric Cutout Turret Sprites (384x384 RGBA WebP)
  const TURRET_SPRITES = {
    ballista: { src: './assets/hd/turret_ballista.webp', size: 88, anchorY: 0.77, muzzleY: -22 },
    mortar: { src: './assets/hd/turret_mortar.webp', size: 90, anchorY: 0.76, muzzleY: -26 },
    flame: { src: './assets/hd/turret_flame.webp', size: 88, anchorY: 0.78, muzzleY: -34 },
    tesla: { src: './assets/hd/turret_tesla.webp', size: 94, anchorY: 0.8, muzzleY: -54 },
    frost: { src: './assets/hd/turret_frost.webp', size: 94, anchorY: 0.82, muzzleY: -46 },
    alchemist: { src: './assets/hd/turret_alchemist.webp', size: 92, anchorY: 0.8, muzzleY: -34 },
    solar: { src: './assets/hd/turret_solar.webp', size: 94, anchorY: 0.81, muzzleY: -44 },
    sanctuary: { src: './assets/hd/turret_sanctuary.webp', size: 98, anchorY: 0.81, muzzleY: -48 },
  };

  // All 18 enemy/boss archetypes mapped to our 8 AAA Dark-Fantasy HD Cutout Sprites
  const MOB_SPRITES = {
    skeleton: { src: './assets/hd/mob_skeleton.webp', size: 58, anchorY: 0.88, bob: 3.4, speed: 9.2 },
    wolf: { src: './assets/hd/mob_wolf.webp', size: 62, anchorY: 0.86, bob: 4.5, speed: 12.5 },
    spider: { src: './assets/hd/mob_spider.webp', size: 60, anchorY: 0.84, bob: 2.6, speed: 11.0 },
    spiderling: { src: './assets/hd/mob_spider.webp', size: 42, anchorY: 0.84, bob: 2.8, speed: 14.0 },
    broodmother: { src: './assets/hd/mob_spider.webp', size: 78, anchorY: 0.84, bob: 2.4, speed: 7.8, aura: '#68ff5a' },
    golem: { src: './assets/hd/mob_golem.webp', size: 78, anchorY: 0.88, bob: 2.2, speed: 5.8 },
    mushroom: { src: './assets/hd/mob_golem.webp', size: 66, anchorY: 0.88, bob: 2.6, speed: 6.8, aura: '#ff7ec4' },
    dreadknight: { src: './assets/hd/mob_dreadknight.webp', size: 72, anchorY: 0.88, bob: 2.8, speed: 7.4 },
    sapper: { src: './assets/hd/mob_dreadknight.webp', size: 62, anchorY: 0.88, bob: 3.0, speed: 8.5, aura: '#c978ff' },
    herald: { src: './assets/hd/mob_dreadknight.webp', size: 68, anchorY: 0.88, bob: 2.9, speed: 7.6, aura: '#ffd45e' },
    volatile: { src: './assets/hd/mob_skeleton.webp', size: 62, anchorY: 0.88, bob: 3.6, speed: 10.2, aura: '#ff6c2e' },
    gargoyle: { src: './assets/hd/mob_gargoyle.webp', size: 70, anchorY: 0.72, bob: 7.5, speed: 7.5, flying: true },
    wraith: { src: './assets/hd/mob_wraith.webp', size: 68, anchorY: 0.82, bob: 5.5, speed: 4.5, ethereal: true },
    boss_roots: { src: './assets/hd/mob_boss_roots.webp', size: 112, anchorY: 0.88, bob: 2.6, speed: 5.2, aura: '#7cff66' },
    boss_swamp: { src: './assets/hd/mob_spider.webp', size: 108, anchorY: 0.85, bob: 2.6, speed: 5.4, aura: '#75ff80' },
    boss_forge: { src: './assets/hd/mob_golem.webp', size: 114, anchorY: 0.88, bob: 2.4, speed: 4.8, aura: '#ff7a33' },
    boss_frost: { src: './assets/hd/mob_wraith.webp', size: 110, anchorY: 0.84, bob: 5.0, speed: 4.6, aura: '#80eeff' },
    boss_eclipse: { src: './assets/hd/mob_dreadknight.webp', size: 118, anchorY: 0.88, bob: 2.8, speed: 5.0, aura: '#ffd863' },
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== '#') return `rgba(255,220,140,${alpha})`;
    const h = hex.length === 4 ? hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3] : hex.slice(1);
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  function findSynergyPair(elA, elB) {
    if (!elA || !elB || elA === elB) return null;
    for (const syn of Object.values(D.SYNERGIES)) {
      if (
        (syn.elements[0] === elA && syn.elements[1] === elB) ||
        (syn.elements[0] === elB && syn.elements[1] === elA)
      ) {
        return syn;
      }
    }
    return null;
  }

  class AtalaiaRenderer25D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = 1200;
      this.viewH = 720;

      // Smooth 2.5D zoom/pan camera
      this.zoom = 1.0;
      this.targetZoom = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.targetPanX = 0;
      this.targetPanY = 0;
      this.draggingPan = false;
      this.lastPtr = { x: 0, y: 0 };

      // Cached projection rect
      this.baseScale = 1;
      this.baseOffX = 0;
      this.baseOffY = 0;

      // Asset bank
      this.images = new Map();
      this.loadedCount = 0;
      this.totalAssets = 0;
      this.preloadAssets();

      // Atmospheric ambient motes
      this.motes = Array.from({ length: 42 }, (_, i) => ({
        x: ((i * 197.3) % WORLD_W),
        y: ((i * 131.7) % WORLD_H),
        vx: 5 + (i % 7) * 1.4,
        vy: -3 - (i % 5) * 0.9,
        r: 1.2 + (i % 4) * 0.65,
        phase: i * 1.37,
      }));

      // Active VFX pools
      this.particles = [];
      this.rings = [];
      this.cones = [];
      this.bolts = [];
      this.meteors = [];
      this.pillars = [];
      this.floatTexts = [];
      this.screenFlashes = [];
      this.shake = 0;
      this.time = 0;
      this.lastDt = 1 / 60;

      this.bindControls();
      this.resize();
      window.__atalaiaRenderer = this;
    }

    preloadAssets() {
      const urls = new Set();
      for (const m of D.MAPS) {
        if (m.hdMap) urls.add(m.hdMap);
      }
      for (const spec of Object.values(TURRET_SPRITES)) urls.add(spec.src);
      for (const spec of Object.values(MOB_SPRITES)) urls.add(spec.src);

      this.totalAssets = urls.size;
      for (const url of urls) {
        const img = new Image();
        img.decoding = 'async';
        let retried = false;
        img.onload = () => {
          this.loadedCount++;
        };
        img.onerror = () => {
          if (!retried) {
            retried = true;
            setTimeout(() => {
              img.src = `${url}?r=${Date.now()}`;
            }, 300);
          }
        };
        img.src = url;
        this.images.set(url, img);
      }
    }

    getImg(url) {
      if (!url) return null;
      const img = this.images.get(url);
      return img && img.complete && img.naturalWidth > 0 ? img : null;
    }

    isReady() {
      return this.loadedCount >= this.totalAssets && this.totalAssets > 0;
    }

    bindControls() {
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button === 2 || e.button === 1) {
          this.draggingPan = true;
          this.lastPtr.x = e.clientX;
          this.lastPtr.y = e.clientY;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {}
        }
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.draggingPan) return;
        const dx = e.clientX - this.lastPtr.x;
        const dy = e.clientY - this.lastPtr.y;
        this.lastPtr.x = e.clientX;
        this.lastPtr.y = e.clientY;
        this.targetPanX += dx;
        this.targetPanY += dy;
        this.clampPan();
      });
      window.addEventListener('pointerup', () => {
        this.draggingPan = false;
      });
      this.canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const prevZoom = this.targetZoom;
          const nextZoom = clamp(prevZoom * (e.deltaY > 0 ? 0.9 : 1.11), 1.0, 1.85);
          if (Math.abs(nextZoom - prevZoom) < 0.001) return;
          const rect = this.canvas.getBoundingClientRect();
          const mx = e.clientX - rect.left - rect.width / 2;
          const my = e.clientY - rect.top - rect.height / 2;
          const ratio = nextZoom / prevZoom;
          this.targetPanX = mx - (mx - this.targetPanX) * ratio;
          this.targetPanY = my - (my - this.targetPanY) * ratio;
          this.targetZoom = nextZoom;
          this.clampPan();
        },
        { passive: false },
      );

      const onResize = () => this.resize();
      window.addEventListener('resize', onResize);
      if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
        this.ro = new ResizeObserver(onResize);
        this.ro.observe(this.canvas.parentElement);
      }
    }

    clampPan() {
      const maxX = Math.max(0, (WORLD_W * this.baseScale * this.targetZoom - this.viewW) * 0.55);
      const maxY = Math.max(0, (WORLD_H * this.baseScale * this.targetZoom - this.viewH) * 0.55);
      this.targetPanX = clamp(this.targetPanX, -maxX, maxX);
      this.targetPanY = clamp(this.targetPanY, -maxY, maxY);
    }

    resetCamera() {
      this.targetZoom = 1.0;
      this.targetPanX = 0;
      this.targetPanY = 0;
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;
    }

    clearVfx() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.cones.length = 0;
      this.bolts.length = 0;
      this.meteors.length = 0;
      this.pillars.length = 0;
      this.floatTexts.length = 0;
      this.screenFlashes.length = 0;
      this.shake = 0;
    }

    resize() {
      const parent = this.canvas.parentElement;
      const w = Math.max(320, Math.round(parent ? parent.clientWidth : window.innerWidth));
      const h = Math.max(240, Math.round(parent ? parent.clientHeight : window.innerHeight));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = w;
      this.viewH = h;
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.baseScale = Math.min(w / WORLD_W, h / WORLD_H);
      this.baseOffX = (w - WORLD_W * this.baseScale) * 0.5;
      this.baseOffY = (h - WORLD_H * this.baseScale) * 0.5;
      this.clampPan();
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cx = this.viewW * 0.5;
      const cy = this.viewH * 0.5;
      const ux = (sx - cx - this.panX) / this.zoom + cx;
      const uy = (sy - cy - this.panY) / this.zoom + cy;
      return {
        x: (ux - this.baseOffX) / this.baseScale,
        y: (uy - this.baseOffY) / this.baseScale,
      };
    }

    worldToScreen(wx, wy) {
      const ux = this.baseOffX + wx * this.baseScale;
      const uy = this.baseOffY + wy * this.baseScale;
      const cx = this.viewW * 0.5;
      const cy = this.viewH * 0.5;
      return {
        x: (ux - cx) * this.zoom + cx + this.panX,
        y: (uy - cy) * this.zoom + cy + this.panY,
      };
    }

    // ---- VFX Spawners ----
    spawnParticles(x, y, color, count, speed = 110, life = 0.45, size = 3.2, glow = true) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.25 + Math.random() * 0.95);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 18,
          gravity: 110,
          color,
          size: size * (0.6 + Math.random() * 0.8),
          life,
          maxLife: life,
          glow,
        });
      }
      if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
    }

    spawnRing(x, y, radius, color, duration = 0.42, lineWidth = 4) {
      this.rings.push({ x, y, radius, color, t: 0, duration, lineWidth });
    }

    spawnFloat(x, y, text, color, big = false) {
      this.floatTexts.push({ x, y, text, color, big, t: 0, duration: big ? 1.35 : 0.88 });
    }

    spawnBolt(x1, y1, x2, y2, color = '#6de8ff', width = 3.2, ttl = 0.22) {
      // Pre-generate fractal midpoint jagged path + side fork!
      const pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const disp = Math.min(26, Math.max(8, dist * 0.14));
      for (let iter = 0; iter < 3; iter++) {
        const next = [];
        const scale = disp / Math.pow(1.75, iter);
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const nx = -(b.y - a.y);
          const ny = b.x - a.x;
          const nlen = Math.hypot(nx, ny) || 1;
          const off = (Math.random() - 0.5) * 2 * scale;
          next.push(a, { x: mx + (nx / nlen) * off, y: my + (ny / nlen) * off });
        }
        next.push(pts[pts.length - 1]);
        pts.length = 0;
        pts.push(...next);
      }
      // Side branch fork
      const forkIdx = Math.floor(pts.length * 0.45);
      const base = pts[forkIdx] || pts[0];
      const ang = Math.atan2(y2 - y1, x2 - x1) + (Math.random() < 0.5 ? 0.55 : -0.55);
      const flen = dist * 0.28;
      const fork = [
        base,
        {
          x: base.x + Math.cos(ang) * flen * 0.5 + (Math.random() - 0.5) * 10,
          y: base.y + Math.sin(ang) * flen * 0.5 + (Math.random() - 0.5) * 10,
        },
        { x: base.x + Math.cos(ang) * flen, y: base.y + Math.sin(ang) * flen },
      ];
      this.bolts.push({ pts, fork, color, width, t: 0, ttl });
    }

    ingestEvents(events, audio) {
      for (const ev of events) {
        if (ev.type === 'build') {
          audio?.build();
          this.spawnRing(ev.x, ev.y, 44, ev.color, 0.42, 3.5);
          this.spawnParticles(ev.x, ev.y - 14, ev.color, 18, 95, 0.55, 3.2);
        } else if (ev.type === 'upgrade') {
          audio?.upgrade();
          this.spawnRing(ev.x, ev.y, 52, '#ffe066', 0.46, 4);
          this.spawnParticles(ev.x, ev.y - 18, '#ffe066', 22, 110, 0.6, 3.6);
          this.spawnFloat(ev.x, ev.y - 44, `NV.${ev.level} ▲`, '#ffe578', true);
        } else if (ev.type === 'evolve') {
          audio?.evolve();
          this.shake = Math.max(this.shake, 5.5);
          this.spawnRing(ev.x, ev.y, 82, '#ffe875', 0.65, 5);
          this.spawnRing(ev.x, ev.y, 56, ev.color, 0.5, 3.5);
          this.spawnParticles(ev.x, ev.y - 24, '#ffe875', 34, 150, 0.78, 4.2);
          this.spawnFloat(ev.x, ev.y - 54, `★ ${ev.name}`, '#fff08a', true);
        } else if (ev.type === 'sell') {
          audio?.sell?.();
          this.spawnFloat(ev.x, ev.y - 26, `+${ev.refund}g`, '#ffd766', false);
          this.spawnParticles(ev.x, ev.y - 10, '#ffd766', 14, 80, 0.45, 2.8);
        } else if (ev.type === 'shoot') {
          audio?.shoot?.(ev.towerType);
        } else if (ev.type === 'flame_cone') {
          this.cones.push({
            x: ev.x,
            y: ev.y - 30,
            angle: ev.angle,
            range: ev.range,
            t: 0,
            duration: 0.26,
          });
          // Roaring fire sparks + rising charcoal smoke
          for (let i = 0; i < 6; i++) {
            const a = ev.angle + (Math.random() - 0.5) * 0.78;
            const d = 16 + Math.random() * ev.range * 0.7;
            this.particles.push({
              x: ev.x + Math.cos(a) * 14,
              y: ev.y - 28 + Math.sin(a) * 10,
              vx: Math.cos(a) * (150 + Math.random() * 110),
              vy: Math.sin(a) * (150 + Math.random() * 110) - 12,
              gravity: -35,
              color: Math.random() < 0.35 ? '#fff0a0' : '#ff6822',
              size: 3.5 + Math.random() * 4.2,
              life: 0.28 + Math.random() * 0.16,
              maxLife: 0.44,
              glow: true,
              d,
            });
          }
        } else if (ev.type === 'explosion') {
          audio?.explosion?.();
          this.shake = Math.max(this.shake, Math.min(7, ev.radius * 0.065));
          this.spawnRing(ev.x, ev.y, ev.radius, ev.color || '#ff7833', 0.42, 4.5);
          this.spawnParticles(ev.x, ev.y - 6, ev.color || '#ff8833', 24, 155, 0.55, 4.2);
          this.spawnParticles(ev.x, ev.y - 10, '#2a2422', 10, 70, 0.65, 6.2, false);
        } else if (ev.type === 'synergy') {
          audio?.synergy?.();
          this.shake = Math.max(this.shake, 6.5);
          this.spawnRing(ev.x, ev.y, ev.radius + 16, ev.color, 0.58, 5.5);
          this.spawnRing(ev.x, ev.y, ev.radius * 0.58, '#ffffff', 0.35, 3);
          this.spawnParticles(ev.x, ev.y - 12, ev.color, 30, 175, 0.62, 4.0);
          this.spawnFloat(ev.x, ev.y - 38, `✦ ${ev.name}!`, ev.color, true);
        } else if (ev.type === 'hit_text') {
          const label = ev.text || (ev.dmg ? `${ev.dmg}${ev.crit ? '!' : ''}` : '');
          if (label) {
            this.spawnFloat(ev.x, ev.y - 18, label, ev.color || '#fff27a', !!ev.big || !!ev.crit);
          }
        } else if (ev.type === 'boss_phase2') {
          audio?.bossHorn?.();
          this.shake = Math.max(this.shake, 8.5);
          this.spawnRing(ev.x, ev.y, 115, '#ff4a68', 0.72, 5.5);
          this.spawnParticles(ev.x, ev.y - 20, '#ff687d', 34, 165, 0.72, 4.4);
          this.spawnFloat(ev.x, ev.y - 54, '☠ FASE II!', '#ff7a8f', true);
        } else if (ev.type === 'kill') {
          this.spawnParticles(ev.x, ev.y - 14, ev.color || '#ffd966', ev.boss ? 46 : 12, ev.boss ? 190 : 90, ev.boss ? 0.9 : 0.42, ev.boss ? 4.8 : 2.8);
          audio?.kill?.(!!ev.boss);
          if (ev.boss) {
            audio?.explosion?.();
            this.shake = Math.max(this.shake, 10);
            this.spawnRing(ev.x, ev.y, 125, '#ffe878', 0.78, 6);
            this.spawnFloat(ev.x, ev.y - 54, `CHEFE ABATIDO +${ev.gold}g!`, '#ffe566', true);
          } else {
            this.spawnFloat(ev.x, ev.y - 22, `+${ev.gold}g`, '#ffd866', false);
          }
        } else if (ev.type === 'emp') {
          this.spawnBolt(ev.x1, ev.y1 - 14, ev.x2, ev.y2 - 22, '#d58cff', 3.4, 0.36);
          this.spawnRing(ev.x2, ev.y2, 40, '#c87cff', 0.4, 3);
        } else if (ev.type === 'spell') {
          audio?.spell?.(ev.spell);
          if (ev.spell === 'meteor_shower') {
            this.shake = Math.max(this.shake, 9);
            for (let i = 0; i < 4; i++) {
              this.meteors.push({
                tx: ev.x + (Math.random() - 0.5) * ev.radius * 1.15,
                ty: ev.y + (Math.random() - 0.5) * ev.radius * 0.85,
                t: -i * 0.08,
                duration: 0.34,
                hit: false,
              });
            }
            this.spawnRing(ev.x, ev.y, ev.radius, '#ff6833', 0.65, 5);
          } else if (ev.spell === 'orbital_beam') {
            this.shake = Math.max(this.shake, 9.5);
            this.pillars.push({ x: ev.x, y: ev.y, radius: ev.radius, color: '#ffe87a', t: 0, duration: 0.78 });
            this.spawnRing(ev.x, ev.y, ev.radius * 1.25, '#fff4ad', 0.65, 5.5);
            this.spawnParticles(ev.x, ev.y - 12, '#ffe87a', 36, 185, 0.72, 4.5);
          } else if (ev.spell === 'ice_prison') {
            this.spawnRing(ev.x, ev.y, ev.radius, '#88f0ff', 0.62, 4.5);
            this.spawnParticles(ev.x, ev.y - 10, '#a8f4ff', 30, 130, 0.65, 4.2);
          } else if (ev.spell === 'crystal_pulse') {
            this.shake = Math.max(this.shake, 6);
            this.spawnRing(ev.x, ev.y, ev.radius, '#6cc4ff', 0.68, 5.5);
            this.screenFlashes.push({ color: '#6cc4ff', t: 0, duration: 0.45, alpha: 0.22 });
          } else {
            this.screenFlashes.push({ color: ev.color || '#ffe27a', t: 0, duration: 0.45, alpha: 0.18 });
            this.spawnRing(ev.x, ev.y, ev.radius || 110, ev.color || '#ffe27a', 0.58, 4);
          }
        } else if (ev.type === 'wave_start') {
          audio?.wave?.(!!ev.isBoss);
        } else if (ev.type === 'wave_clear') {
          audio?.waveClear?.();
          this.spawnFloat(WORLD_W * 0.5, 92, `✦ Onda ${ev.wave} concluída! +${ev.bonus}g`, '#ffe878', true);
        } else if (ev.type === 'crystal_hit') {
          audio?.crystalHit?.();
          this.shake = Math.max(this.shake, 7.5);
          this.screenFlashes.push({ color: '#ff3648', t: 0, duration: 0.35, alpha: 0.28 });
        } else if (ev.type === 'victory') {
          audio?.victory?.();
        } else if (ev.type === 'defeat') {
          audio?.defeat?.();
        }
      }
    }

    updateVfx(dt) {
      this.lastDt = dt;
      this.time += dt;
      this.shake = Math.max(0, this.shake - dt * 22);

      // Smooth camera interpolation
      const k = 1 - Math.exp(-dt * 12);
      this.zoom += (this.targetZoom - this.zoom) * k;
      this.panX += (this.targetPanX - this.panX) * k;
      this.panY += (this.targetPanY - this.panY) * k;

      // Ambient floating golden motes
      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x > WORLD_W + 20) m.x = -20;
        if (m.y < -20) m.y = WORLD_H + 20;
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.vx *= 0.96;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        this.rings[i].t += dt;
        if (this.rings[i].t >= this.rings[i].duration) this.rings.splice(i, 1);
      }

      for (let i = this.cones.length - 1; i >= 0; i--) {
        this.cones[i].t += dt;
        if (this.cones[i].t >= this.cones[i].duration) this.cones.splice(i, 1);
      }

      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].t += dt;
        if (this.bolts[i].t >= this.bolts[i].ttl) this.bolts.splice(i, 1);
      }

      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.t += dt;
        if (m.t >= m.duration && !m.hit) {
          m.hit = true;
          this.spawnRing(m.tx, m.ty, 74, '#ff6e30', 0.45, 4.5);
          this.spawnParticles(m.tx, m.ty - 6, '#ff8533', 22, 160, 0.52, 4.2);
        }
        if (m.t >= m.duration + 0.14) this.meteors.splice(i, 1);
      }

      for (let i = this.pillars.length - 1; i >= 0; i--) {
        this.pillars[i].t += dt;
        if (this.pillars[i].t >= this.pillars[i].duration) this.pillars.splice(i, 1);
      }

      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        this.floatTexts[i].t += dt;
        if (this.floatTexts[i].t >= this.floatTexts[i].duration) this.floatTexts.splice(i, 1);
      }

      for (let i = this.screenFlashes.length - 1; i >= 0; i--) {
        this.screenFlashes[i].t += dt;
        if (this.screenFlashes[i].t >= this.screenFlashes[i].duration) this.screenFlashes.splice(i, 1);
      }
    }

    // ---- Main Frame Render ----
    render(engine, uiState) {
      const ctx = this.ctx;
      const s = engine.state;
      const map = s.map;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Deep cinematic vignette backdrop outside letterbox
      ctx.fillStyle = '#090d11';
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Camera transform (center zoom + pan + micro shake)
      const cx = this.viewW * 0.5;
      const cy = this.viewH * 0.5;
      const shx = this.shake > 0.1 ? (Math.random() - 0.5) * this.shake * 2 : 0;
      const shy = this.shake > 0.1 ? (Math.random() - 0.5) * this.shake * 2 : 0;

      ctx.translate(cx + this.panX + shx, cy + this.panY + shy);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-cx + this.baseOffX, -cy + this.baseOffY);
      ctx.scale(this.baseScale, this.baseScale);

      // Clip cleanly to 1200x720 world bounds
      ctx.beginPath();
      ctx.rect(0, 0, WORLD_W, WORLD_H);
      ctx.clip();

      // 1. 2K Painted Terraced Citadel Backdrop (or stylized fallback for acts pending HD maps)
      this.drawBackdrop(ctx, map);

      // 2. Animated Waterfalls & Living River Shimmer
      this.drawWaterfalls(ctx, map);

      // 3. Subtle Road Direction Chevrons (only before wave 1 starts so player reads dual routes!)
      if (!s.waveActive && s.wave === 0) {
        this.drawRouteHints(ctx, map);
      }

      // 4. Ground Pools (Napalm / Acid / Meteor Craters)
      this.drawPools(ctx, s.pools);

      // 5. Empty Carved Stone Pedestal Runes (subtle so stonework shines through)
      this.drawEmptyPads(ctx, s, uiState);

      // 6. Selected Tower / Hover Pad Tactical Range & Synergy Links
      this.drawTacticalOverlays(ctx, engine, uiState);

      // 7. Sanctuary Buff Links & Active Synergy Auras on ground
      this.drawSanctuaryLinks(ctx, s);

      // 8. Y-Sorted 2.5D Depth Layer: Towers, Monsters, Barricades, Guardian Crystal
      this.drawSortedEntities(ctx, engine, uiState);

      // 9. Projectiles, Beams, Fractal Lightning, Dragon Flame Cones & Spells (Additive Glow)
      this.drawCombatVfx(ctx, s);

      // 10. Particles, Shockwave Rings & Floating Callouts
      this.drawParticlesAndRings(ctx);

      // 11. Subtle Warm Sunlight Shafts, Golden Motes & Atmospheric Rim Vignette
      this.drawAtmosphere(ctx, s);

      // 12. Floating Combat Callouts & Crystal HUD Badge
      this.drawFloatTexts(ctx);

      ctx.restore();
    }

    drawBackdrop(ctx, map) {
      const hdImg = this.getImg(map.hdMap);
      if (hdImg) {
        ctx.drawImage(hdImg, 0, 0, WORLD_W, WORLD_H);
        return;
      }
      // Graceful atmospheric fallback for Acts II-V before their 2K maps are added
      const pal = map.palette;
      const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      g.addColorStop(0, pal.bgTop);
      g.addColorStop(1, pal.bgBot);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Smooth cobblestone roads for fallback biomes
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const pts of map.paths) {
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = pal.roadOuter;
        ctx.lineWidth = 48;
        ctx.stroke();
        ctx.strokeStyle = pal.roadInner;
        ctx.lineWidth = 36;
        ctx.stroke();
      }
      for (const pad of map.pads) {
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y, 28, 20, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#3c4048';
        ctx.fill();
        ctx.strokeStyle = '#79818f';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    drawWaterfalls(ctx, map) {
      if (!map.waterfalls || !map.waterfalls.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const wf of map.waterfalls) {
        const kind = wf.kind || 'water';
        const ribbonColor =
          kind === 'lava'
            ? [255, 200, 95]
            : kind === 'astral'
              ? [226, 155, 255]
              : kind === 'ice'
                ? [220, 248, 255]
                : [210, 248, 255];
        const mistColor =
          kind === 'lava'
            ? [255, 115, 38]
            : kind === 'astral'
              ? [180, 95, 255]
              : kind === 'ice'
                ? [185, 238, 255]
                : [215, 250, 255];
        const speed = kind === 'lava' ? 0.55 : kind === 'ice' ? 0.42 : 0.95;

        for (let i = 0; i < 6; i++) {
          const phase = (this.time * speed + i * 0.18) % 1;
          const sx = wf.x - wf.w * 0.36 + (i / 5) * wf.w * 0.72;
          const sy = wf.y - wf.h * 0.44 + phase * wf.h * 0.88;
          const alpha = Math.sin(phase * Math.PI) * (kind === 'lava' || kind === 'astral' ? 0.42 : 0.28);
          ctx.strokeStyle = `rgba(${ribbonColor[0]}, ${ribbonColor[1]}, ${ribbonColor[2]}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 2.6 + (i % 2) * 1.2;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 12);
          ctx.lineTo(sx - 2, sy + 16);
          ctx.stroke();
        }
        const mistPulse =
          (kind === 'lava' || kind === 'astral' ? 0.28 : 0.16) +
          Math.sin(this.time * 2.4 + wf.x) * 0.06;
        const mg = ctx.createRadialGradient(
          wf.x,
          wf.y + wf.h * 0.44,
          4,
          wf.x,
          wf.y + wf.h * 0.44,
          wf.w * 0.95,
        );
        mg.addColorStop(0, `rgba(${mistColor[0]}, ${mistColor[1]}, ${mistColor[2]}, ${mistPulse})`);
        mg.addColorStop(1, `rgba(${mistColor[0]}, ${mistColor[1]}, ${mistColor[2]}, 0)`);
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(wf.x, wf.y + wf.h * 0.44, wf.w * 0.95, wf.w * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawRouteHints(ctx, map) {
      ctx.save();
      for (let pi = 0; pi < map.paths.length; pi++) {
        const pts = map.paths[pi];
        const col = pi === 0 ? 'rgba(255, 224, 130, 0.48)' : 'rgba(130, 235, 255, 0.44)';
        for (let i = 1; i < pts.length - 1; i += 2) {
          const a = pts[i], b = pts[i + 1];
          const t = (this.time * 0.75 + i * 0.19) % 1;
          const x = a.x + (b.x - a.x) * t;
          const y = a.y + (b.y - a.y) * t;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const fade = Math.sin(t * Math.PI);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.globalAlpha = fade * 0.85;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-6, -6);
          ctx.lineTo(3, 0);
          ctx.lineTo(-6, 6);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawPools(ctx, pools) {
      if (!pools.length) return;
      ctx.save();
      for (const p of pools) {
        const fade = clamp(p.ttl / Math.min(1, p.maxTtl || 1), 0.15, 1);
        const isFire = p.element === 'fire';
        const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.radius);
        if (isFire) {
          g.addColorStop(0, `rgba(255, 195, 70, ${0.52 * fade})`);
          g.addColorStop(0.55, `rgba(255, 84, 24, ${0.38 * fade})`);
          g.addColorStop(1, 'rgba(255, 50, 10, 0)');
        } else {
          g.addColorStop(0, `rgba(140, 255, 105, ${0.5 * fade})`);
          g.addColorStop(0.58, `rgba(65, 210, 80, ${0.34 * fade})`);
          g.addColorStop(1, 'rgba(30, 140, 40, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.radius, p.radius * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawEmptyPads(ctx, state, uiState) {
      const pulse = 0.55 + Math.sin(this.time * 3.1) * 0.25;
      for (const pad of state.pads) {
        if (pad.towerId !== null) continue;
        const hovered = uiState.hoverPadIndex === pad.index;
        const color =
          pad.bonus === 'high' ? '#6be4ff' : pad.bonus === 'rune' ? '#d48cff' : '#ffd875';

        ctx.save();
        // Subtle etched isometric rune ring that blends naturally into the painted stone circle
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y + 1, hovered ? 26 : 21, hovered ? 18 : 14.5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(color, hovered ? 0.95 : 0.32 + pulse * 0.2);
        ctx.lineWidth = hovered ? 2.6 : 1.5;
        ctx.stroke();

        if (hovered) {
          const g = ctx.createRadialGradient(pad.x, pad.y, 2, pad.x, pad.y, 32);
          g.addColorStop(0, hexToRgba(color, 0.34));
          g.addColorStop(1, hexToRgba(color, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(pad.x, pad.y, 32, 22, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tiny crisp tactical bonus badge on High/Rune pedestals
        if (pad.bonus === 'high' || pad.bonus === 'rune') {
          const label = pad.bonus === 'high' ? '▲ +ALC' : '✦ +DANO';
          ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tw = ctx.measureText(label).width + 10;
          const bx = pad.x;
          const by = pad.y + 22;
          ctx.fillStyle = 'rgba(11, 15, 22, 0.78)';
          ctx.beginPath();
          ctx.roundRect(bx - tw / 2, by - 7.5, tw, 15, 7);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(color, 0.65);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.fillText(label, bx, by + 0.5);
        }
        ctx.restore();
      }
    }

    drawTacticalOverlays(ctx, engine, uiState) {
      const s = engine.state;

      // 1. Selected existing tower range circle
      if (uiState.selectedTowerId) {
        const tower = s.towers.find((t) => t.id === uiState.selectedTowerId);
        if (tower) {
          const st = engine.computeTowerStats(tower);
          const base = D.TOWER_BY_ID[tower.typeId];
          this.drawRangeCircle(ctx, tower.x, tower.y, st.range, base.color, true);
        }
      }

      // 2. Hovered empty pad: range circle + live synergy preview arcs!
      if (uiState.hoverPadIndex !== null && uiState.selectedBuildType) {
        const pad = s.pads[uiState.hoverPadIndex];
        const base = D.TOWER_BY_ID[uiState.selectedBuildType];
        if (pad && pad.towerId === null && base) {
          const range =
            base.range * (1 + s.relicMods.rangeBonus + (pad.bonus === 'high' ? 0.18 : 0));
          this.drawRangeCircle(ctx, pad.x, pad.y, range, base.color, false);

          // Preview elemental synergy & Sanctuary aura arcs to nearby towers!
          for (const other of s.towers) {
            const oBase = D.TOWER_BY_ID[other.typeId];
            const dist = Math.hypot(other.x - pad.x, other.y - pad.y);
            const syn = findSynergyPair(base.element, oBase.element);
            if (syn && dist <= range + oBase.range * 0.65) {
              this.drawEnergyArc(ctx, pad.x, pad.y - 24, other.x, other.y - 26, syn.color, `✦ ${syn.name}`);
            } else if ((base.isSupport && dist <= range) || (oBase.isSupport && dist <= oBase.range * 1.2)) {
              this.drawEnergyArc(ctx, pad.x, pad.y - 26, other.x, other.y - 26, '#c98cff', '✦ Aura +22%');
            }
          }
        }
      }

      // 3. Targeted spell card reticle
      if (uiState.activeSpellIndex !== null && uiState.mouse) {
        const card = s.hand[uiState.activeSpellIndex];
        if (card && card.def.target !== 'global') {
          const r = card.def.radius || 96;
          this.drawRangeCircle(ctx, uiState.mouse.x, uiState.mouse.y, r, card.def.color, true);
        }
      }
    }

    drawRangeCircle(ctx, x, y, radius, color, solid) {
      ctx.save();
      const g = ctx.createRadialGradient(x, y, radius * 0.1, x, y, radius);
      g.addColorStop(0, hexToRgba(color, 0.04));
      g.addColorStop(0.82, hexToRgba(color, 0.12));
      g.addColorStop(1, hexToRgba(color, 0.24));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = hexToRgba(color, solid ? 0.88 : 0.78);
      ctx.lineWidth = 2;
      ctx.setLineDash(solid ? [10, 6] : [7, 6]);
      ctx.lineDashOffset = -this.time * 24;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawEnergyArc(ctx, x1, y1, x2, y2, color, label) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - 28;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      // Wide outer glow
      ctx.strokeStyle = hexToRgba(color, 0.32);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // Core arc
      ctx.strokeStyle = hexToRgba(color, 0.92);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // Traveling energy orb along curve
      const t = (this.time * 0.85) % 1;
      const inv = 1 - t;
      const ox = inv * inv * x1 + 2 * inv * t * mx + t * t * x2;
      const oy = inv * inv * y1 + 2 * inv * t * my + t * t * y2;
      const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, 10);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.45, color);
      og.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (label) {
        ctx.save();
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width + 12;
        const lx = mx;
        const ly = my + 4;
        ctx.fillStyle = 'rgba(10, 12, 20, 0.86)';
        ctx.beginPath();
        ctx.roundRect(lx - tw / 2, ly - 9, tw, 18, 9);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(color, 0.85);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(label, lx, ly + 0.5);
        ctx.restore();
      }
    }

    drawSanctuaryLinks(ctx, state) {
      for (const sanc of state.towers) {
        const sBase = D.TOWER_BY_ID[sanc.typeId];
        if (!sBase.isSupport || sanc.empTimer > 0) continue;
        const sRange = sBase.range * (1 + (sanc.level - 1) * 0.1) + (sanc.evolution ? 35 : 0);
        // Subtle pulsing sanctuary aura ring
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createRadialGradient(sanc.x, sanc.y, 12, sanc.x, sanc.y, sRange);
        g.addColorStop(0, 'rgba(196, 130, 255, 0.14)');
        g.addColorStop(0.85, 'rgba(196, 130, 255, 0.04)');
        g.addColorStop(1, 'rgba(196, 130, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sanc.x, sanc.y, sRange, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        for (const other of state.towers) {
          if (other.id === sanc.id || D.TOWER_BY_ID[other.typeId].isSupport) continue;
          if (Math.hypot(other.x - sanc.x, other.y - sanc.y) <= sRange) {
            this.drawEnergyArc(ctx, sanc.x, sanc.y - 44, other.x, other.y - 34, '#d39bff', null);
          }
        }
      }
    }

    drawSortedEntities(ctx, engine, uiState) {
      const s = engine.state;
      const items = [];

      // Towers
      for (const t of s.towers) {
        items.push({ kind: 'tower', y: t.y, obj: t });
      }
      // Holographic build preview ghost
      if (uiState.hoverPadIndex !== null && uiState.selectedBuildType) {
        const pad = s.pads[uiState.hoverPadIndex];
        if (pad && pad.towerId === null) {
          items.push({ kind: 'ghost', y: pad.y, obj: pad, typeId: uiState.selectedBuildType });
        }
      }
      // Thorn barricades
      for (const b of s.barricades) {
        items.push({ kind: 'barricade', y: b.y, obj: b });
      }
      // Enemies
      for (const e of s.enemies) {
        if (!e.dead) items.push({ kind: 'enemy', y: e.y + (e.def.flying ? 18 : 0), obj: e });
      }
      // Guardian Crystal
      items.push({ kind: 'crystal', y: s.map.crystal.y, obj: s.map.crystal });

      items.sort((a, b) => a.y - b.y);

      for (const it of items) {
        if (it.kind === 'tower') this.drawTower(ctx, engine, it.obj, uiState.selectedTowerId === it.obj.id);
        else if (it.kind === 'ghost') this.drawTowerGhost(ctx, it.obj, it.typeId);
        else if (it.kind === 'barricade') this.drawBarricade(ctx, it.obj);
        else if (it.kind === 'enemy') this.drawEnemy(ctx, it.obj);
        else if (it.kind === 'crystal') this.drawCrystal(ctx, s);
      }
    }

    drawTower(ctx, engine, tower, selected) {
      const spec = TURRET_SPRITES[tower.typeId] || TURRET_SPRITES.ballista;
      const base = D.TOWER_BY_ID[tower.typeId];
      const img = this.getImg(spec.src);
      const scaleLvl = 1 + (tower.level - 1) * 0.055;
      const sz = spec.size * scaleLvl;
      const recoilY = tower.recoil * 3.2;
      const recoilScale = 1 + tower.recoil * 0.045;

      ctx.save();
      // Ground contact shadow anchored onto carved stone circle
      ctx.fillStyle = 'rgba(7, 10, 14, 0.56)';
      ctx.beginPath();
      ctx.ellipse(tower.x, tower.y + 4, sz * 0.34, sz * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();

      // Selection / Tier runic base ring
      if (selected || tower.level >= 2 || engine.state.buffs.overcharge > 0) {
        const ringColor = selected
          ? '#fff08a'
          : tower.level === 4
            ? '#ffd95e'
            : engine.state.buffs.overcharge > 0
              ? '#c98cff'
              : base.color;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = hexToRgba(ringColor, selected ? 0.95 : tower.level === 4 ? 0.8 : 0.48);
        ctx.lineWidth = selected ? 2.8 : tower.level === 4 ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.ellipse(tower.x, tower.y + 2, sz * 0.34, sz * 0.19, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (tower.level === 4) {
          const g = ctx.createRadialGradient(tower.x, tower.y, 4, tower.x, tower.y, sz * 0.46);
          g.addColorStop(0, hexToRgba(base.color, 0.32));
          g.addColorStop(1, hexToRgba(base.color, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(tower.x, tower.y + 2, sz * 0.46, sz * 0.25, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw crisp HD turret sprite (flip horizontally smoothly when aiming left)
      const faceLeft = Math.cos(tower.angle) < -0.25 && tower.typeId !== 'tesla' && tower.typeId !== 'sanctuary';
      ctx.save();
      ctx.translate(tower.x, tower.y + 4 - recoilY);
      ctx.scale(faceLeft ? -recoilScale : recoilScale, 1 / recoilScale);
      if (img) {
        ctx.drawImage(img, -sz * 0.5, -sz * spec.anchorY, sz, sz);
      } else {
        ctx.fillStyle = base.color;
        ctx.beginPath();
        ctx.arc(0, -18, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Subtle live elemental ambient glow on magical towers (Tesla orb, Flame mouth, Frost core, Solar core, Sanctuary orb)
      if (['tesla', 'flame', 'frost', 'solar', 'sanctuary', 'alchemist'].includes(tower.typeId) && tower.empTimer <= 0) {
        const pulse = 0.2 + Math.sin(this.time * 4.5 + tower.id) * 0.08;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const gy = tower.y + spec.muzzleY * scaleLvl;
        const g = ctx.createRadialGradient(tower.x, gy, 2, tower.x, gy, 24 * scaleLvl);
        g.addColorStop(0, hexToRgba(base.color, pulse * 1.4));
        g.addColorStop(1, hexToRgba(base.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tower.x, gy, 24 * scaleLvl, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // EMP Disabled crackle
      if (tower.empTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#d48cff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(tower.x, tower.y - 24, 24, 16, this.time * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#eec2ff';
        ctx.fillText('⚡ EMP', tower.x, tower.y - sz * 0.72);
        ctx.restore();
      }

      // Crisp Level / Evolution Star Pips beneath front rim of pedestal
      if (tower.level >= 2) {
        const stars = tower.level === 4 ? '★ IV' : '★'.repeat(tower.level);
        ctx.font = '800 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(stars).width + 10;
        const by = tower.y + 18;
        ctx.fillStyle = 'rgba(12, 14, 20, 0.82)';
        ctx.beginPath();
        ctx.roundRect(tower.x - tw / 2, by - 7.5, tw, 15, 7);
        ctx.fill();
        ctx.strokeStyle = tower.level === 4 ? '#ffe066' : hexToRgba(base.color, 0.8);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = tower.level === 4 ? '#ffe878' : '#f5e2a6';
        ctx.fillText(stars, tower.x, by + 0.5);
      }

      ctx.restore();
    }

    drawTowerGhost(ctx, pad, typeId) {
      const spec = TURRET_SPRITES[typeId] || TURRET_SPRITES.ballista;
      const img = this.getImg(spec.src);
      if (!img) return;
      ctx.save();
      ctx.globalAlpha = 0.68 + Math.sin(this.time * 6) * 0.1;
      ctx.drawImage(img, pad.x - spec.size * 0.5, pad.y + 4 - spec.size * spec.anchorY, spec.size, spec.size);
      ctx.restore();
    }

    drawBarricade(ctx, b) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 10, 0.5)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 5, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Entangled glowing emerald bramble roots
      for (let i = -3; i <= 3; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#3a7a3e' : '#65e870';
        ctx.lineWidth = i % 2 === 0 ? 4.5 : 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x + i * 6, b.y + 6);
        ctx.quadraticCurveTo(b.x + i * 8, b.y - 12, b.x + i * 4, b.y - 22 - Math.abs(i) * 2);
        ctx.stroke();
      }
      // Mini HP bar
      const ratio = clamp(b.hp / b.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(b.x - 18, b.y - 32, 36, 5);
      ctx.fillStyle = '#68ef74';
      ctx.fillRect(b.x - 17, b.y - 31, 34 * ratio, 3);
      ctx.restore();
    }

    drawEnemy(ctx, e) {
      const spec = MOB_SPRITES[e.typeId] || MOB_SPRITES.skeleton;
      const img = this.getImg(spec.src);
      const phase = this.time * spec.speed + e.id * 1.9;
      const bob = spec.flying
        ? 20 + Math.sin(phase * 0.85) * spec.bob
        : Math.abs(Math.sin(phase)) * spec.bob;
      const tilt = spec.flying ? Math.sin(phase * 0.6) * 0.04 : Math.sin(phase) * 0.055;
      const squash = spec.flying ? 1 : 1 + Math.sin(phase * 2) * 0.025;
      const sz = spec.size;
      const faceLeft = Math.cos(e.angle) < -0.15;

      ctx.save();
      // Ground contact shadow (smaller and softer for flying gargoyles)
      ctx.fillStyle = spec.flying ? 'rgba(6, 10, 14, 0.34)' : 'rgba(6, 10, 14, 0.52)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 4, sz * (spec.flying ? 0.24 : 0.3), sz * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Boss / Elite ground aura
      if (e.def.boss || spec.aura || e.phase2Triggered) {
        const auraCol = e.phase2Triggered ? '#ff4a4a' : spec.aura || e.def.accent;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createRadialGradient(e.x, e.y + 2, 4, e.x, e.y + 2, sz * 0.45);
        g.addColorStop(0, hexToRgba(auraCol, e.def.boss ? 0.42 : 0.28));
        g.addColorStop(1, hexToRgba(auraCol, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 2, sz * 0.45, sz * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stealth transparency for unrevealed wraith
      if (e.def.stealth && e.revealedTimer <= 0) {
        ctx.globalAlpha = 0.42;
      }

      // Crisp HD Mob Sprite with walk bob + squash/stretch + directional facing
      ctx.save();
      ctx.translate(e.x, e.y + 4 - bob);
      ctx.rotate(tilt);
      ctx.scale(faceLeft ? -squash : squash, 1 / squash);
      if (img) {
        ctx.drawImage(img, -sz * 0.5, -sz * spec.anchorY, sz, sz);
      } else {
        ctx.fillStyle = e.def.color;
        ctx.beginPath();
        ctx.arc(0, -14, e.def.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // Active Elemental Status Effects on Monster
      const cy = e.y - bob - sz * 0.4;
      if (e.shield > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = 'rgba(115, 215, 255, 0.82)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.x, cy, sz * 0.36, sz * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (e.burnTimer > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const f = 0.55 + Math.sin(this.time * 18 + e.id) * 0.2;
        const fg = ctx.createRadialGradient(e.x, cy, 2, e.x, cy - 6, sz * 0.34);
        fg.addColorStop(0, `rgba(255, 230, 120, ${f})`);
        fg.addColorStop(0.55, `rgba(255, 95, 25, ${f * 0.85})`);
        fg.addColorStop(1, 'rgba(255, 40, 0, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(e.x, cy - 4, sz * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (e.slowTimer > 0 || e.rootTimer > 0) {
        ctx.save();
        ctx.strokeStyle = e.rootTimer > 0 ? '#a8f8ff' : 'rgba(128, 232, 255, 0.85)';
        ctx.lineWidth = e.rootTimer > 0 ? 2.5 : 1.6;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 3, sz * 0.32, sz * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (e.poisonTimer > 0) {
        ctx.save();
        const bx = e.x + Math.sin(this.time * 6 + e.id) * 10;
        const by = cy - 6 - ((this.time * 18 + e.id * 7) % 14);
        ctx.fillStyle = 'rgba(115, 255, 100, 0.85)';
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Crisp HP & Shield bar above monster
      const showBar = e.hp < e.maxHp || e.shield > 0 || e.def.boss || e.def.heavy;
      if (showBar) {
        const bw = e.def.boss ? 62 : Math.max(30, sz * 0.56);
        const bh = e.def.boss ? 6 : 4.5;
        const bx = e.x - bw * 0.5;
        const by = e.y - bob - sz * spec.anchorY - 9;

        ctx.fillStyle = 'rgba(8, 10, 14, 0.82)';
        ctx.beginPath();
        ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 3);
        ctx.fill();

        const hpRatio = clamp(e.hp / e.maxHp, 0, 1);
        ctx.fillStyle = e.def.boss
          ? '#ff4d6d'
          : hpRatio > 0.55
            ? '#52e37a'
            : hpRatio > 0.25
              ? '#ffc94d'
              : '#ff524d';
        ctx.fillRect(bx, by, bw * hpRatio, bh);

        if (e.shield > 0 && e.shieldMax > 0) {
          ctx.fillStyle = '#6ed8ff';
          ctx.fillRect(bx, by - 3.5, bw * clamp(e.shield / e.shieldMax, 0, 1), 2.5);
        }
      }

      ctx.restore();
    }

    drawCrystal(ctx, state) {
      const c = state.map.crystal;
      const ratio = clamp(state.crystalHp / state.crystalMax, 0, 1);
      const low = ratio < 0.35;
      const coreCol = low ? '#ff4a68' : '#4ce0ff';
      const innerCol = low ? '#ffd0d8' : '#e0ffff';
      const bob = Math.sin(this.time * 2.4) * 5.5;
      const cy = c.y - 26 + bob;

      ctx.save();
      // Pulsing sapphire/crimson light pool cast onto the fortress dais
      ctx.globalCompositeOperation = 'screen';
      const glowR = 64 + Math.sin(this.time * 3.5) * 6;
      const g = ctx.createRadialGradient(c.x, c.y - 12, 4, c.x, c.y - 12, glowR);
      g.addColorStop(0, hexToRgba(coreCol, 0.62));
      g.addColorStop(0.5, hexToRgba(coreCol, 0.22));
      g.addColorStop(1, hexToRgba(coreCol, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y - 12, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Counter-rotating golden arcane rings orbiting the crystal
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(c.x, cy + 4, 28, 10, Math.sin(this.time * 1.4) * 0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = hexToRgba(coreCol, 0.68);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(c.x, cy + 4, 22, 8, -Math.sin(this.time * 1.9) * 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = 'source-over';
      // Multi-faceted floating sapphire Guardian Crystal
      ctx.beginPath();
      ctx.moveTo(c.x, cy - 30);
      ctx.lineTo(c.x + 15, cy - 4);
      ctx.lineTo(c.x, cy + 20);
      ctx.lineTo(c.x - 15, cy - 4);
      ctx.closePath();
      const cg = ctx.createLinearGradient(c.x - 15, cy - 30, c.x + 15, cy + 20);
      cg.addColorStop(0, innerCol);
      cg.addColorStop(0.45, coreCol);
      cg.addColorStop(1, low ? '#9e1938' : '#1462b8');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner crystal facet highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.moveTo(c.x, cy - 28);
      ctx.lineTo(c.x - 9, cy - 4);
      ctx.lineTo(c.x, cy + 4);
      ctx.closePath();
      ctx.fill();

      // Orbiting mini shards
      for (let i = 0; i < 3; i++) {
        const a = this.time * 2.1 + (i * Math.PI * 2) / 3;
        const sx = c.x + Math.cos(a) * 26;
        const sy = cy + 2 + Math.sin(a) * 9;
        ctx.fillStyle = innerCol;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp Crystal Integrity pill above dais
      const label = `💎 ${state.crystalHp}/${state.crystalMax}`;
      ctx.font = '800 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 14;
      const by = cy - 44;
      ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
      ctx.beginPath();
      ctx.roundRect(c.x - tw / 2, by - 9.5, tw, 19, 9.5);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(coreCol, 0.85);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = low ? '#ff9ea8' : '#c6f6ff';
      ctx.fillText(label, c.x, by + 0.5);
      ctx.restore();
    }

    drawCombatVfx(ctx, state) {
      // 1. Volumetric Dragon Flame Cones
      for (const cone of this.cones) {
        const p = cone.t / cone.duration;
        const alpha = (1 - p) * 0.88;
        ctx.save();
        ctx.translate(cone.x, cone.y);
        ctx.rotate(cone.angle);
        ctx.globalCompositeOperation = 'screen';

        // Outer roaring amber-orange flame fan
        const g = ctx.createRadialGradient(8, 0, 4, cone.range * 0.45, 0, cone.range);
        g.addColorStop(0, `rgba(255, 248, 190, ${alpha})`);
        g.addColorStop(0.32, `rgba(255, 138, 36, ${alpha * 0.92})`);
        g.addColorStop(0.75, `rgba(235, 58, 16, ${alpha * 0.55})`);
        g.addColorStop(1, 'rgba(180, 20, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.arc(4, 0, cone.range * (0.72 + p * 0.35), -0.46, 0.46);
        ctx.closePath();
        ctx.fill();

        // Inner incandescent flame tongues
        for (let k = -2; k <= 2; k++) {
          const ang = k * 0.16 + Math.sin(this.time * 32 + k * 2) * 0.05;
          const len = cone.range * (0.52 + (2 - Math.abs(k)) * 0.16);
          ctx.strokeStyle = `rgba(255, 224, 128, ${alpha * 0.82})`;
          ctx.lineWidth = 6 - Math.abs(k);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.quadraticCurveTo(
            len * 0.55,
            Math.sin(ang) * len * 0.4 + Math.sin(this.time * 40 + k) * 6,
            Math.cos(ang) * len,
            Math.sin(ang) * len,
          );
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Engine Continuous Solar Beams & Instant Tesla Chain Lightning
      for (const b of state.beams) {
        if (b.lightning) {
          // Persist forked lightning visually for 200ms so Tesla arcs flash dramatically!
          this.spawnBolt(b.x1, b.y1 - 24, b.x2, b.y2 - 14, '#5ce6ff', b.width || 3.2, 0.2);
          this.spawnParticles(b.x2, b.y2 - 14, '#9ef4ff', 5, 95, 0.24, 2.5);
        } else {
          // Blazing Golden Solar Laser Beam
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const sx = b.x1, sy = b.y1 - 28;
          const tx = b.x2, ty = b.y2 - 14;
          const w = b.width || 4;
          // Wide golden corona
          ctx.strokeStyle = 'rgba(255, 198, 56, 0.36)';
          ctx.lineWidth = w * 3.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          // Mid solar beam
          ctx.strokeStyle = 'rgba(255, 226, 110, 0.9)';
          ctx.lineWidth = w * 1.65;
          ctx.stroke();
          // Incandescent white core
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.8, w * 0.65);
          ctx.stroke();
          // Impact flare
          const fg = ctx.createRadialGradient(tx, ty, 2, tx, ty, 26);
          fg.addColorStop(0, '#ffffff');
          fg.addColorStop(0.4, 'rgba(255, 218, 86, 0.85)');
          fg.addColorStop(1, 'rgba(255, 150, 20, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(tx, ty, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 3. Persistent Forked Fractal Lightning Bolts (3-pass neon glow!)
      for (const bolt of this.bolts) {
        const a = 1 - bolt.t / bolt.ttl;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const strokePath = (pts) => {
          ctx.beginPath();
          pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.stroke();
        };

        // Pass 1: Wide electric blue aura
        ctx.strokeStyle = hexToRgba(bolt.color, 0.36 * a);
        ctx.lineWidth = bolt.width * 4.2;
        strokePath(bolt.pts);
        // Pass 2: Bright cyan discharge
        ctx.strokeStyle = hexToRgba(bolt.color, 0.92 * a);
        ctx.lineWidth = bolt.width * 1.6;
        strokePath(bolt.pts);
        ctx.lineWidth = bolt.width * 1.0;
        strokePath(bolt.fork);
        // Pass 3: White-hot core
        ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
        ctx.lineWidth = Math.max(1.4, bolt.width * 0.55);
        strokePath(bolt.pts);
        ctx.restore();
      }

      // 4. Projectiles (Ballista bolts, Parabolic Mortar shells, Frost crystals, Alchemist flasks)
      for (const p of state.projectiles) {
        const arcLift = p.arc ? Math.sin(clamp(p.progress, 0, 1) * Math.PI) * 58 : 0;
        const px = p.x;
        const py = p.y - arcLift;
        const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);

        ctx.save();
        if (p.arc) {
          // Ground shadow under arcing shell
          ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + 4, 6, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (p.typeId === 'ballista') {
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.strokeStyle = 'rgba(255, 224, 130, 0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-18, 0);
          ctx.lineTo(4, 0);
          ctx.stroke();
          ctx.strokeStyle = '#fff3c4';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.lineTo(7, 0);
          ctx.stroke();
        } else if (p.typeId === 'mortar') {
          const mg = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, 9);
          mg.addColorStop(0, '#ffcb66');
          mg.addColorStop(0.5, '#ff6822');
          mg.addColorStop(1, '#2b2528');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(px, py, 6.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.typeId === 'frost') {
          ctx.translate(px, py);
          ctx.rotate(this.time * 12 + p.id);
          ctx.fillStyle = '#a8f6ff';
          ctx.beginPath();
          ctx.moveTo(0, -8);
          ctx.lineTo(5, 0);
          ctx.lineTo(0, 8);
          ctx.lineTo(-5, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Alchemist emerald flask
          const ag = ctx.createRadialGradient(px, py, 1, px, py, 8);
          ag.addColorStop(0, '#dcffb8');
          ag.addColorStop(0.55, '#59e858');
          ag.addColorStop(1, 'rgba(30, 140, 40, 0)');
          ctx.fillStyle = ag;
          ctx.beginPath();
          ctx.arc(px, py, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Sky Meteors
      for (const m of this.meteors) {
        if (m.t < 0 || m.t > m.duration) continue;
        const p = m.t / m.duration;
        const sx = m.tx - 160;
        const sy = m.ty - 320;
        const x = sx + (m.tx - sx) * p;
        const y = sy + (m.ty - sy) * p;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const lg = ctx.createLinearGradient(x - 44, y - 88, x, y);
        lg.addColorStop(0, 'rgba(255, 80, 20, 0)');
        lg.addColorStop(1, 'rgba(255, 224, 120, 0.95)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 44, y - 88);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Orbital Solar Beam Pillars
      for (const pil of this.pillars) {
        const p = pil.t / pil.duration;
        const a = Math.sin(p * Math.PI);
        const w = pil.radius * (0.68 - p * 0.28);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createLinearGradient(pil.x - w, 0, pil.x + w, 0);
        g.addColorStop(0, 'rgba(255, 220, 90, 0)');
        g.addColorStop(0.32, `rgba(255, 215, 95, ${a * 0.65})`);
        g.addColorStop(0.5, `rgba(255, 255, 240, ${a * 0.96})`);
        g.addColorStop(0.68, `rgba(255, 215, 95, ${a * 0.65})`);
        g.addColorStop(1, 'rgba(255, 220, 90, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(pil.x - w, 0, w * 2, pil.y + 24);
        ctx.restore();
      }
    }

    drawParticlesAndRings(ctx) {
      // Shockwave rings
      for (const r of this.rings) {
        const p = r.t / r.duration;
        const rad = r.radius * (0.2 + p * 0.85);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = hexToRgba(r.color, (1 - p) * 0.9);
        ctx.lineWidth = r.lineWidth * (1 - p * 0.6);
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rad, rad * 0.74, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const p of this.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        if (p.glow) ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = hexToRgba(p.color, a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.45 + a * 0.55), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawAtmosphere(ctx, state) {
      // Biome-specific living weather particles (snow, embers, fireflies, astral, forest motes)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const weather = state.map.weather || 'motes';
      const moteCol = state.map.palette.particle || '#ffe89e';
      for (const m of this.motes) {
        if (weather === 'snow') {
          const sx = (m.x + Math.sin(this.time * 1.4 + m.phase) * 28 + this.time * 22) % (WORLD_W + 20);
          const sy = (WORLD_H - ((m.y - this.time * 38) % (WORLD_H + 20) + (WORLD_H + 20)) % (WORLD_H + 20));
          const a = 0.42 + Math.sin(this.time * 2.6 + m.phase) * 0.22;
          ctx.fillStyle = `rgba(232, 248, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, m.r * 1.15, 0, Math.PI * 2);
          ctx.fill();
        } else if (weather === 'embers') {
          const a = 0.34 + Math.sin(this.time * 5.2 + m.phase) * 0.26;
          ctx.fillStyle = `rgba(255, ${135 + Math.round((m.phase * 23) % 80)}, 52, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 1.05, 0, Math.PI * 2);
          ctx.fill();
        } else if (weather === 'fireflies') {
          const pulse = Math.max(0, Math.sin(this.time * 2.8 + m.phase));
          const sx = m.x + Math.sin(this.time * 1.1 + m.phase) * 14;
          const sy = m.y + Math.cos(this.time * 0.9 + m.phase) * 10;
          ctx.fillStyle = `rgba(140, 255, 160, ${(0.18 + pulse * 0.52).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, m.r * (0.9 + pulse * 0.7), 0, Math.PI * 2);
          ctx.fill();
        } else if (weather === 'astral') {
          const a = 0.28 + Math.sin(this.time * 3.4 + m.phase) * 0.22;
          ctx.fillStyle = m.phase % 2 > 1 ? `rgba(255, 224, 130, ${a.toFixed(3)})` : `rgba(205, 138, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 1.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const a = 0.22 + Math.sin(this.time * 2.2 + m.phase) * 0.15;
          ctx.fillStyle = hexToRgba(moteCol, a);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Active Global Spell Overlays (Midas Gold / Time Slow / Overcharge)
      if (state.buffs.timeSlow > 0) {
        ctx.fillStyle = 'rgba(130, 88, 225, 0.12)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }
      if (state.buffs.midas > 0) {
        ctx.strokeStyle = 'rgba(255, 214, 88, 0.42)';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, WORLD_W - 6, WORLD_H - 6);
      }

      // Transient screen flashes (Crystal Hit / Spells)
      for (const f of this.screenFlashes) {
        const a = (1 - f.t / f.duration) * f.alpha;
        ctx.fillStyle = hexToRgba(f.color, a);
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }
    }

    drawFloatTexts(ctx) {
      for (const ft of this.floatTexts) {
        const p = ft.t / ft.duration;
        const a = p < 0.7 ? 1 : (1 - p) / 0.3;
        const y = ft.y - p * 34;
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.font = ft.big
          ? '900 15px system-ui, -apple-system, sans-serif'
          : '800 12px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(8, 10, 14, 0.9)';
        ctx.strokeText(ft.text, ft.x, y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, y);
        ctx.restore();
      }
    }
  }

  root.AtalaiaRenderer = AtalaiaRenderer25D;
})(typeof self !== 'undefined' ? self : this);
