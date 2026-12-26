(function (root) {
  'use strict';

  class NexusAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.activeVoice = null;
      this.voiceCache = new Map();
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

    playVoice(heroId, cue) {
      if (this.muted || !heroId) return;
      const safeCue = cue === 'ultimate' || cue === 'trio' ? 'ultimate' : cue === 'skill' ? 'skill' : 'select';
      const url = `./assets/voices/${heroId}-${safeCue}.mp3`;
      try {
        if (this.activeVoice) {
          this.activeVoice.pause();
          this.activeVoice.currentTime = 0;
        }
        let audio = this.voiceCache.get(url);
        if (!audio) {
          audio = new Audio(url);
          audio.preload = 'auto';
          this.voiceCache.set(url, audio);
        }
        audio.volume = 0.92;
        audio.currentTime = 0;
        this.activeVoice = audio;
        audio.play().catch(() => {});
      } catch {}
    }

    tone({ freq = 440, endFreq = null, type = 'triangle', dur = 0.14, gain = 0.08, delay = 0 }) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    noise({ dur = 0.16, gain = 0.07, cutoff = 1400, delay = 0 }) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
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

    hit(kind, crit) {
      if (kind === 'heal') {
        [523, 659, 880].forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.22, gain: 0.07, delay: i * 0.06 }));
        return;
      }
      if (kind === 'shield') {
        this.tone({ freq: 380, endFreq: 760, type: 'triangle', dur: 0.2, gain: 0.08 });
        return;
      }
      if (kind === 'ultimate' || kind === 'trio') {
        this.tone({ freq: 140, endFreq: 42, type: 'sawtooth', dur: 0.45, gain: 0.12 });
        this.noise({ dur: 0.35, gain: 0.1, cutoff: 1100 });
        this.tone({ freq: 660, endFreq: 1320, type: 'triangle', dur: 0.25, gain: 0.08, delay: 0.08 });
        return;
      }
      this.noise({ dur: 0.14, gain: crit ? 0.1 : 0.06, cutoff: crit ? 2200 : 1200 });
      this.tone({ freq: crit ? 280 : 190, endFreq: 55, type: 'sawtooth', dur: 0.18, gain: crit ? 0.11 : 0.08 });
      if (crit) this.tone({ freq: 920, endFreq: 1440, type: 'triangle', dur: 0.14, gain: 0.08, delay: 0.03 });
    }

    victory() {
      [440, 554, 659, 880, 1108].forEach((f, i) =>
        this.tone({ freq: f, type: 'triangle', dur: 0.28, gain: 0.09, delay: i * 0.09 }),
      );
    }

    defeat() {
      [330, 293, 246, 196].forEach((f, i) =>
        this.tone({ freq: f, type: 'sawtooth', dur: 0.28, gain: 0.08, delay: i * 0.11 }),
      );
    }
  }

  root.NexusAudio = NexusAudio;
})(window);
