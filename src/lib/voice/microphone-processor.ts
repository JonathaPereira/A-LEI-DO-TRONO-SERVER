import type { MicrophoneProcessor, NoiseFilter } from '../../types/voice';
import { enableNativeSuppression } from './audio-constraints.ts';

interface ProcessorOptions {
  enabled: boolean;
  nativeOnly: boolean;
  gain: number;
  signal: AbortSignal;
}
interface ProcessorDependencies {
  desktop?: boolean;
  getContext(): AudioContext | null;
  nativeSuppressionSupported(): boolean;
  createNoise(context: AudioContext, onFailure: () => void): Promise<NoiseFilter>;
  onModeChange(): void;
  onNativeUnavailable(processor: MicrophoneProcessor): void;
  warn?: (error: unknown) => void;
}

/** One graph per raw capture. The call's AudioContext is borrowed and never closed here. */
export async function createMicrophoneProcessor(
  rawStream: MediaStream,
  options: ProcessorOptions,
  {
    desktop = false,
    getContext,
    nativeSuppressionSupported,
    createNoise,
    onModeChange,
    onNativeUnavailable,
    warn = (error) => console.warn('[MicrophoneProcessor]', error),
  }: ProcessorDependencies,
): Promise<MicrophoneProcessor | null> {
  if (options.signal.aborted) return null;
  const ctx = getContext();
  if (!ctx) return null;
  if (ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
    return null;
  }
  const audioCtx: AudioContext = ctx;
  const rawAtUnity = desktop && (!options.enabled || options.nativeOnly);
  let currentGain = options.gain;
  let source: MediaStreamAudioSourceNode | null = null;
  let gain: GainNode | null = null;
  let limiter: DynamicsCompressorNode | null = null;
  let destination: MediaStreamAudioDestinationNode | null = null;
  let track: MediaStreamTrack | undefined;
  let denoiser: NoiseFilter | null = null,
    paused = false,
    stopped = false,
    fallbackPending: Promise<void> | null = null;
  const destroyed = new WeakSet<NoiseFilter>();
  function destroy(filter: NoiseFilter | null) {
    if (!filter || destroyed.has(filter)) return;
    destroyed.add(filter);
    try {
      filter.destroy();
    } catch (error) {
      warn(error);
    }
  }
  function releaseGraph() {
    const owned = [source, gain, limiter, destination];
    const ownedTrack = track;
    source = null;
    gain = null;
    limiter = null;
    destination = null;
    track = undefined;
    for (const node of owned) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        /* Nodes may already be disconnected. */
      }
    }
    ownedTrack?.stop();
  }
  function ensureGraph(connectSource = true): boolean {
    if (stopped || audioCtx.state !== 'running') return false;
    if (source && gain && limiter && destination) return true;
    try {
      source = audioCtx.createMediaStreamSource(rawStream);
      gain = audioCtx.createGain();
      limiter = audioCtx.createDynamicsCompressor();
      destination = audioCtx.createMediaStreamDestination();
      track = destination.stream.getAudioTracks()[0];
      gain.gain.value = currentGain / 100;
      limiter.threshold.value = -3;
      limiter.knee.value = 0;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.08;
      gain.connect(limiter);
      limiter.connect(destination);
      if (connectSource && !denoiser) source.connect(gain);
      return true;
    } catch (error) {
      releaseGraph();
      throw error;
    }
  }
  const processor: MicrophoneProcessor = {
    ctx,
    get track() {
      return track;
    },
    mode: 'gain-only',
    rawAtUnity,
    setGain(percent) {
      if (stopped) return;
      currentGain = percent;
      if (processor.rawAtUnity && percent === 100) {
        if (gain) gain.gain.setTargetAtTime(1, ctx.currentTime, 0.012);
        return;
      }
      if (!gain) {
        try {
          if (!ensureGraph(true)) return;
        } catch (error) {
          warn(error);
          return;
        }
      }
      gain?.gain.setTargetAtTime(percent / 100, ctx.currentTime, 0.012);
    },
    setPaused(value) {
      if (stopped) return;
      paused = !!value;
      denoiser?.setPaused?.(paused);
    },
    releaseGraph() {
      if (stopped || denoiser || !processor.rawAtUnity || currentGain !== 100) return;
      releaseGraph();
    },
    stop() {
      if (stopped) return;
      stopped = true;
      options.signal.removeEventListener('abort', processor.stop);
      destroy(denoiser);
      denoiser = null;
      releaseGraph();
    },
  };
  options.signal.addEventListener('abort', processor.stop, { once: true });
  async function nativeFallback() {
    if (stopped) return;
    try {
      source?.disconnect();
    } catch {
      /* Already detached by a failed worklet. */
    }
    destroy(denoiser);
    denoiser = null;
    if (source && gain) source.connect(gain);
    processor.rawAtUnity = desktop;
    processor.mode = 'unavailable';
    const native = await enableNativeSuppression(rawStream, nativeSuppressionSupported());
    if (stopped) return;
    processor.mode = native ? 'native' : 'unavailable';
    onModeChange();
    if (!native) onNativeUnavailable(processor);
  }
  function fallback() {
    if (!fallbackPending)
      fallbackPending = nativeFallback().finally(() => {
        fallbackPending = null;
      });
    return fallbackPending;
  }
  try {
    if (!options.enabled) {
      if (!rawAtUnity || currentGain !== 100) ensureGraph(true);
      return processor;
    }
    if (options.nativeOnly) {
      // Native capture suppression must not be stacked with an expander: doing
      // so gated quiet syllables in the desktop's default microphone mode.
      processor.nativeSuppression =
        rawStream.getAudioTracks()[0]?.getSettings().noiseSuppression === true;
      processor.mode = processor.nativeSuppression ? 'native' : 'unavailable';
      if (!rawAtUnity || currentGain !== 100) ensureGraph(true);
      return processor;
    }
    ensureGraph(false);
    try {
      let failed = false;
      let failure: Promise<void> | null = null;
      const filter = await createNoise(ctx, () => {
        if (failed) return;
        failed = true;
        failure = fallback();
        void failure.catch(warn);
      });
      if (stopped) {
        destroy(filter);
        return null;
      }
      if (failed) {
        destroy(filter);
        await failure;
        return stopped ? null : processor;
      }
      denoiser = filter;
      if (paused) filter.setPaused?.(true);
      source!.connect(filter.node);
      filter.node.connect(gain!);
      processor.mode = 'rnnoise';
    } catch (error) {
      if (stopped) return null;
      warn(error);
      await fallback();
    }
    return stopped ? null : processor;
  } catch (error) {
    processor.stop();
    throw error;
  }
}
