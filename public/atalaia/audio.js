(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AtalaiaAudio = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SFX_MANIFEST = {
    ballista: './assets/sfx/ballista.mp3',
    mortar: './assets/sfx/mortar.mp3',
    flame: './assets/sfx/flame.mp3',
    tesla: './assets/sfx/tesla.mp3',
    frost: './assets/sfx/frost.mp3',
    alchemist: './assets/sfx/alchemist.mp3',
    solar: './assets/sfx/solar.mp3',
    build: './assets/sfx/build.mp3',
    upgrade: './assets/sfx/upgrade.mp3',
    evolve: './assets/sfx/evolve.mp3',
    synergy: './assets/sfx/synergy.mp3',
    spell: './assets/sfx/spell.mp3',
    kill: './assets/sfx/kill.mp3',
    bossHorn: './assets/sfx/boss-horn.mp3',
    crystalHit: './assets/sfx/crystal-hit.mp3',
    waveClear: './assets/sfx/wave-clear.mp3',
  };

  class AtalaiaAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.buffers = {};
      this.loading = false;
      this.cooldowns = {};
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx && typeof window !== 'undefined') {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && !this.loading) {
        this.preload();
      }
      return this.ctx;
    }

    async preload() {
      if (!this.ctx || this.loading || typeof fetch !== 'function') return;
      this.loading = true;
      await Promise.all(
        Object.entries(SFX_MANIFEST).map(async ([key, url]) => {
          if (this.buffers[key]) return;
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            this.buffers[key] = await this.ctx.decodeAudioData(arr.slice(0));
          } catch {}
        }),
      );
    }

    play(key, { gain = 0.52, rate = 1.0, jitter = 0.07, minGapMs = 45 } = {}) {
      const ctx = this.ensure();
      if (!ctx || this.muted) return;
      const nowMs = performance.now ? performance.now() : Date.now();
      if (minGapMs > 0 && nowMs - (this.cooldowns[key] || 0) < minGapMs) return;
      this.cooldowns[key] = nowMs;

      const buf = this.buffers[key];
      if (!buf) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = Math.max(0.65, rate + (Math.random() - 0.5) * 2 * jitter);
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
      } catch {}
    }

    shoot(type) {
      const map = {
        ballista: { key: 'ballista', gain: 0.34, minGapMs: 70 },
        mortar: { key: 'mortar', gain: 0.54, minGapMs: 110 },
        flame: { key: 'flame', gain: 0.3, minGapMs: 140 },
        tesla: { key: 'tesla', gain: 0.38, minGapMs: 90 },
        frost: { key: 'frost', gain: 0.36, minGapMs: 95 },
        alchemist: { key: 'alchemist', gain: 0.36, minGapMs: 100 },
        solar: { key: 'solar', gain: 0.28, minGapMs: 160 },
      };
      const cfg = map[type] || map.ballista;
      this.play(cfg.key, cfg);
    }

    build() {
      this.play('build', { gain: 0.58, jitter: 0.04, minGapMs: 60 });
    }

    upgrade() {
      this.play('upgrade', { gain: 0.58, jitter: 0.03, minGapMs: 80 });
    }

    evolve() {
      this.play('evolve', { gain: 0.68, jitter: 0.01, minGapMs: 120 });
    }

    sell() {
      this.play('upgrade', { gain: 0.46, rate: 0.74, jitter: 0.03, minGapMs: 80 });
    }

    explosion() {
      this.play('mortar', { gain: 0.64, rate: 0.86, jitter: 0.06, minGapMs: 95 });
    }

    synergy() {
      this.play('synergy', { gain: 0.62, jitter: 0.05, minGapMs: 90 });
    }

    spell() {
      this.play('spell', { gain: 0.65, jitter: 0.04, minGapMs: 80 });
    }

    kill(boss) {
      this.play(boss ? 'evolve' : 'kill', { gain: boss ? 0.72 : 0.28, minGapMs: boss ? 0 : 75 });
    }

    wave(isBoss = false) {
      if (isBoss) {
        this.bossHorn();
        return;
      }
      this.play('waveClear', { gain: 0.42, rate: 0.88, jitter: 0.02, minGapMs: 220 });
    }

    bossHorn() {
      this.play('bossHorn', { gain: 0.7, jitter: 0.02, minGapMs: 300 });
    }

    crystalHit() {
      this.play('crystalHit', { gain: 0.68, jitter: 0.03, minGapMs: 120 });
    }

    waveClear() {
      this.play('waveClear', { gain: 0.62, jitter: 0.01, minGapMs: 200 });
    }

    victory() {
      this.play('evolve', { gain: 0.72, jitter: 0, minGapMs: 0 });
    }

    defeat() {
      this.play('crystalHit', { gain: 0.72, rate: 0.78, jitter: 0, minGapMs: 0 });
    }
  }

  AtalaiaAudio.SFX_MANIFEST = SFX_MANIFEST;
  return AtalaiaAudio;
});
