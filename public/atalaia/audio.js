(function (root) {
  'use strict';

  class AtalaiaAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastShootAt = 0;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    tone({ freq = 440, endFreq = null, type = 'triangle', dur = 0.12, gain = 0.08, delay = 0 }) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    noise({ dur = 0.14, gain = 0.06, cutoff = 1200, delay = 0 }) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(cutoff, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    }

    shoot(type) {
      const now = performance.now();
      if (now - this.lastShootAt < 55) return;
      this.lastShootAt = now;
      if (type === 'ballista') {
        this.tone({ freq: 520, endFreq: 210, type: 'triangle', dur: 0.08, gain: 0.05 });
      } else if (type === 'mortar') {
        this.tone({ freq: 145, endFreq: 42, type: 'sawtooth', dur: 0.22, gain: 0.08 });
        this.noise({ dur: 0.18, gain: 0.07, cutoff: 450 });
      } else if (type === 'flame') {
        this.noise({ dur: 0.09, gain: 0.035, cutoff: 950 });
      } else if (type === 'tesla') {
        this.tone({ freq: 1100, endFreq: 420, type: 'sawtooth', dur: 0.08, gain: 0.045 });
      } else if (type === 'frost') {
        this.tone({ freq: 920, endFreq: 1380, type: 'sine', dur: 0.11, gain: 0.045 });
      } else if (type === 'alchemist') {
        this.tone({ freq: 380, endFreq: 660, type: 'sine', dur: 0.1, gain: 0.045 });
      } else if (type === 'solar') {
        this.tone({ freq: 660, endFreq: 740, type: 'sine', dur: 0.07, gain: 0.035 });
      }
    }

    build() {
      this.tone({ freq: 260, endFreq: 390, type: 'triangle', dur: 0.1, gain: 0.09 });
      this.tone({ freq: 520, endFreq: 660, type: 'sine', dur: 0.12, gain: 0.07, delay: 0.06 });
    }

    upgrade() {
      [440, 554, 659].forEach((f, i) =>
        this.tone({ freq: f, type: 'triangle', dur: 0.12, gain: 0.08, delay: i * 0.055 }),
      );
    }

    evolve() {
      [392, 523, 659, 784, 1046].forEach((f, i) =>
        this.tone({ freq: f, type: 'triangle', dur: 0.18, gain: 0.09, delay: i * 0.06 }),
      );
    }

    synergy() {
      this.tone({ freq: 740, endFreq: 1180, type: 'sine', dur: 0.18, gain: 0.09 });
      this.tone({ freq: 1110, endFreq: 1480, type: 'triangle', dur: 0.22, gain: 0.07, delay: 0.05 });
    }

    spell() {
      this.noise({ dur: 0.24, gain: 0.08, cutoff: 1800 });
      this.tone({ freq: 300, endFreq: 880, type: 'sawtooth', dur: 0.22, gain: 0.07 });
    }

    kill(boss) {
      if (boss) {
        [220, 330, 440, 660, 880].forEach((f, i) =>
          this.tone({ freq: f, type: 'triangle', dur: 0.25, gain: 0.11, delay: i * 0.07 }),
        );
      } else {
        this.tone({ freq: 880, endFreq: 1180, type: 'sine', dur: 0.06, gain: 0.03 });
      }
    }

    bossHorn() {
      this.tone({ freq: 110, endFreq: 98, type: 'sawtooth', dur: 0.65, gain: 0.11 });
      this.tone({ freq: 165, endFreq: 146, type: 'sawtooth', dur: 0.6, gain: 0.07, delay: 0.05 });
    }

    crystalHit() {
      this.tone({ freq: 180, endFreq: 75, type: 'sawtooth', dur: 0.28, gain: 0.12 });
    }

    waveClear() {
      [523, 659, 784].forEach((f, i) =>
        this.tone({ freq: f, type: 'triangle', dur: 0.16, gain: 0.08, delay: i * 0.08 }),
      );
    }

    victory() {
      [523, 659, 784, 1046, 1318].forEach((f, i) =>
        this.tone({ freq: f, type: 'triangle', dur: 0.28, gain: 0.1, delay: i * 0.09 }),
      );
    }

    defeat() {
      [330, 294, 247, 196].forEach((f, i) =>
        this.tone({ freq: f, type: 'sawtooth', dur: 0.3, gain: 0.09, delay: i * 0.12 }),
      );
    }
  }

  root.AtalaiaAudio = AtalaiaAudio;
})(window);
