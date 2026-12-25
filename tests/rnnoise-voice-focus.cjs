'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function createRealWorkletProcessor(initialConfig) {
  globalThis.AudioWorkletProcessor = function () {};
  const { Rnnoise } = await import('../public/vendor/rnnoise/runtime.js');
  const wasmBytes = fs.readFileSync(
    path.resolve(__dirname, '../public/vendor/rnnoise/rnnoise.wasm'),
  );
  const wasmBinary = wasmBytes.buffer.slice(
    wasmBytes.byteOffset,
    wasmBytes.byteOffset + wasmBytes.byteLength,
  );
  const workletSource = fs
    .readFileSync(path.resolve(__dirname, '../public/vendor/rnnoise/worklet.js'), 'utf8')
    .replace(/^import\s+\{[^}]+\}\s+from\s+['"]\.\/runtime\.js['"];?\s*/m, '');

  let Processor;
  const posted = [];
  vm.runInNewContext(workletSource, {
    Rnnoise,
    Float32Array,
    Math,
    Number,
    sampleRate: 48000,
    AudioWorkletProcessor: class {
      constructor() {
        this.port = {
          onmessage: null,
          postMessage: (msg) => posted.push(msg),
        };
      }
    },
    registerProcessor(_name, ctor) {
      Processor = ctor;
    },
  });

  const proc = new Processor({ processorOptions: { wasmBinary } });
  for (let i = 0; i < 40 && !posted.some((m) => m?.type === 'ready'); i++) {
    await new Promise((r) => setTimeout(r, 5));
  }
  assert(
    posted.some((m) => m?.type === 'ready'),
    'RNNoise WASM processor must become ready',
  );
  if (initialConfig) {
    proc.port.onmessage({ data: { type: 'config', ...initialConfig } });
  }
  return { proc, posted };
}

function fillSpeechSegment(buf, startSec, endSec, amplitude, baseF0 = 150, dipRange = null) {
  const start = Math.floor(startSec * 48000);
  const end = Math.min(buf.length, Math.floor(endSec * 48000));
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = i / 48000;
    const f0 = baseF0 + 32 * Math.sin(2 * Math.PI * 3.1 * t) + 14 * Math.sin(2 * Math.PI * 7.3 * t);
    phase += f0 / 48000;
    if (phase >= 1) phase -= 1;
    const env = 0.62 + 0.38 * Math.sin(2 * Math.PI * 4.2 * t);
    const f1 = 520 + 220 * Math.sin(2 * Math.PI * 2.7 * t);
    const f2 = 1450 + 480 * Math.cos(2 * Math.PI * 3.4 * t);
    const pulse =
      Math.sin(2 * Math.PI * phase) +
      0.65 * Math.sin(4 * Math.PI * phase) +
      0.4 * Math.sin(6 * Math.PI * phase);
    const formants =
      0.5 * Math.sin(2 * Math.PI * f1 * t) * (1 - phase) +
      0.3 * Math.sin(2 * Math.PI * f2 * t) * (1 - phase);
    const dip = dipRange && t >= dipRange[0] && t < dipRange[1] ? dipRange[2] : 1.0;
    buf[i] += amplitude * dip * env * (0.55 * pulse + formants);
  }
}

function runSignal(proc, samples) {
  const out = new Float32Array(samples.length);
  const blockIn = new Float32Array(128);
  const blockOut = new Float32Array(128);
  for (let offset = 0; offset < samples.length; offset += 128) {
    blockIn.fill(0);
    const end = Math.min(samples.length, offset + 128);
    blockIn.set(samples.subarray(offset, end), 0);
    blockOut.fill(0);
    proc.process([[blockIn]], [[blockOut]]);
    out.set(blockOut.subarray(0, end - offset), offset);
  }
  return out;
}

function rmsRange(arr, startSec, endSec) {
  const start = Math.floor(startSec * 48000);
  const end = Math.min(arr.length, Math.floor(endSec * 48000));
  let sum = 0;
  for (let i = start; i < end; i++) {
    assert(Number.isFinite(arr[i]), `Non-finite sample at ${i}`);
    sum += arr[i] * arr[i];
  }
  return Math.sqrt(sum / Math.max(1, end - start));
}

