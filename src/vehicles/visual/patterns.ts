/** Small pictures made of chance, for flakes in the paint, and for dirt. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu';

/** Pixels on each side of both pictures. */
export const PATTERN = 256;

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function toTexture(name: string, data: Uint8Array): DataTexture {
  const map = new DataTexture(data, PATTERN, PATTERN, RGBAFormat, UnsignedByteType);
  map.name = name;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

/** Red and green: which way each flake leans. Blue: how bright it is. From afar they average out by themselves. */
export function createFlakes(): DataTexture {
  const next = random(23);
  const data = new Uint8Array(PATTERN * PATTERN * 4);
  for (let i = 0; i < data.length; i += 4) {
    const [turn, lean] = [next() * Math.PI * 2, next() ** 1.5];
    data.set([Math.round(127.5 + Math.cos(turn) * lean * 127), Math.round(127.5 + Math.sin(turn) * lean * 127), Math.round(next() * 255), 255], i);
  }
  return toTexture('Paint flakes', data);
}

/** Red: soft blotches. Green: fine grains. Blue: streaks that run down. Each repeats without a seam. */
export function createDirt(): DataTexture {
  const next = random(7);
  const layer = (across: number, down: number): ((x: number, y: number) => number) => {
    const values = Float32Array.from({ length: across * down }, next);
    const at = (x: number, y: number): number => values[(y % down) * across + (x % across)] ?? 0;
    return (x, y) => {
      const [u, v] = [(x / PATTERN) * across, (y / PATTERN) * down];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [f, g] = [u - i, v - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
      return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    };
  };
  const [blotches, grains, streaks] = [[4, 8, 16, 32], [64, 128, 256], [32, 64, 128]].map((sizes, kind) => sizes.map((size) => layer(size, kind === 2 ? size / 16 : size)));
  const mix = (layers: readonly ((x: number, y: number) => number)[] | undefined, x: number, y: number): number => {
    let [sum, total, share] = [0, 0, 1];
    for (const read of layers ?? []) {
      sum += read(x, y) * share;
      total += share;
      share *= 0.6;
    }
    return Math.round((sum / total) * 255);
  };
  const data = new Uint8Array(PATTERN * PATTERN * 4);
  for (let y = 0; y < PATTERN; y++) for (let x = 0; x < PATTERN; x++) data.set([mix(blotches, x, y), mix(grains, x, y), mix(streaks, x, y), 255], (y * PATTERN + x) * 4);
  return toTexture('Dirt', data);
}
