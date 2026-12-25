import type { MicrophoneCapture, MicrophoneMonitor } from '../../types/voice';
import type { Microphone } from './microphone';

export interface MicTestSnapshot {
  readonly active: boolean;
  readonly loading: boolean;
  readonly level: number;
  readonly error: string;
}

interface AudioGainGraph {
  readonly ctx: AudioContext;
  readonly gain: GainNode;
  close(): void;
}

interface MicTestOptions {
  call(): { readonly joined: boolean };
  microphone: Pick<Microphone, 'getSnapshot' | 'subscribe' | 'acquire' | 'refresh' | 'stop'>;
  controls: {
    getSnapshot(): { readonly microphoneVolume: number };
    setMicTestActive(active: boolean): void;
  };
  playback: {
    getSnapshot(): { readonly output: string; readonly volume: number };
  };
  getContext(): AudioContext | null;
  unlockAudio(): void;
  createAudio(): HTMLAudioElement;
  createStream(track: MediaStreamTrack): MediaStream;
  createAudioGain?(ctx: AudioContext, stream: MediaStream, volume: number): AudioGainGraph;
  requestFrame?: (callback: () => void) => number;
  cancelFrame?: (id: number) => void;
  onStatus?: (message: string, kind?: 'ok' | 'warn' | 'error') => void;
  onChange?: () => void;
  warn?: (error: unknown) => void;
}

type SinkAudioElement = HTMLAudioElement & {
  setSinkId?(id: string): Promise<void>;
};

const DEFAULT_SNAPSHOT: MicTestSnapshot = Object.freeze({
  active: false,
  loading: false,
  level: 0,
  error: '',
});

function formatMicTestError(error: unknown): string {
  const { name, message } = (error ?? {}) as { name?: string; message?: string };
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Permita o acesso ao microfone nas configurações do navegador para testar.';
  if (name === 'NotFoundError')
    return 'Nenhum microfone encontrado. Conecte um microfone e tente novamente.';
  if (name === 'NotReadableError' || name === 'AbortError')
    return 'O microfone está ocupado ou não respondeu. Feche outros apps que o estejam usando.';
  return message || 'Não foi possível iniciar o teste de microfone.';
}

/** Owns live microphone loopback playback and real-time VU metering.
 * Raw/processed microphone tracks remain owned by `createMicrophone`; this module
 * only consumes an isolated monitor stream (or a cloned track it owns) and never
 * stops borrowed tracks.
 */