test('automatic voice focus suppresses distant background speech after learning near-field voice while preserving primary speech and syllable holds', async () => {
  const { proc } = await createRealWorkletProcessor({ auto: true, sensitivity: 50 });
  const durationSec = 4.2;
  const total = Math.floor(durationSec * 48000);
  const input = new Float32Array(total);
  let seed = 918273;

  for (let i = 0; i < total; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    // Subtle room floor + 35 Hz desk rumble
    input[i] =
      ((seed / 4294967296) * 2 - 1) * 0.0008 + 0.015 * Math.sin((2 * Math.PI * 35 * i) / 48000);
  }
  // 0.3s..1.5s: Primary speaker close to mic (with a natural 120ms inter-syllable dip at 0.90..1.02s)
  fillSpeechSegment(input, 0.3, 1.5, 0.14, 150, [0.9, 1.02, 0.18]);
  // 2.2s..3.6s: Distant background person talking in the room (~19 dB quieter, different pitch)
  fillSpeechSegment(input, 2.2, 3.6, 0.014, 225);

  // Add a huge plosive spike (> 1.0) to verify soft/hard Int16 clamping safety
  input[Math.floor(0.5 * 48000)] = 3.5;
  input[Math.floor(0.5 * 48000) + 1] = -3.5;

  const output = runSignal(proc, input);
  const rumbleOut = rmsRange(output, 0.08, 0.25);
  const primaryVoiceIn = rmsRange(input, 0.45, 0.85);
  const primaryVoiceOut = rmsRange(output, 0.48, 0.88);
  const syllableDipOut = rmsRange(output, 0.93, 1.04);
  const bgVoiceIn = rmsRange(input, 2.35, 3.45);
  const bgVoiceOut = rmsRange(output, 2.38, 3.48);

  proc.port.onmessage({ data: 'destroy' });

  assert(rumbleOut < 0.002, `35 Hz rumble + room hiss must be suppressed, got ${rumbleOut}`);
  assert(
    primaryVoiceOut > primaryVoiceIn * 0.55,
    `primary speech must remain strong and natural (${primaryVoiceOut} vs ${primaryVoiceIn})`,
  );
  assert(
    syllableDipOut > 0.006,
    `short inter-syllable dip must stay open via hold instead of chopping to zero, got ${syllableDipOut}`,
  );
  assert(
    bgVoiceOut < bgVoiceIn * 0.22,
    `distant background speaker must be strongly attenuated by proximity gate (${bgVoiceOut} vs ${bgVoiceIn})`,
  );
});

test('manual voice gate sensitivity blocks background voice at high setting and allows quiet/whispered voice at low setting', async () => {
  const total = Math.floor(1.8 * 48000);
  const quietVoice = new Float32Array(total);
  fillSpeechSegment(quietVoice, 0.3, 1.5, 0.02, 185);

  const strict = await createRealWorkletProcessor({ auto: false, sensitivity: 88 });
  const strictOut = runSignal(strict.proc, quietVoice);
  strict.proc.port.onmessage({ data: 'destroy' });

  const sensitive = await createRealWorkletProcessor({ auto: false, sensitivity: 10 });
  const sensitiveOut = runSignal(sensitive.proc, quietVoice);
  sensitive.proc.port.onmessage({ data: 'destroy' });

  const quietInRms = rmsRange(quietVoice, 0.5, 1.4);
  const strictRms = rmsRange(strictOut, 0.5, 1.4);
  const sensitiveRms = rmsRange(sensitiveOut, 0.5, 1.4);

  assert(
    strictRms < quietInRms * 0.15,
    `high manual sensitivity (88%) must block quiet/distant speech (${strictRms} vs ${quietInRms})`,
  );
  assert(
    sensitiveRms > quietInRms * 0.5,
    `low manual sensitivity (10%) must allow quiet/whispered speech through (${sensitiveRms} vs ${quietInRms})`,
  );
  assert(
    sensitiveRms > strictRms * 8,
    `manual sensitivity must produce a clear difference (${sensitiveRms} vs ${strictRms})`,
  );
});
