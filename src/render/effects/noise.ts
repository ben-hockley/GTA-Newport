/** The lumps in smoke and the tongues of flames: a block of noise that repeats without a seam. */
import { Data3DTexture, LinearFilter, RepeatWrapping, RGFormat, UnsignedByteType } from 'three/webgpu';

export const NOISE_SIZE = 48;

/** mulberry32 */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Round billows, `cells` across: 1 in the middle of each and 0 between them. */
function billows(sum: Float32Array, cells: number, weight: number, random: () => number): void {
  const points = Float32Array.from({ length: cells ** 3 * 3 }, random);
  const cell = NOISE_SIZE / cells;
  for (let z = 0, i = 0; z < NOISE_SIZE; z++) {
    for (let y = 0; y < NOISE_SIZE; y++) {
      for (let x = 0; x < NOISE_SIZE; x++, i++) {
        const [px, py, pz] = [x / cell, y / cell, z / cell];
        const [cx, cy, cz] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
        let nearest = 9;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const wrap = (n: number): number => (n + cells) % cells;
              const at = (wrap(cx + dx) + cells * (wrap(cy + dy) + cells * wrap(cz + dz))) * 3;
              const [ox, oy, oz] = [cx + dx + (points[at] ?? 0) - px, cy + dy + (points[at + 1] ?? 0) - py, cz + dz + (points[at + 2] ?? 0) - pz];
              nearest = Math.min(nearest, ox * ox + oy * oy + oz * oz);
            }
          }
        }
        sum[i] = (sum[i] ?? 0) + Math.max(0, 1 - Math.sqrt(nearest)) * weight;
      }
    }
  }
}

/** Soft hills and valleys, `cells` across. */
function hills(sum: Float32Array, cells: number, weight: number, random: () => number): void {
  const heights = Float32Array.from({ length: cells ** 3 }, random);
  const cell = NOISE_SIZE / cells;
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  for (let z = 0, i = 0; z < NOISE_SIZE; z++) {
    for (let y = 0; y < NOISE_SIZE; y++) {
      for (let x = 0; x < NOISE_SIZE; x++, i++) {
        const [px, py, pz] = [x / cell, y / cell, z / cell];
        const [cx, cy, cz] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
        const at = (dx: number, dy: number, dz: number): number => heights[((cx + dx) % cells) + cells * (((cy + dy) % cells) + cells * ((cz + dz) % cells))] ?? 0;
        const [tx, ty, tz] = [ease(px - cx), ease(py - cy), ease(pz - cz)];
        const layer = (dz: number): number => mix(mix(at(0, 0, dz), at(1, 0, dz), tx), mix(at(0, 1, dz), at(1, 1, dz), tx), ty);
        sum[i] = (sum[i] ?? 0) + mix(layer(0), layer(1), tz) * weight;
      }
    }
  }
}

/** Stretched so that 0 and 1 are both reached. */
function stretch(values: Float32Array): Float32Array {
  let [low, high] = [Infinity, -Infinity];
  for (const value of values) [low, high] = [Math.min(low, value), Math.max(high, value)];
  return values.map((value) => (value - low) / (high - low));
}

/** Billows in red and hills in green. */
export function createNoise(seed = 5): Data3DTexture {
  const random = seeded(seed);
  const [round, soft] = [new Float32Array(NOISE_SIZE ** 3), new Float32Array(NOISE_SIZE ** 3)];
  billows(round, 4, 1, random);
  billows(round, 8, 0.5, random);
  billows(round, 16, 0.25, random);
  hills(soft, 4, 1, random);
  hills(soft, 8, 0.6, random);
  hills(soft, 16, 0.35, random);
  const [red, green] = [stretch(round), stretch(soft)];
  const data = new Uint8Array(NOISE_SIZE ** 3 * 2);
  for (let i = 0; i < red.length; i++) {
    data[i * 2] = Math.round((red[i] ?? 0) * 255);
    data[i * 2 + 1] = Math.round((green[i] ?? 0) * 255);
  }
  const map = new Data3DTexture(data, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  map.name = 'Smoke';
  map.format = RGFormat;
  map.type = UnsignedByteType;
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = map.wrapR = RepeatWrapping;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  return map;
}
