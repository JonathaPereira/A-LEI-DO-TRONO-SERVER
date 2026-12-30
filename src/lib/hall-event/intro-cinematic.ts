/**
 * Pure deterministic timeline, gating and transform math for the one-time
 * New Year 2027 Dimensional Rift Cinematic:
 * - On first PC desktop launch after updating to the 2027 Event build,
 *   the real classic layout briefly appears, trembles, and is sucked into
 *   a swirling dimensional vortex while the Medieval Hall emerges.
 * - Respects prefers-reduced-motion (gentle crossfade, zero spin/shake).
 * - Persists completion in localStorage so it plays once automatically,
 *   while allowing manual replay via triggerHallCinematicReplay().
 */

export const HALL_CINEMATIC_STORAGE_KEY = 'mnHallEvent2027CinematicSeenV1';
export const HALL_CINEMATIC_REPLAY_EVENT = 'trono:replay-hall-cinematic';

export const HALL_CINEMATIC_DURATION_MS = 4500;
export const HALL_CINEMATIC_REDUCED_DURATION_MS = 900;

export type HallCinematicPhase = 'classic-hold' | 'suction' | 'emerge' | 'settle' | 'done';

export interface HallCinematicFrame {
  readonly phase: HallCinematicPhase;
  readonly progress: number; // 0..1 overall
  readonly showClassic: boolean;
  readonly showHall: boolean;
  readonly classicScale: number;
  readonly classicRotateDeg: number;
  readonly classicSkewDeg: number;
  readonly classicOpacity: number;
  readonly classicShakeX: number;
  readonly classicShakeY: number;
  readonly hallScale: number;
  readonly hallRotateDeg: number;
  readonly hallOpacity: number;
  readonly vortexRadiusRatio: number; // 0..1
  readonly vortexSpinSpeed: number;
  readonly vortexAlpha: number;
  readonly flashAlpha: number;
  readonly shockwaveProgress: number; // 0..1 during emerge
  readonly titleAlpha: number;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function shouldPlayHallCinematic(input: {
  readonly hallEventActive: boolean;
  readonly alreadySeen: boolean;
  readonly forceReplay?: boolean;
  readonly inGameScreen?: boolean;
  readonly isAndroid?: boolean;
}): boolean {
  if (!input.hallEventActive) return false;
  if (input.inGameScreen || input.isAndroid) return false;
  if (input.forceReplay) return true;
  return !input.alreadySeen;
}

export function readHallCinematicSeen(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(HALL_CINEMATIC_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markHallCinematicSeen(
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(HALL_CINEMATIC_STORAGE_KEY, '1');
  } catch {
    // Ignore private mode / storage quota restrictions
  }
}

export function triggerHallCinematicReplay(target?: EventTarget): void {
  const host = target ?? (typeof window !== 'undefined' ? window : undefined);
  if (!host) return;
  host.dispatchEvent(new CustomEvent(HALL_CINEMATIC_REPLAY_EVENT));
}

export function evaluateCinematicFrame(
  elapsedMs: number,
  reducedMotion = false,
): HallCinematicFrame {
  const ms = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);

  if (reducedMotion) {
    const progress = clamp01(ms / HALL_CINEMATIC_REDUCED_DURATION_MS);
    if (ms >= HALL_CINEMATIC_REDUCED_DURATION_MS) {
      return {
        phase: 'done',
        progress: 1,
        showClassic: false,
        showHall: true,
        classicScale: 1,
        classicRotateDeg: 0,
        classicSkewDeg: 0,
        classicOpacity: 0,
        classicShakeX: 0,
        classicShakeY: 0,
        hallScale: 1,
        hallRotateDeg: 0,
        hallOpacity: 1,
        vortexRadiusRatio: 0,
        vortexSpinSpeed: 0,
        vortexAlpha: 0,
        flashAlpha: 0,
        shockwaveProgress: 1,
        titleAlpha: 0,
      };
    }
    if (ms < 300) {
      const t = clamp01(ms / 300);
      return {
        phase: 'classic-hold',
        progress,
        showClassic: true,
        showHall: false,
        classicScale: 1,
        classicRotateDeg: 0,
        classicSkewDeg: 0,
        classicOpacity: 1 - t * 0.4,
        classicShakeX: 0,
        classicShakeY: 0,
        hallScale: 1,
        hallRotateDeg: 0,
        hallOpacity: 0,
        vortexRadiusRatio: t * 0.35,
        vortexSpinSpeed: 0.2,
        vortexAlpha: t * 0.45,
        flashAlpha: 0,
        shockwaveProgress: 0,
        titleAlpha: 0,
      };
    }
    if (ms < 680) {
      const t = clamp01((ms - 300) / 380);
      return {
        phase: 'emerge',
        progress,
        showClassic: t < 0.4,
        showHall: true,
        classicScale: 1,
        classicRotateDeg: 0,
        classicSkewDeg: 0,
        classicOpacity: Math.max(0, 0.6 * (1 - t / 0.4)),
        classicShakeX: 0,
        classicShakeY: 0,
        hallScale: 1,
        hallRotateDeg: 0,
        hallOpacity: easeOutCubic(t),
        vortexRadiusRatio: 0.35 * (1 - t),
        vortexSpinSpeed: 0.1,
        vortexAlpha: 0.45 * (1 - t),
        flashAlpha: Math.sin(t * Math.PI) * 0.22,
        shockwaveProgress: t,
        titleAlpha: Math.sin(t * Math.PI),
      };
    }
    const t = clamp01((ms - 680) / 220);
    return {
      phase: 'settle',
      progress,
      showClassic: false,
      showHall: true,
      classicScale: 1,
      classicRotateDeg: 0,
      classicSkewDeg: 0,
      classicOpacity: 0,
      classicShakeX: 0,
      classicShakeY: 0,
      hallScale: 1,
      hallRotateDeg: 0,
      hallOpacity: 1,
      vortexRadiusRatio: 0,
      vortexSpinSpeed: 0,
      vortexAlpha: 0,
      flashAlpha: 0,
      shockwaveProgress: 1,
      titleAlpha: (1 - t) * 0.5,
    };
  }

  // Full cinematic choreography (4500ms)
  const progress = clamp01(ms / HALL_CINEMATIC_DURATION_MS);

  if (ms >= HALL_CINEMATIC_DURATION_MS) {
    return {
      phase: 'done',
      progress: 1,
      showClassic: false,
      showHall: true,
      classicScale: 0,
      classicRotateDeg: -520,
      classicSkewDeg: 0,
      classicOpacity: 0,
      classicShakeX: 0,
      classicShakeY: 0,
      hallScale: 1,
      hallRotateDeg: 0,
      hallOpacity: 1,
      vortexRadiusRatio: 0,
      vortexSpinSpeed: 0,
      vortexAlpha: 0,
      flashAlpha: 0,
      shockwaveProgress: 1,
      titleAlpha: 0,
    };
  }

  // Phase 1: 0..750ms — Classic layout visible; dimensional crack ignites at 420ms with micro-tremor
  if (ms < 750) {
    const ignition = clamp01((ms - 380) / 370);
    const tremor = ignition * 4.5;
    return {
      phase: 'classic-hold',
      progress,
      showClassic: true,
      showHall: false,
      classicScale: 1 + ignition * 0.015,
      classicRotateDeg: 0,
      classicSkewDeg: 0,
      classicOpacity: 1,
      classicShakeX: Math.sin(ms * 0.095) * tremor,
      classicShakeY: Math.cos(ms * 0.115) * tremor,
      hallScale: 0.15,
      hallRotateDeg: 10,
      hallOpacity: 0,
      vortexRadiusRatio: easeOutCubic(ignition) * 0.42,
      vortexSpinSpeed: 1 + ignition * 2.5,
      vortexAlpha: ignition * 0.92,
      flashAlpha: 0,
      shockwaveProgress: 0,
      titleAlpha: 0,
    };
  }

  // Phase 2: 750..2400ms — Dimensional suction! Classic UI spirals & implodes into the singularity
  if (ms < 2400) {
    const t = clamp01((ms - 750) / 1650);
    const suck = easeInCubic(t);
    const tremor = (1 - t) * 5.5 + 1.5;
    const classicScale = Math.max(0.015, 1.015 * (1 - suck * 0.985));
    const classicRotateDeg = -520 * Math.pow(t, 2.35);
    const classicSkewDeg = Math.sin(t * Math.PI) * 16;
    const classicOpacity = t < 0.72 ? 1 : clamp01(1 - (t - 0.72) / 0.28);
    const preFlash = t > 0.84 ? easeInCubic((t - 0.84) / 0.16) * 0.88 : 0;

    return {
      phase: 'suction',
      progress,
      showClassic: classicOpacity > 0.01,
      showHall: false,
      classicScale,
      classicRotateDeg,
      classicSkewDeg,
      classicOpacity,
      classicShakeX: Math.sin(ms * 0.13) * tremor * (1 - suck * 0.7),
      classicShakeY: Math.cos(ms * 0.15) * tremor * (1 - suck * 0.7),
      hallScale: 0.14,
      hallRotateDeg: 9,
      hallOpacity: 0,
      vortexRadiusRatio: 0.42 + Math.sin(t * Math.PI * 0.85) * 0.58,
      vortexSpinSpeed: 3.5 + t * 8.5,
      vortexAlpha: 1,
      flashAlpha: preFlash,
      shockwaveProgress: 0,
      titleAlpha: 0,
    };
  }

  // Phase 3: 2400..3750ms — Dimensional burst! Medieval Hall 2027 expands out of the portal
  if (ms < 3750) {
    const t = clamp01((ms - 2400) / 1350);
    const expand = easeOutBack(Math.min(1, t * 1.15));
    const hallScale = 0.16 + 0.84 * Math.min(1.025, expand);
    const hallRotateDeg = (1 - easeOutCubic(Math.min(1, t * 1.3))) * 8;
    const hallOpacity = easeOutCubic(Math.min(1, t * 2.1));
    const flashAlpha = t < 0.32 ? 0.92 * (1 - easeOutCubic(t / 0.32)) : 0;
    const vortexAlpha = clamp01(1 - Math.max(0, (t - 0.25) / 0.75));
    const titleIn = clamp01((t - 0.12) / 0.22);
    const titleOut = t > 0.78 ? clamp01(1 - (t - 0.78) / 0.22) : 1;

    return {
      phase: 'emerge',
      progress,
      showClassic: false,
      showHall: true,
      classicScale: 0,
      classicRotateDeg: -520,
      classicSkewDeg: 0,
      classicOpacity: 0,
      classicShakeX: 0,
      classicShakeY: 0,
      hallScale,
      hallRotateDeg,
      hallOpacity,
      vortexRadiusRatio: Math.max(0.05, 1 - t * 0.88),
      vortexSpinSpeed: Math.max(0.8, 9 * (1 - t)),
      vortexAlpha,
      flashAlpha,
      shockwaveProgress: easeOutCubic(t),
      titleAlpha: titleIn * titleOut,
    };
  }

  // Phase 4: 3750..4500ms — Final settle into crisp 100% interactive Hall
  const t = clamp01((ms - 3750) / 750);
  const settle = easeOutCubic(t);
  return {
    phase: 'settle',
    progress,
    showClassic: false,
    showHall: true,
    classicScale: 0,
    classicRotateDeg: -520,
    classicSkewDeg: 0,
    classicOpacity: 0,
    classicShakeX: 0,
    classicShakeY: 0,
    hallScale: 1 + (1 - settle) * 0.01,
    hallRotateDeg: 0,
    hallOpacity: 1,
    vortexRadiusRatio: 0.08 * (1 - settle),
    vortexSpinSpeed: 0.6 * (1 - settle),
    vortexAlpha: 0.25 * (1 - settle),
    flashAlpha: 0,
    shockwaveProgress: 1,
    titleAlpha: 0,
  };
}
