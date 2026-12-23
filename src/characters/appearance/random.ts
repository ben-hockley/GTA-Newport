/** mulberry32: numbers from 0 to 1 that always follow from the seed. */
export function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(random: () => number, from: readonly T[]): T {
  const found = from[Math.min(from.length - 1, Math.floor(random() * from.length))];
  if (found === undefined) throw new Error('nothing to pick from');
  return found;
}

/** Picks by weight. Weights of zero are never picked, unless all are zero. */
export function weighted<T>(random: () => number, from: readonly (readonly [weight: number, value: T])[]): T {
  let at = random() * from.reduce((sum, [weight]) => sum + weight, 0);
  for (const [weight, value] of from) {
    at -= weight;
    if (at < 0) return value;
  }
  return pick(random, from)[1];
}
