'use strict';

const PROTOCOL_VERSION = '1.0.0';

const ALLOWED_EVENTS = new Set([
  'ready',
  'started',
  'stats',
  'sdp_offer',
  'ice_candidate',
  'webrtc_state',
  'error',
  'stopped',
]);

const ALLOWED_CODECS = new Set(['h264']);

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampEven(value, min, max, fallback) {
  const clamped = clampInt(value, min, max, fallback);
  return clamped % 2 === 0 ? clamped : Math.max(min, clamped - 1);
}

function normalizeStartCommand(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Comando start inválido.');
  }
  const target = input.target;
  if (
    !target ||
    typeof target !== 'object' ||
    (target.kind !== 'monitor' && target.kind !== 'window') ||
    typeof target.id !== 'string' ||
    !target.id.trim()
  ) {
    throw new Error('Campo target inválido para captura nativa.');
  }
  const codec =
    typeof input.codec === 'string' && ALLOWED_CODECS.has(input.codec.toLowerCase())
      ? input.codec.toLowerCase()
      : 'h264';

  const iceServers = Array.isArray(input.iceServers)
    ? input.iceServers
        .filter(
          (s) =>
            s && typeof s === 'object' && (typeof s.urls === 'string' || Array.isArray(s.urls)),
        )
        .slice(0, 8)
        .map((s) => {
          const urls = (Array.isArray(s.urls) ? s.urls : [s.urls])
            .filter((u) => typeof u === 'string' && u.trim())
            .slice(0, 4);
          const entry = { urls };
          if (typeof s.username === 'string' && s.username) entry.username = s.username;
          if (typeof s.credential === 'string' && s.credential) entry.credential = s.credential;
          return entry;
        })
        .filter((s) => s.urls.length > 0)
    : [];

  return {
    cmd: 'start',
    target: { kind: target.kind, id: target.id.trim() },
    width: clampEven(input.width, 320, 3840, 1920),
    height: clampEven(input.height, 180, 2160, 1080),
    fps: clampInt(input.fps, 10, 120, 60),
    bitrateBps: clampInt(input.bitrateBps, 250_000, 25_000_000, 8_000_000),
    codec,
    ...(iceServers.length ? { iceServers } : {}),
  };
}

function encodeCommand(command) {
  if (!command || typeof command !== 'object' || typeof command.cmd !== 'string') {
    throw new Error('Comando inválido.');
  }
  let normalized;
  switch (command.cmd) {
    case 'probe':
    case 'keyframe':
    case 'stop':
      normalized = { cmd: command.cmd };
      break;
    case 'start':
      normalized = normalizeStartCommand(command);
      break;
    case 'bitrate': {
      const bps = Number(command.bitrateBps);
      if (!Number.isFinite(bps) || bps < 100_000) {
        throw new Error('Bitrate inválido para o transmissor nativo.');
      }
      normalized = {
        cmd: 'bitrate',
        bitrateBps: clampInt(bps, 250_000, 25_000_000, 8_000_000),
      };
      break;
    }
    case 'sdp_answer':
      if (typeof command.sdp !== 'string' || !command.sdp.trim()) {
        throw new Error('SDP answer inválido.');
      }
      normalized = { cmd: 'sdp_answer', sdp: command.sdp };
      break;
    case 'ice_candidate':
      if (typeof command.candidate !== 'string') {
        throw new Error('ICE candidate inválido.');
      }
      normalized = {
        cmd: 'ice_candidate',
        candidate: command.candidate,
        mid: typeof command.mid === 'string' ? command.mid : '0',
      };
      break;
    default:
      throw new Error(`Comando desconhecido para o transmissor nativo: ${command.cmd}`);
  }
  return `${JSON.stringify(normalized)}\n`;
}

function parseEventLine(line) {
  if (typeof line !== 'string' || !line.trim()) {
    return { ok: false, error: 'empty' };
  }
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (!parsed || typeof parsed !== 'object' || !ALLOWED_EVENTS.has(parsed.event)) {
    return { ok: false, error: 'unknown_event' };
  }
  return { ok: true, value: parsed };
}

function createLineSplitter(onLine) {
  let buffer = '';
  return (chunk) => {
    buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let newlineIndex = buffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex).replace(/\r$/, '').trim();
      buffer = buffer.slice(newlineIndex + 1);
      if (line) onLine(line);
      newlineIndex = buffer.indexOf('\n');
    }
  };
}

module.exports = {
  PROTOCOL_VERSION,
  normalizeStartCommand,
  encodeCommand,
  parseEventLine,
  createLineSplitter,
};
