/** The patterns that the clouds are cut from. Always the same, and without a seam. */

export const NOISE_SIZE = 512;

/** mulberry32 */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Adds smooth lumps, `cells` across, to `sum`. */
function addLumps(sum: Float32Array, cellsX: number, cellsY: number, weight: number, random: () => number): void {
  const size = NOISE_SIZE;
  const gradX = new Float32Array(cellsX * cellsY);
  const gradY = new Float32Array(cellsX * cellsY);
  for (let i = 0; i < gradX.length; i++) {
    const angle = random() * Math.PI * 2;
    gradX[i] = Math.cos(angle);
    gradY[i] = Math.sin(angle);
  }
  const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y * cellsY) / size;
    const row = Math.floor(v);
    const fy = v - row;
    const north = row * cellsX;
    const south = ((row + 1) % cellsY) * cellsX;
    const ey = ease(fy);
    for (let x = 0; x < size; x++, i++) {
      const u = (x * cellsX) / size;
      const column = Math.floor(u);
      const next = (column + 1) % cellsX;
      const fx = u - column;
      const ex = ease(fx);
      const at = (cell: number, dx: number, dy: number): number => (gradX[cell] ?? 0) * dx + (gradY[cell] ?? 0) * dy;
      const a = at(north + column, fx, fy);
      const b = at(north + next, fx - 1, fy);
      const c = at(south + column, fx, fy - 1);
      const d = at(south + next, fx - 1, fy - 1);
      const top = a + (b - a) * ex;
      sum[i] = (sum[i] ?? 0) + (top + (c + (d - c) * ex - top) * ey) * weight;
    }
  }
}

/** Adds round billows, `cells` across: high in the middle of each, low between them. */
function addBillows(sum: Float32Array, cells: number, weight: number, random: () => number): void {
  const size = NOISE_SIZE;
  const pointX = Float32Array.from({ length: cells * cells }, random);
  const pointY = Float32Array.from({ length: cells * cells }, random);
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y * cells) / size;
    const row = Math.floor(v);
    for (let x = 0; x < size; x++, i++) {
      const u = (x * cells) / size;
      const column = Math.floor(u);
      let nearest = 2;
      for (let dy = -1; dy <= 1; dy++) {
        const line = ((row + dy + cells) % cells) * cells;
        for (let dx = -1; dx <= 1; dx++) {
          const cell = line + ((column + dx + cells) % cells);
          const ox = column + dx + (pointX[cell] ?? 0) - u;
          const oy = row + dy + (pointY[cell] ?? 0) - v;
          nearest = Math.min(nearest, ox * ox + oy * oy);
        }
      }
      sum[i] = (sum[i] ?? 0) + (1 - Math.min(1, nearest)) * weight;
    }
  }
}

/** Pushes every value sideways by `amount` pixels at most, which bends the straight lines of the grid away. */
function warp(values: Float32Array, amount: number, random: () => number): Float32Array {
  const size = NOISE_SIZE;
  const across = new Float32Array(size * size);
  const down = new Float32Array(size * size);
  for (const push of [across, down]) for (const [cells, weight] of [[4, 1], [9, 0.55], [19, 0.3]] as const) addLumps(push, cells, cells, weight * 1.4, random);
  const at = (x: number, y: number): number => values[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  return values.map((_, i) => {
    const x = (i % size) + (across[i] ?? 0) * amount + size;
    const y = Math.floor(i / size) + (down[i] ?? 0) * amount + size;
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const upper = at(left, top) * (1 - fx) + at(left + 1, top) * fx;
    const lower = at(left, top + 1) * (1 - fx) + at(left + 1, top + 1) * fx;
    return upper * (1 - fy) + lower * fy;
  });
}

/**
 * Spreads the values evenly from 0 to 1, so that a threshold of 0.3 keeps exactly 70% of the area. That is what
 * makes cloud cover mean what it says.
 */
export function equalise(values: Float32Array): Float32Array {
  const order = Float32Array.from(values).sort();
  const last = order.length - 1;
  return values.map((value) => {
    let low = 0;
    let high = last;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((order[middle] ?? 0) < value) low = middle + 1;
      else high = middle;
    }
    return low / last;
  });
}

/** Red: heaps of cloud. Green: their billows. Blue: streaks. Alpha: large, soft patches. */
export function createCloudNoise(seed = 1): Uint8Array<ArrayBuffer> {
  const random = generator(seed);
  const layer = (): Float32Array => new Float32Array(NOISE_SIZE * NOISE_SIZE);

  const heaps = layer();
  for (const [cells, weight] of [[5, 1], [10, 0.6], [21, 0.3], [43, 0.14]] as const) addLumps(heaps, cells, cells, weight, random);
  for (const [cells, weight] of [[9, 0.34], [19, 0.2], [41, 0.1]] as const) addBillows(heaps, cells, weight, random);

  const billows = layer();
  for (const [cells, weight] of [[11, 0.5], [23, 0.28], [47, 0.15], [97, 0.07]] as const) addBillows(billows, cells, weight, random);

  const streaks = layer();
  for (const [x, y, weight] of [[2, 7, 1], [4, 17, 0.6], [7, 37, 0.4], [13, 79, 0.25], [29, 131, 0.12]] as const) addLumps(streaks, x, y, weight, random);

  const patches = layer();
  for (const [cells, weight] of [[3, 1], [7, 0.5], [15, 0.25], [31, 0.12], [61, 0.06]] as const) addLumps(patches, cells, cells, weight, random);

  const pixels = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  const layers = [warp(heaps, 60, random), warp(billows, 10, random), warp(streaks, 24, random), warp(patches, 60, random)];
  layers.forEach((values, channel) => {
    equalise(values).forEach((value, i) => {
      pixels[i * 4 + channel] = Math.round(value * 255);
    });
  });
  return pixels;
}
