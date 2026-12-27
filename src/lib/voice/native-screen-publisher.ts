export interface NativeScreenTarget {
  kind: 'monitor' | 'window';
  id: string;
}

export interface NativeScreenProbeResult {
  available: boolean;
  d3d11: boolean;
  wgc: boolean;
  encoders: string[];
}

export interface NativeScreenStats {
  encoder: string;
  hardware: boolean;
  width: number;
  height: number;
  fps: number;
  encodeMs: number;
  bitrateBps: number;
  framesEncoded: number;
  droppedFrames: number;
  keyFrames: number;
  state: string;
}

export type NativeScreenEvent =
  | { event: 'ready'; d3d11?: boolean; wgc?: boolean; encoders?: string[] }
  | {
      event: 'started';
      encoder: string;
      hardware: boolean;
      width: number;
      height: number;
      fps: number;
    }
  | { event: 'sdp_offer'; sdp: string }
  | { event: 'webrtc_state'; state: string }
  | {
      event: 'stats';
      fps: number;
      encodeMs: number;
      bitrateBps: number;
      framesEncoded: number;
      droppedFrames: number;
      keyFrames: number;
    }
  | { event: 'error'; code: string; message: string; fatal?: boolean }
  | { event: 'stopped'; reason?: string };

export interface NativeScreenPublisherBridge {
  probe(): Promise<NativeScreenProbeResult>;
  start(options: {
    target: NativeScreenTarget;
    width: number;
    height: number;
    fps: number;
    bitrateBps: number;
    codec?: 'h264';
    iceServers?: RTCIceServer[];
  }): Promise<{ ok: boolean; error?: string }>;
  setAnswer(sdp: string): Promise<{ ok: boolean; error?: string }>;
  setBitrate(bitrateBps: number): Promise<{ ok: boolean; error?: string }>;
  requestKeyFrame(): Promise<{ ok: boolean; error?: string }>;
  stop(): Promise<{ ok: boolean; error?: string }>;
  onEvent(listener: (event: NativeScreenEvent) => void): () => void;
}

export interface NativeScreenPublishOptions {
  target: NativeScreenTarget;
  width: number;
  height: number;
  fps: number;
  bitrateBps: number;
  quality: string;
  iceServers?: RTCIceServer[];
  offerTimeoutMs?: number;
}

export interface NativeScreenControllerOptions {
  bridge: NativeScreenPublisherBridge;
  requestSfu: (
    action: string,
    payload: Record<string, unknown>,
  ) => Promise<{
    sessionId?: string;
    sessionDescription?: { type?: string; sdp?: string };
  }>;
  onStats?: (stats: NativeScreenStats | null) => void;
  onStateChange?: (state: string) => void;
  onFatalError?: (reason: string) => void;
}

let lastCaptureTarget: NativeScreenTarget = { kind: 'monitor', id: 'primary' };
let activeNativeStats: NativeScreenStats | null = null;

export function parseDesktopCaptureTarget(source: string | null | undefined): NativeScreenTarget {
  if (typeof source === 'string') {
    const trimmed = source.trim();
    const winMatch = /^window:(\d+):\d+$/.exec(trimmed);
    if (winMatch) return { kind: 'window', id: winMatch[1] };
    const screenMatch = /^screen:(\d+):\d+$/.exec(trimmed);
    if (screenMatch && screenMatch[1] !== '0') {
      return { kind: 'monitor', id: screenMatch[1] };
    }
  }
  return { kind: 'monitor', id: 'primary' };
}

export function rememberDesktopCaptureTarget(source: string | null | undefined): void {
  lastCaptureTarget = parseDesktopCaptureTarget(source);
}

export function getLastDesktopCaptureTarget(): NativeScreenTarget {
  return { ...lastCaptureTarget };
}

export function getActiveNativeScreenStats(): NativeScreenStats | null {
  return activeNativeStats ? { ...activeNativeStats } : null;
}

export function getDesktopScreenPublisherBridge(): NativeScreenPublisherBridge | null {
  if (typeof window === 'undefined') return null;
  const desktop = (window as { TronoDesktop?: { screenPublisher?: NativeScreenPublisherBridge } })
    .TronoDesktop;
  return desktop?.screenPublisher ?? null;
}

