interface MasterLimiter {
  readonly node: DynamicsCompressorNode;
  count: number;
}
const masterLimiters = new WeakMap<AudioContext, MasterLimiter>();

function acquireMasterLimiter(ctx: AudioContext): MasterLimiter {
  const existing = masterLimiters.get(ctx);
  if (existing) {
    existing.count++;
    return existing;
  }
  const node = ctx.createDynamicsCompressor();
  try {
    node.threshold.value = -3;
    node.knee.value = 0;
    node.ratio.value = 16;
    node.attack.value = 0.002;
    node.release.value = 0.08;
    node.connect(ctx.destination);
  } catch (error) {
    try {
      node.disconnect();
    } catch {}
    throw error;
  }
  const entry: MasterLimiter = { node, count: 1 };
  masterLimiters.set(ctx, entry);
  return entry;
}

function releaseMasterLimiter(ctx: AudioContext, entry: MasterLimiter) {
  entry.count--;
  if (entry.count <= 0) {
    if (masterLimiters.get(ctx) === entry) masterLimiters.delete(ctx);
    try {
      entry.node.disconnect();
    } catch {}
  }
}

/** Borrows the received track and context. Closing only disconnects owned nodes. */
export function createAudioGain(ctx: AudioContext, stream: MediaStream, volume: number) {
  const nodes: AudioNode[] = [];
  let master: MasterLimiter | null = null;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    for (const node of nodes.splice(0)) {
      try {
        node.disconnect();
      } catch {}
    }
    if (master) {
      const owned = master;
      master = null;
      releaseMasterLimiter(ctx, owned);
    }
  }
  try {
    const source = ctx.createMediaStreamSource(stream);
    nodes.push(source);
    const gain = ctx.createGain();
    nodes.push(gain);
    gain.gain.value = volume;
    master = acquireMasterLimiter(ctx);
    source.connect(gain);
    gain.connect(master.node);
    return { ctx, gain, close };
  } catch (error) {
    close();
    throw error;
  }
}
