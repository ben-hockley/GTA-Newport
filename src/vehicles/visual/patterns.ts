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

/**
 * Red: the lines of a crack in the middle of a window, straight outwards and round. Green: a number for each splinter
 * between them.
 */
export function createCracks(): DataTexture {
  const next = random(34);
  const rays = Array.from({ length: 19 }, (_, i) => ((i + 0.15 + next() * 0.7) / 19) * Math.PI * 2);
  const rings = [0.035, 0.075, 0.13, 0.2, 0.29, 0.4, 0.55, 0.75];
  const values = Float32Array.from({ length: 20 * 10 }, next);
  const data = new Uint8Array(PATTERN * PATTERN * 4);
  for (let y = 0; y < PATTERN; y++) {
    for (let x = 0; x < PATTERN; x++) {
      const [u, v] = [(x + 0.5) / PATTERN - 0.5, (y + 0.5) / PATTERN - 0.5];
      const away = Math.hypot(u, v);
      const angle = (Math.atan2(v, u) + Math.sin(away * 34 + u * 9) * 0.045 + Math.PI * 2) % (Math.PI * 2);
      let [ray, line] = [rays.length, 1];
      rays.forEach((at, i) => {
        if (angle >= at) ray = i;
        line = Math.min(line, Math.abs(Math.atan2(Math.sin(angle - at), Math.cos(angle - at))) * away);
      });
      ray %= rays.length;
      // The rings are broken, each piece at its own distance.
      let ring = 0;
      let round = 1;
      rings.forEach((at, i) => {
        const own = at * (0.82 + (values[ray + i * 20] ?? 0) * 0.36);
        if (away > own) ring = i + 1;
        if ((values[ray + i * 20 + 7] ?? 0) > 0.28) round = Math.min(round, Math.abs(away - own));
      });
      const thin = 1.15 / PATTERN;
      const fade = Math.min(1, 0.4 + 0.12 / (away + 0.1));
      const near = Math.max(0, 1 - Math.min(line, round) / thin) * fade;
      const crushed = Math.max(0, 1 - away / 0.045) * (0.5 + next() * 0.5);
      data.set([Math.round(Math.min(1, Math.max(near, crushed)) * 255), Math.round((values[(ray * 7 + ring * 31) % values.length] ?? 0) * 255), 0, 255], (y * PATTERN + x) * 4);
    }
  }
  return toTexture('Cracks', data);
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
