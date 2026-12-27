(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SFX_MANIFEST = {
    slash: './assets/sfx/slash.mp3',
    heavy: './assets/sfx/heavy.mp3',
    projectile: './assets/sfx/projectile.mp3',
    fire: './assets/sfx/fire.mp3',
    water: './assets/sfx/water.mp3',
    nature: './assets/sfx/nature.mp3',
    arcane: './assets/sfx/arcane.mp3',
    shadow: './assets/sfx/shadow.mp3',
    lumi: './assets/sfx/lumi.mp3',
    heal: './assets/sfx/heal.mp3',
    shield_gain: './assets/sfx/shield_gain.mp3',
    shield_hit: './assets/sfx/shield_hit.mp3',
    shield_break: './assets/sfx/shield_break.mp3',
    critical: './assets/sfx/critical.mp3',
    ultimate: './assets/sfx/ultimate.mp3',
    trio: './assets/sfx/trio.mp3',
    victory: './assets/sfx/victory.mp3',
    defeat: './assets/sfx/defeat.mp3',
  };

  class NexusAudio {
    constructor() {
      this.muted = false;
      this.activeVoice = null;
      this.voiceCache = new Map();
      this.sfxCache = new Map();
      this.preloaded = false;
    }

    ensure() {
      if (this.muted) return;
      if (!this.preloaded && typeof Audio !== 'undefined') {
        this.preloaded = true;
        for (const [k, url] of Object.entries(SFX_MANIFEST)) {
          try {
            const a = new Audio(url);
            a.preload = 'auto';
            this.sfxCache.set(k, a);
          } catch {}
        }
      }
    }

    playSfx(key, volume = 0.72) {
      if (this.muted) return;
      this.ensure();
      const url = SFX_MANIFEST[key];
      if (!url || typeof Audio === 'undefined') return;
      try {
        const base = this.sfxCache.get(key);
        const inst = base ? base.cloneNode(true) : new Audio(url);
        inst.volume = Math.max(0, Math.min(1, volume));
        inst.play().catch(() => {});
      } catch {}
    }

    playVoice(heroId, cue) {
      if (this.muted || !heroId || typeof Audio === 'undefined') return;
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
        audio.volume = 0.94;
        audio.currentTime = 0;
        this.activeVoice = audio;
        audio.play().catch(() => {});
      } catch {}
    }

    hit(kind, crit, opts = {}) {
      if (kind === 'heal') {
        this.playSfx('heal', 0.78);
        return;
      }
      if (kind === 'shield' || kind === 'guard') {
        this.playSfx('shield_gain', 0.75);
        return;
      }
      if (kind === 'trio') {
        this.playSfx('trio', 0.88);
        return;
      }
      if (kind === 'ultimate') {
        this.playSfx('ultimate', 0.86);
        if (opts.classId) {
          const elMap = { igneo: 'fire', natural: 'nature', tecnico: 'shield_break', arcano: 'arcane', sombrio: 'shadow', lumi: 'lumi' };
          setTimeout(() => this.playSfx(elMap[opts.classId] || 'heavy', 0.55), 160);
        }
        return;
      }
      if (opts.shieldBroken) {
        this.playSfx('shield_break', 0.8);
      } else if (opts.shieldHit) {
        this.playSfx('shield_hit', 0.72);
      } else {
        const w = opts.weapon || '';
        const cls = opts.classId || '';
        if (kind === 'skill') {
          const elMap = { igneo: 'fire', natural: 'nature', tecnico: 'projectile', arcano: 'arcane', sombrio: 'shadow', lumi: 'lumi' };
          this.playSfx(elMap[cls] || 'slash', 0.78);
        } else if (['hammer', 'gauntlet'].includes(w)) {
          this.playSfx('heavy', 0.8);
        } else if (['bow', 'gun', 'orb', 'staff'].includes(w)) {
          this.playSfx('projectile', 0.74);
        } else {
          this.playSfx('slash', 0.78);
        }
      }
      if (crit) {
        setTimeout(() => this.playSfx('critical', 0.72), 45);
      }
    }

    victory() {
      this.playSfx('victory', 0.85);
    }

    defeat() {
      this.playSfx('defeat', 0.82);
    }
  }

  NexusAudio.SFX_MANIFEST = SFX_MANIFEST;
  return NexusAudio;
});
