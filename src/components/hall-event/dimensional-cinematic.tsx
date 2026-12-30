'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  evaluateCinematicFrame,
  markHallCinematicSeen,
  type HallCinematicPhase,
} from '../../lib/hall-event/intro-cinematic';
import styles from './dimensional-cinematic.module.css';

interface InwardShard {
  angle: number;
  radius: number;
  speed: number;
  sizeW: number;
  sizeH: number;
  color: string;
  spin: number;
}

interface OutwardSpark {
  angle: number;
  speed: number;
  size: number;
  color: string;
  drag: number;
}

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true ||
    document.documentElement.dataset.reducedMotion === 'true'
  );
}

function clearElementTransform(el: HTMLElement | null): void {
  if (!el) return;
  el.style.removeProperty('transform');
  el.style.removeProperty('transform-origin');
  el.style.removeProperty('opacity');
  el.style.removeProperty('will-change');
  el.style.removeProperty('pointer-events');
  el.style.removeProperty('z-index');
}

function playPortalSfx(): () => void {
  if (typeof window === 'undefined') return () => {};
  try {
    if (window.localStorage.getItem('tronoSfxEnabled') === '0') return () => {};
  } catch {
    return () => {};
  }
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.11, now + 0.65);
    master.gain.setValueAtTime(0.11, now + 2.5);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
    master.connect(ctx.destination);

    // Dimensional suction bass sweep
    const bass = ctx.createOscillator();
    bass.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now + 0.4);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 2.35);
    filter.frequency.exponentialRampToValueAtTime(180, now + 3.0);
    bass.frequency.setValueAtTime(150, now + 0.4);
    bass.frequency.exponentialRampToValueAtTime(52, now + 2.35);
    bass.connect(filter);
    filter.connect(master);
    bass.start(now + 0.4);
    bass.stop(now + 2.65);

    // Festive 2027 emergence shimmer chord at 2.4s
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 2.38 + i * 0.045);
      g.gain.setValueAtTime(0.0001, now + 2.38 + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.055, now + 2.48 + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.95);
      osc.connect(g);
      g.connect(master);
      osc.start(now + 2.38 + i * 0.045);
      osc.stop(now + 4.05);
    });
  } catch {
    // Ignore autoplay restrictions cleanly
  }

  return () => {
    if (ctx) {
      void ctx.close().catch(() => {});
      ctx = null;
    }
  };
}

