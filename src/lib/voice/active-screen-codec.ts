import type { ScreenCodec } from '../../types/voice-quality';
import type { NativeScreenStats } from './native-screen-publisher';
import type { VideoStreamHealth } from '../../types/voice-diagnostics';

export type ActiveScreenCodecTone = 'native' | 'hardware' | 'software' | 'fallback' | 'pending';

export interface ActiveScreenCodecInfo {
  readonly label: string;
  readonly detail: string;
  readonly tone: ActiveScreenCodecTone;
  readonly codec: string;
  readonly hardware: boolean | null;
  readonly native: boolean;
  readonly fallback: boolean;
}

export interface ActiveScreenCodecInput {
  sharing: boolean;
  requestedCodec: ScreenCodec;
  nativeStats: NativeScreenStats | null;
  nativeFallbackReason: string | null;
  localTrackId: string | null;
  streams?: readonly Readonly<VideoStreamHealth>[] | null;
}

function formatMimeCodec(mime: string | null | undefined): string {
  if (!mime) return '';
  const cleaned = mime
    .replace(/^video\//i, '')
    .trim()
    .toUpperCase();
  if (cleaned === 'H264') return 'H.264';
  if (cleaned === 'H265' || cleaned === 'HEVC') return 'HEVC';
  return cleaned;
}

function pickOutboundScreenStream(
  streams: readonly Readonly<VideoStreamHealth>[] | null | undefined,
  localTrackId: string | null,
): Readonly<VideoStreamHealth> | null {
  if (!streams?.length) return null;
  const outbound = streams.filter((s) => s.direction === 'outbound');
  if (!outbound.length) return null;
  const matched =
    outbound.filter(
      (s) =>
        (localTrackId && s.trackId === localTrackId) ||
        s.pcKey === 'sfu-pub:screen' ||
        s.pcKey.endsWith(':screen'),
    ) || [];
  const candidates = matched.length ? matched : outbound.length === 1 ? outbound : [];
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => (b.bitrateBps ?? 0) - (a.bitrateBps ?? 0))[0] ?? null;
}

function formatMetricsSummary(parts: Array<string | null | undefined>): string {
  return parts.filter((part): part is string => !!part && part.trim().length > 0).join(' · ');
}

/** Resolves the real active screen-share codec from live native publisher or WebRTC telemetry. */
export function resolveActiveScreenCodec(
  input: ActiveScreenCodecInput,
): Readonly<ActiveScreenCodecInfo> | null {
  if (!input.sharing) return null;

  if (input.nativeStats) {
    const s = input.nativeStats;
    const starting = s.state === 'starting' && s.framesEncoded === 0;
    const bitrateMbps = s.bitrateBps > 0 ? `${(s.bitrateBps / 1_000_000).toFixed(1)} Mbps` : null;
    const fpsText = s.fps > 0 ? `${Math.round(s.fps)} FPS` : null;
    const encodeText = s.encodeMs > 0 ? `${s.encodeMs.toFixed(1)} ms` : null;
    const dims = s.width > 0 && s.height > 0 ? `${s.width}×${s.height}` : null;
    return Object.freeze({
      label: starting ? 'Nativo GPU · iniciando' : 'Nativo GPU · H.264',
      detail: formatMetricsSummary([
        s.encoder || 'MN-Screen-Publisher',
        dims,
        fpsText,
        encodeText,
        bitrateMbps,
      ]),
      tone: starting ? 'pending' : 'native',
      codec: 'H.264',
      hardware: s.hardware,
      native: true,
      fallback: false,
    });
  }

  const fallback = input.requestedCodec === 'native-h264';
  const fallbackPrefix =
    fallback && input.nativeFallbackReason
      ? `Fallback do Nativo GPU (${input.nativeFallbackReason})`
      : fallback
        ? 'Fallback WebRTC do Nativo GPU'
        : null;

  const stream = pickOutboundScreenStream(input.streams, input.localTrackId);
  const codec = formatMimeCodec(stream?.codec);
  if (stream && codec) {
    const hwTag =
      stream.hardwareAccelerated === true
        ? 'GPU'
        : stream.hardwareAccelerated === false
          ? 'CPU'
          : '';
    const baseLabel = hwTag ? `${codec} · ${hwTag}` : codec;
    const label = fallback ? `${baseLabel} · fallback` : baseLabel;
    const dims = stream.width > 0 && stream.height > 0 ? `${stream.width}×${stream.height}` : null;
    const fpsText = stream.fps !== null && stream.fps > 0 ? `${Math.round(stream.fps)} FPS` : null;
    const encodeText =
      stream.encodeMs !== null && stream.encodeMs > 0 ? `${stream.encodeMs.toFixed(1)} ms` : null;
    const bitrateMbps =
      stream.bitrateBps !== null && stream.bitrateBps > 0
        ? `${(stream.bitrateBps / 1_000_000).toFixed(1)} Mbps`
        : null;
    return Object.freeze({
      label,
      detail: formatMetricsSummary([
        fallbackPrefix,
        stream.implementation || `WebRTC ${codec}`,
        dims,
        fpsText,
        encodeText,
        bitrateMbps,
      ]),
      tone: fallback ? 'fallback' : stream.hardwareAccelerated === true ? 'hardware' : 'software',
      codec,
      hardware: stream.hardwareAccelerated ?? null,
      native: false,
      fallback,
    });
  }

  if (fallback && input.nativeFallbackReason) {
    return Object.freeze({
      label: 'WebRTC · fallback',
      detail: fallbackPrefix || input.nativeFallbackReason,
      tone: 'fallback',
      codec: 'WebRTC',
      hardware: null,
      native: false,
      fallback: true,
    });
  }

  return Object.freeze({
    label:
      input.requestedCodec === 'native-h264' ? 'Nativo GPU · conectando' : 'Codec · negociando',
    detail:
      input.requestedCodec === 'native-h264'
        ? 'Inicializando codificador H.264 nativo na GPU…'
        : 'Aguardando primeira amostra de telemetria da transmissão…',
    tone: 'pending',
    codec: '',
    hardware: null,
    native: false,
    fallback: false,
  });
}

export function activeScreenCodecSignature(info: Readonly<ActiveScreenCodecInfo> | null): string {
  if (!info) return '';
  return `${info.tone}|${info.label}|${info.detail}`;
}