export function createNativeScreenPublisher(options: NativeScreenControllerOptions) {
  const { bridge, requestSfu, onStats, onStateChange, onFatalError } = options;
  let generation = 0;
  let activeSessionId: string | null = null;
  let unsubscribe: (() => void) | null = null;
  let cachedProbe: NativeScreenProbeResult | null = null;
  let currentStats: NativeScreenStats | null = null;

  const emitStats = (next: NativeScreenStats | null) => {
    currentStats = next;
    activeNativeStats = next ? { ...next } : null;
    onStats?.(next ? { ...next } : null);
  };

  const clearListeners = () => {
    if (unsubscribe) {
      try {
        unsubscribe();
      } catch {}
      unsubscribe = null;
    }
  };

  async function probe(): Promise<NativeScreenProbeResult> {
    if (cachedProbe) return cachedProbe;
    try {
      cachedProbe = await bridge.probe();
    } catch {
      cachedProbe = { available: false, d3d11: false, wgc: false, encoders: [] };
    }
    return cachedProbe;
  }

  async function stop(): Promise<void> {
    generation += 1;
    clearListeners();
    const sessionId = activeSessionId;
    activeSessionId = null;
    emitStats(null);
    await bridge.stop().catch(() => {});
    if (sessionId) {
      await requestSfu('close-publication', { sessionId }).catch(() => {});
    }
  }

  async function publish(
    params: NativeScreenPublishOptions,
  ): Promise<{ ok: true; sessionId: string } | { ok: false; reason: string }> {
    await stop();
    const myGen = ++generation;
    const timeoutMs = params.offerTimeoutMs ?? 10000;

    let resolveOffer: ((sdp: string) => void) | null = null;
    let rejectOffer: ((err: Error) => void) | null = null;
    const offerPromise = new Promise<string>((resolve, reject) => {
      resolveOffer = resolve;
      rejectOffer = reject;
    });
    const offerTimer = setTimeout(() => {
      rejectOffer?.(new Error('Tempo esgotado aguardando SDP do transmissor nativo.'));
    }, timeoutMs);

    emitStats({
      encoder: 'MN-Screen-Publisher',
      hardware: true,
      width: params.width,
      height: params.height,
      fps: 0,
      encodeMs: 0,
      bitrateBps: 0,
      framesEncoded: 0,
      droppedFrames: 0,
      keyFrames: 0,
      state: 'starting',
    });

    unsubscribe = bridge.onEvent((ev) => {
      if (myGen !== generation) return;
      if (ev.event === 'started' && currentStats) {
        emitStats({
          ...currentStats,
          encoder: ev.encoder,
          hardware: ev.hardware,
          width: ev.width,
          height: ev.height,
        });
      } else if (ev.event === 'sdp_offer') {
        clearTimeout(offerTimer);
        resolveOffer?.(ev.sdp);
      } else if (ev.event === 'webrtc_state') {
        if (currentStats) {
          emitStats({ ...currentStats, state: ev.state });
        }
        onStateChange?.(ev.state);
        if (ev.state === 'connected' && activeSessionId) {
          void requestSfu('publication-ready', { sessionId: activeSessionId }).catch(() => {});
        } else if (ev.state === 'failed') {
          onFatalError?.('Falha de conexão WebRTC no transmissor nativo.');
        }
      } else if (ev.event === 'stats' && currentStats) {
        emitStats({
          ...currentStats,
          fps: ev.fps,
          encodeMs: ev.encodeMs,
          bitrateBps: ev.bitrateBps,
          framesEncoded: ev.framesEncoded,
          droppedFrames: ev.droppedFrames,
          keyFrames: ev.keyFrames,
        });
      } else if (ev.event === 'error') {
        clearTimeout(offerTimer);
        rejectOffer?.(new Error(ev.message || ev.code));
        if (ev.fatal) onFatalError?.(ev.message || ev.code);
      } else if (ev.event === 'stopped') {
        clearTimeout(offerTimer);
        rejectOffer?.(new Error(ev.reason || 'stopped'));
      }
    });

    try {
      const started = await bridge.start({
        target: params.target,
        width: params.width,
        height: params.height,
        fps: params.fps,
        bitrateBps: params.bitrateBps,
        codec: 'h264',
        iceServers: params.iceServers,
      });
      if (!started.ok) {
        throw new Error(started.error || 'Falha ao iniciar MN-Screen-Publisher.');
      }

      const offerSdp = await offerPromise;
      if (myGen !== generation) {
        return { ok: false, reason: 'superseded' };
      }

      const response = await requestSfu('publish-track', {
        kind: 'screen',
        quality: params.quality,
        mid: '0',
        sessionDescription: { type: 'offer', sdp: offerSdp },
      });

      if (myGen !== generation) {
        if (response?.sessionId) {
          await requestSfu('close-publication', { sessionId: response.sessionId }).catch(() => {});
        }
        return { ok: false, reason: 'superseded' };
      }

      const answerSdp = response?.sessionDescription?.sdp;
      const sessionId = response?.sessionId;
      if (!sessionId || !answerSdp) {
        throw new Error('Resposta SDP inválida do SFU para o transmissor nativo.');
      }
      activeSessionId = sessionId;

      const applied = await bridge.setAnswer(answerSdp);
      if (!applied.ok) {
        throw new Error(applied.error || 'Falha ao aplicar SDP answer no transmissor nativo.');
      }

      return { ok: true, sessionId };
    } catch (err) {
      clearTimeout(offerTimer);
      await stop();
      const reason = err instanceof Error ? err.message : String(err);
      return { ok: false, reason };
    }
  }

  return {
    probe,
    publish,
    stop,
    setBitrate: (bitrateBps: number) => bridge.setBitrate(bitrateBps),
    requestKeyFrame: () => bridge.requestKeyFrame(),
    getStats: () => (currentStats ? { ...currentStats } : null),
    getSessionId: () => activeSessionId,
  };
}
