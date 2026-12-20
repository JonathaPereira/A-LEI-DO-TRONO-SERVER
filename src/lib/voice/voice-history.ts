import type { MediaTelemetry } from '../../types/voice-diagnostics';

const events = [
  'joined',
  'left',
  'sample',
  'degraded',
  'reconnecting',
  'disconnected',
  'sfu-publish',
  'sfu-receive',
  'stalled',
  'sfu-ready',
] as const;
type Event = (typeof events)[number];
function metric(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(0, value) * 10) / 10
    : null;
}
// Rebuild every entry before export, even for locally modified storage.
function sanitize(row: Record<string, unknown>) {
  return {
    at: metric(row.at),
    event: events.find((e) => e === row.event) ?? 'sample',
    mode: row.mode === 'sfu' ? 'sfu' : row.mode === 'p2p' ? 'p2p' : 'pending',
    turn: row.turn === true,
    relay: row.relay === true,
    loss: metric(row.loss),
    jitterMs: metric(row.jitterMs),
    rttMs: metric(row.rttMs),
  };
}
type Entry = ReturnType<typeof sanitize>;
export function createVoiceHistory(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  account: () => string | undefined | null,
) {
  let entries: Entry[] = [],
    key: string | undefined,
    last = -Infinity,
    degraded = false;
  function load() {
    const id = account(),
      next = id ? 'mnVoiceHistory:v1:' + id : '';
    if (next === key) return;
    key = next;
    entries = [];
    last = -Infinity;
    degraded = false;
    if (!key) return;
    try {
      const rows = JSON.parse(storage.getItem(key) ?? '[]');
      if (Array.isArray(rows))
        entries = rows
          .slice(-120)
          .filter((r) => r && typeof r === 'object')
          .map(sanitize);
    } catch {
      /* Use memory if local storage is unavailable. */
    }
  }
  return {
    read() {
      load();
      return entries.slice();
    },
    record(
      event: Event,
      mode: string,
      turn: boolean,
      t?: Partial<MediaTelemetry>,
      at = Date.now(),
    ) {
      load();
      if (event === 'sample') {
        const bad =
          (t?.audioLossPct ?? 0) >= 5 || (t?.audioJitterMs ?? 0) >= 70 || (t?.rttMs ?? 0) >= 350;
        if (bad === degraded && at - last < (bad ? 15000 : 60000)) return;
        if (bad) event = 'degraded';
        last = at;
        degraded = bad;
      } else if (event === 'joined') last = -Infinity;
      else if (event === 'sfu-ready') {
        const prev = entries[entries.length - 1];
        if (
          prev?.event === 'sfu-ready' &&
          prev.at !== null &&
          at - prev.at >= 0 &&
          at - prev.at < 5000
        )
          return;
      }
      entries.push(
        sanitize({
          at,
          event,
          mode,
          turn,
          relay: t?.iceRoute === 'TURN relay',
          loss: t?.audioLossPct,
          jitterMs: t?.audioJitterMs,
          rttMs: t?.rttMs,
        }),
      );
      if (entries.length > 120) entries.shift();
      try {
        if (key) storage.setItem(key, JSON.stringify(entries));
      } catch {
        /* Keep the bounded session copy. */
      }
    },
  };
}