export function createMicTest(options: MicTestOptions) {
  const listeners = new Set<() => void>();
  const warn = options.warn ?? ((error: unknown) => console.warn('[MicTest]', error));
  const requestFrame =
    options.requestFrame ??
    ((cb: () => void) =>
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(cb)
        : (setTimeout(cb, 33) as unknown as number));
  const cancelFrame =
    options.cancelFrame ??
    ((id: number) => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
      else clearTimeout(id);
    });

  let snapshot: MicTestSnapshot = DEFAULT_SNAPSHOT;
  let revision = 0;
  let sinkRevision = 0;
  let disposed = false;

  let monitor: MicrophoneMonitor | null = null;
  let fallbackClonedTrack: MediaStreamTrack | null = null;
  let audio: SinkAudioElement | null = null;
  let gainGraph: AudioGainGraph | null = null;
  let analyserSource: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let analyserData: Uint8Array<ArrayBuffer> | null = null;
  let frameId: number | null = null;
  let attachedCapture: MicrophoneCapture | null = null;

  function emit() {
    options.onChange?.();
    for (const listener of listeners) {
      try {
        listener();
      } catch (error) {
        warn(error);
      }
    }
  }

  function update(patch: Partial<MicTestSnapshot>) {
    if (disposed) return;
    const next: MicTestSnapshot = Object.freeze({ ...snapshot, ...patch });
    if (
      next.active === snapshot.active &&
      next.loading === snapshot.loading &&
      next.level === snapshot.level &&
      next.error === snapshot.error
    )
      return;
    snapshot = next;
    emit();
  }

  function closeGainGraph() {
    if (!gainGraph) return;
    const owned = gainGraph;
    gainGraph = null;
    try {
      owned.close();
    } catch (error) {
      warn(error);
    }
  }

  function detachLoopback() {
    sinkRevision++;
    if (frameId !== null) {
      cancelFrame(frameId);
      frameId = null;
    }
    if (analyserSource) {
      try {
        analyserSource.disconnect();
      } catch {}
      analyserSource = null;
    }
    if (analyser) {
      try {
        analyser.disconnect();
      } catch {}
      analyser = null;
    }
    analyserData = null;
    closeGainGraph();
    if (audio) {
      try {
        audio.pause();
      } catch {}
      audio.srcObject = null;
      try {
        audio.remove();
      } catch {}
      audio = null;
    }
    if (monitor) {
      try {
        monitor.stop();
      } catch (error) {
        warn(error);
      }
      monitor = null;
    }
    fallbackClonedTrack = null;
    attachedCapture = null;
  }

  function syncOutput() {
    if (!audio || !monitor) return;
    const { output, volume } = options.playback.getSnapshot();
    const gain = Math.max(0, volume / 100);

    if (typeof audio.setSinkId === 'function' && audio.sinkId !== output) {
      const targetAudio = audio;
      const rev = ++sinkRevision;
      void audio.setSinkId(output).catch((error) => {
        if (audio === targetAudio && rev === sinkRevision) warn(error);
      });
    }

    if (gain <= 1) {
      closeGainGraph();
      audio.muted = gain === 0;
      audio.volume = Math.min(1, gain);
      return;
    }

    const ctx = options.getContext();
    const ctxSink = ctx as (AudioContext & { sinkId?: string; setSinkId?: unknown }) | null;
    const ctxOutputMatches =
      !!ctx &&
      ctx.state === 'running' &&
      (typeof ctxSink?.setSinkId === 'function' ? ctxSink.sinkId === output : !output);

    if (options.createAudioGain && ctx && ctxOutputMatches) {
      if (!gainGraph || gainGraph.ctx !== ctx) {
        closeGainGraph();
        try {
          gainGraph = options.createAudioGain(ctx, monitor.stream, gain);
        } catch (error) {
          warn(error);
        }
      }
      if (gainGraph) {
        gainGraph.gain.gain.setTargetAtTime(gain, gainGraph.ctx.currentTime, 0.012);
        audio.muted = true;
        audio.volume = 1;
        return;
      }
    }

    closeGainGraph();
    audio.muted = false;
    audio.volume = 1;
  }

  function pollLevel() {
    frameId = null;
    if (disposed || !snapshot.active || !analyser || !analyserData) return;
    let level = 0;
    if (options.controls.getSnapshot().microphoneVolume > 0) {
      analyser.getByteTimeDomainData(analyserData);
      let sum = 0;
      for (let i = 0; i < analyserData.length; i++) {
        const sample = (analyserData[i] - 128) / 128;
        sum += sample * sample;
      }
      const rms = Math.sqrt(sum / analyserData.length);
      level = Math.min(100, Math.round(Math.min(1, rms * 3.2) * 100));
    }
    update({ level });
    if (!disposed && snapshot.active && analyser) {
      frameId = requestFrame(pollLevel);
    }
  }

  function createMonitorHandle(capture: MicrophoneCapture): MicrophoneMonitor | null {
    const procMonitor = capture.processor?.createMonitor?.();
    if (procMonitor) return procMonitor;
    const rawTrack = capture.rawStream.getAudioTracks()[0];
    if (!rawTrack || rawTrack.readyState !== 'live') return null;
    if (typeof rawTrack.clone === 'function') {
      const cloned = rawTrack.clone();
      cloned.enabled = options.controls.getSnapshot().microphoneVolume > 0;
      fallbackClonedTrack = cloned;
      return {
        stream: options.createStream(cloned),
        stop() {
          try {
            cloned.stop();
          } catch {}
        },
      };
    }
    return {
      stream: options.createStream(rawTrack),
      stop() {},
    };
  }

  function attachLoopback(capture: MicrophoneCapture) {
    if (disposed || !snapshot.active) return;
    if (attachedCapture === capture && monitor) {
      if (fallbackClonedTrack) {
        fallbackClonedTrack.enabled = options.controls.getSnapshot().microphoneVolume > 0;
      }
      syncOutput();
      return;
    }
    detachLoopback();
    const handle = createMonitorHandle(capture);
    if (!handle) return;
    monitor = handle;
    attachedCapture = capture;

    const el = options.createAudio() as SinkAudioElement;
    el.srcObject = handle.stream;
    audio = el;
    syncOutput();
    try {
      const playPromise = el.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch((error) => {
          if (audio === el) warn(error);
        });
      }
    } catch (error) {
      warn(error);
    }

    const ctx = capture.processor?.ctx ?? options.getContext();
    if (
      ctx &&
      typeof ctx.createMediaStreamSource === 'function' &&
      typeof ctx.createAnalyser === 'function'
    ) {
      try {
        const src = ctx.createMediaStreamSource(handle.stream);
        const node = ctx.createAnalyser();
        node.fftSize = 256;
        node.smoothingTimeConstant = 0.5;
        src.connect(node);
        analyserSource = src;
        analyser = node;
        analyserData = new Uint8Array(new ArrayBuffer(node.fftSize));
        frameId = requestFrame(pollLevel);
      } catch (error) {
        warn(error);
      }
    }
  }

  const unsubscribeMic = options.microphone.subscribe(() => {
    if (disposed || !snapshot.active) return;
    const capture = options.microphone.getSnapshot().capture;
    if (capture) attachLoopback(capture);
    else {
      detachLoopback();
      update({ level: 0 });
    }
  });

  async function start(): Promise<boolean> {
    if (disposed) return false;
    if (snapshot.active) return true;
    const req = ++revision;
    options.unlockAudio();
    update({ active: true, loading: true, level: 0, error: '' });
    options.controls.setMicTestActive(true);
    try {
      const existing = options.microphone.getSnapshot().capture;
      if (!existing) {
        await options.microphone.acquire();
      } else {
        await options.microphone.refresh();
      }
      if (disposed || req !== revision || !snapshot.active) {
        if (!options.call().joined) options.microphone.stop();
        return false;
      }
      const capture = options.microphone.getSnapshot().capture;
      if (!capture) throw new Error('Nenhuma trilha de microfone foi recebida.');
      attachLoopback(capture);
      update({ loading: false });
      return true;
    } catch (error) {
      if (disposed || req !== revision) return false;
      const message = formatMicTestError(error);
      detachLoopback();
      options.controls.setMicTestActive(false);
      if (!options.call().joined) options.microphone.stop();
      update({ active: false, loading: false, level: 0, error: message });
      options.onStatus?.(message, 'error');
      return false;
    }
  }

  function stop() {
    if (!snapshot.active && !snapshot.loading && !monitor && !audio) return;
    revision++;
    detachLoopback();
    update({ active: false, loading: false, level: 0, error: '' });
    options.controls.setMicTestActive(false);
    if (!options.call().joined) {
      options.microphone.stop();
    } else {
      void options.microphone.refresh().catch(warn);
    }
  }

  function toggle(): Promise<boolean> {
    if (snapshot.active) {
      stop();
      return Promise.resolve(false);
    }
    return start();
  }

  function dispose() {
    if (disposed) return;
    stop();
    disposed = true;
    unsubscribeMic();
    listeners.clear();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    stop,
    toggle,
    syncOutput,
    dispose,
  };
}

export type MicTestController = ReturnType<typeof createMicTest>;