export function HallDimensionalCinematic({
  active,
  classicRef,
  membersRef,
  hallRef,
  onComplete,
}: {
  active: boolean;
  classicRef: React.RefObject<HTMLDivElement | null>;
  membersRef: React.RefObject<HTMLElement | null>;
  hallRef: React.RefObject<HTMLDivElement | null>;
  onComplete(): void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const titleRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<HallCinematicPhase>('classic-hold');
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishCinematic = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearElementTransform(classicRef.current);
    clearElementTransform(membersRef.current);
    clearElementTransform(hallRef.current);
    markHallCinematicSeen();
    setPhase('done');
    onCompleteRef.current();
  }, [classicRef, membersRef, hallRef]);

  useEffect(() => {
    if (!active) {
      completedRef.current = false;
      return;
    }
    completedRef.current = false;
    const reduced = isReducedMotionPreferred();
    const stopSfx = reduced ? () => {} : playPortalSfx();

    // Seed deterministic UI-colored shards pulled into the vortex & festive sparks bursting out
    const shardColors = ['#3b2f63', '#4ade80', '#e5c158', '#6366f1', '#1f2937', '#a855f7'];
    const shards: InwardShard[] = Array.from({ length: 44 }, (_, i) => ({
      angle: (i / 44) * Math.PI * 2 + (i % 3) * 0.21,
      radius: 0.45 + ((i * 37) % 100) / 110,
      speed: 0.55 + ((i * 23) % 10) * 0.08,
      sizeW: 6 + (i % 4) * 5,
      sizeH: 4 + (i % 3) * 3,
      color: shardColors[i % shardColors.length]!,
      spin: (i % 2 === 0 ? 1 : -1) * (2 + (i % 4)),
    }));
    const sparkColors = ['#fde047', '#4ade80', '#f8fafc', '#e5c158', '#a78bfa'];
    const sparks: OutwardSpark[] = Array.from({ length: 52 }, (_, i) => ({
      angle: (i / 52) * Math.PI * 2 + (i % 5) * 0.07,
      speed: 220 + ((i * 53) % 360),
      size: 2.5 + (i % 4) * 1.4,
      color: sparkColors[i % sparkColors.length]!,
      drag: 0.92 + (i % 3) * 0.02,
    }));

    let raf = 0;
    let lastPhase: HallCinematicPhase = 'classic-hold';
    const startTs = performance.now();
    let spinAngle = 0;
    let prevTs = startTs;

    // Immediately establish initial phase visual state on classic + hall layers
    const applyTransforms = (elapsedMs: number) => {
      const frame = evaluateCinematicFrame(elapsedMs, reduced);

      if (frame.phase !== lastPhase) {
        lastPhase = frame.phase;
        setPhase(frame.phase);
      }

      const classicEl = classicRef.current;
      const membersEl = membersRef.current;
      const hallEl = hallRef.current;

      if (classicEl) {
        if (frame.showClassic) {
          classicEl.style.willChange = 'transform, opacity';
          classicEl.style.transformOrigin = '50% 50%';
          classicEl.style.pointerEvents = 'none';
          classicEl.style.opacity = String(frame.classicOpacity);
          classicEl.style.transform = `translate3d(${frame.classicShakeX.toFixed(1)}px, ${frame.classicShakeY.toFixed(1)}px, 0) scale(${frame.classicScale.toFixed(4)}) rotate(${frame.classicRotateDeg.toFixed(1)}deg) skew(${frame.classicSkewDeg.toFixed(1)}deg, ${(-frame.classicSkewDeg * 0.55).toFixed(1)}deg)`;
        } else {
          classicEl.style.opacity = '0';
          classicEl.style.pointerEvents = 'none';
        }
      }

      if (membersEl) {
        if (frame.showClassic) {
          membersEl.style.willChange = 'transform, opacity';
          membersEl.style.transformOrigin = '0% 50%';
          membersEl.style.pointerEvents = 'none';
          membersEl.style.opacity = String(frame.classicOpacity);
          membersEl.style.transform = `translate3d(${(frame.classicShakeX - (1 - frame.classicScale) * 240).toFixed(1)}px, ${frame.classicShakeY.toFixed(1)}px, 0) scale(${frame.classicScale.toFixed(4)}) rotate(${(frame.classicRotateDeg * 0.55).toFixed(1)}deg)`;
        } else {
          membersEl.style.opacity = '0';
          membersEl.style.pointerEvents = 'none';
        }
      }

      if (hallEl) {
        hallEl.style.willChange = 'transform, opacity';
        hallEl.style.transformOrigin = '50% 50%';
        hallEl.style.pointerEvents = frame.phase === 'done' ? '' : 'none';
        hallEl.style.opacity = String(frame.hallOpacity);
        hallEl.style.transform = `scale(${frame.hallScale.toFixed(4)}) rotate(${frame.hallRotateDeg.toFixed(2)}deg)`;
      }

      if (titleRef.current) {
        titleRef.current.style.opacity = frame.titleAlpha.toFixed(3);
        const titleScale = 0.92 + frame.titleAlpha * 0.08;
        titleRef.current.style.transform = `translate(-50%, -50%) scale(${titleScale.toFixed(3)})`;
      }

      return frame;
    };

    const drawVortex = (
      frame: ReturnType<typeof evaluateCinematicFrame>,
      elapsedMs: number,
      dt: number,
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      spinAngle += dt * frame.vortexSpinSpeed;
      const cx = w / 2;
      const cy = h / 2;
      const maxDim = Math.hypot(w, h) * 0.56;
      const portalR = Math.max(12, Math.min(w, h) * 0.28 * frame.vortexRadiusRatio);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Subtle dark dimensional vignette during suction
      if (frame.phase === 'suction' || frame.phase === 'classic-hold') {
        const vigAlpha =
          frame.phase === 'suction' ? 0.58 * frame.vortexAlpha : 0.24 * frame.vortexAlpha;
        if (vigAlpha > 0.01) {
          const vig = ctx.createRadialGradient(cx, cy, portalR * 0.7, cx, cy, maxDim);
          vig.addColorStop(0, 'rgba(3, 8, 6, 0)');
          vig.addColorStop(1, `rgba(4, 9, 14, ${vigAlpha.toFixed(3)})`);
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // Main dimensional vortex rings & event horizon
      if (frame.vortexAlpha > 0.01 && portalR > 4) {
        ctx.save();
        ctx.globalAlpha = frame.vortexAlpha;

        // Outer arcane halo
        const halo = ctx.createRadialGradient(cx, cy, portalR * 0.15, cx, cy, portalR * 1.9);
        halo.addColorStop(0, 'rgba(4, 6, 12, 0.96)');
        halo.addColorStop(0.42, 'rgba(20, 83, 45, 0.72)');
        halo.addColorStop(0.66, 'rgba(139, 92, 246, 0.55)');
        halo.addColorStop(0.84, 'rgba(229, 193, 88, 0.34)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, portalR * 1.9, 0, Math.PI * 2);
        ctx.fill();

        // Swirling concentric energy arcs
        const ringPalette = ['#fde047', '#4ade80', '#a855f7', '#38bdf8', '#e5c158'];
        for (let r = 0; r < 5; r++) {
          const rr = portalR * (0.36 + r * 0.23);
          const dir = r % 2 === 0 ? 1 : -1;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(spinAngle * dir * (1 + r * 0.22));
          ctx.strokeStyle = ringPalette[r]!;
          ctx.lineWidth = Math.max(1.5, 4.5 - r * 0.65);
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 1.38);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, rr * 0.88, Math.PI * 1.55, Math.PI * 1.95);
          ctx.stroke();
          ctx.restore();
        }

        // Deep singularity center
        ctx.fillStyle = '#04070b';
        ctx.beginPath();
        ctx.arc(cx, cy, portalR * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Crackling lightning fissure during ignition & suction
        if (!reduced && (frame.phase === 'classic-hold' || frame.phase === 'suction')) {
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
          ctx.lineWidth = 1.8;
          for (let b = 0; b < 6; b++) {
            const baseAngle = spinAngle * 1.4 + (b * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(
              cx + Math.cos(baseAngle) * portalR * 0.32,
              cy + Math.sin(baseAngle) * portalR * 0.32,
            );
            const midR = portalR * 0.95;
            const jag = Math.sin(elapsedMs * 0.04 + b * 2.1) * 0.16;
            ctx.lineTo(
              cx + Math.cos(baseAngle + jag) * midR,
              cy + Math.sin(baseAngle + jag) * midR,
            );
            ctx.lineTo(
              cx + Math.cos(baseAngle - jag * 0.6) * (portalR * 1.45),
              cy + Math.sin(baseAngle - jag * 0.6) * (portalR * 1.45),
            );
            ctx.stroke();
          }
        }

        // Inward spiraling UI shards being sucked into another dimension
        if (!reduced && frame.phase === 'suction') {
          const tSuck = Math.max(0, Math.min(1, (elapsedMs - 750) / 1650));
          for (const s of shards) {
            const rem = Math.max(0, s.radius * (1 - tSuck * s.speed));
            const dist = rem * maxDim;
            if (dist < 10) continue;
            const ang = s.angle - tSuck * s.spin * 2.6;
            const sx = cx + Math.cos(ang) * dist;
            const sy = cy + Math.sin(ang) * dist;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(ang + tSuck * 5);
            ctx.fillStyle = s.color;
            ctx.globalAlpha = Math.min(1, (dist / 140) * frame.vortexAlpha);
            ctx.fillRect(-s.sizeW / 2, -s.sizeH / 2, s.sizeW, s.sizeH);
            ctx.restore();
          }
        }

        ctx.restore();
      }

      // Expanding golden shockwave + New Year 2027 sparks on emergence
      if (frame.phase === 'emerge' || frame.phase === 'settle') {
        const sp = frame.shockwaveProgress;
        if (sp > 0 && sp < 1) {
          const waveR = sp * maxDim * 1.25;
          ctx.save();
          ctx.globalAlpha = (1 - sp) * 0.85;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = Math.max(1.5, 8 * (1 - sp));
          ctx.beginPath();
          ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = Math.max(1, 4 * (1 - sp));
          ctx.beginPath();
          ctx.arc(cx, cy, waveR * 0.82, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (!reduced && elapsedMs >= 2400) {
          const tBurst = Math.max(0, (elapsedMs - 2400) / 1000);
          const sparkAlpha = Math.max(0, 1 - tBurst / 1.55);
          if (sparkAlpha > 0.01) {
            ctx.save();
            for (const spk of sparks) {
              const dist = spk.speed * tBurst * Math.pow(spk.drag, tBurst * 10);
              const px = cx + Math.cos(spk.angle) * dist;
              const py = cy + Math.sin(spk.angle) * dist + tBurst * tBurst * 36;
              ctx.globalAlpha = sparkAlpha;
              ctx.fillStyle = spk.color;
              ctx.beginPath();
              ctx.arc(px, py, spk.size * Math.max(0.3, sparkAlpha), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }

      // Dimensional flash at handoff moment
      if (frame.flashAlpha > 0.01) {
        const flashGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxDim);
        flashGrad.addColorStop(0, `rgba(255, 252, 232, ${frame.flashAlpha.toFixed(3)})`);
        flashGrad.addColorStop(0.55, `rgba(74, 222, 128, ${(frame.flashAlpha * 0.62).toFixed(3)})`);
        flashGrad.addColorStop(1, `rgba(10, 18, 14, ${(frame.flashAlpha * 0.45).toFixed(3)})`);
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    };

    const tick = (ts: number) => {
      if (completedRef.current) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - prevTs) / 1000));
      prevTs = ts;
      const elapsedMs = ts - startTs;
      const frame = applyTransforms(elapsedMs);
      drawVortex(frame, elapsedMs, dt);

      if (frame.phase === 'done') {
        finishCinematic();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishCinematic();
      }
    };

    applyTransforms(0);
    window.addEventListener('keydown', onKeyDown);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      stopSfx();
      clearElementTransform(classicRef.current);
      clearElementTransform(membersRef.current);
      clearElementTransform(hallRef.current);
    };
  }, [active, classicRef, membersRef, hallRef, finishCinematic]);

  if (!active) return null;

  return (
    <div
      className={styles.overlay}
      data-hall-cinematic="true"
      data-hall-cinematic-phase={phase}
      role="status"
      aria-live="polite"
      aria-label="Transição dimensional para o Salão de Ano Novo 2027"
    >
      <canvas ref={canvasRef} className={styles.canvas} data-hall-cinematic-canvas />

      <div ref={titleRef} className={styles.titleBanner}>
        <div className={styles.titleKicker}>✦ Evento Especial · Feliz 2027 ✦</div>
        <h2 className={styles.titleMain}>Salão Principal · Memes &amp; Nerds</h2>
        <p className={styles.titleSub}>Puxe uma cadeira à mesa — uma nova dimensão se abriu</p>
      </div>

      <button
        type="button"
        className={styles.skipButton}
        data-hall-cinematic-skip
        onClick={finishCinematic}
      >
        Pular ↗
      </button>
    </div>
  );
}
