/** The two pictures the water's shader reads, made while loading. */
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu';
import { NEAR } from '../terrain/format.ts';
import type { HeightField } from '../terrain/heights.ts';
import { type Place, placeOnRiver, speedOver } from './course.ts';

/** The part of the ground's grid that the river can reach, in columns. All rows are used. */
const FIRST = 570;
const LAST = 1004;

/** World metres that the flow map covers. */
export const FLOW_AREA = {
  minX: NEAR.minX + FIRST * NEAR.step,
  minZ: NEAR.minZ,
  columns: LAST - FIRST + 1,
  rows: NEAR.rows,
  step: NEAR.step,
};

/** The same, as the box that the river's physics cover. */
export const RIVER_AREA = {
  minX: FLOW_AREA.minX,
  maxX: FLOW_AREA.minX + (FLOW_AREA.columns - 1) * FLOW_AREA.step,
  minZ: FLOW_AREA.minZ,
  maxZ: FLOW_AREA.minZ + (FLOW_AREA.rows - 1) * FLOW_AREA.step,
};

export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise from 0 to 1 that repeats after `cells` in both directions. */
function createNoise(cells: number, seed: number): (x: number, y: number) => number {
  const random = createRandom(seed);
  const lattice = Float32Array.from({ length: cells * cells }, random);
  const at = (x: number, y: number): number => lattice[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)] ?? 0;
  const ease = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [ease(x - column), ease(y - row)];
    const north = at(column, row) * (1 - u) + at(column + 1, row) * u;
    const south = at(column, row + 1) * (1 - u) + at(column + 1, row + 1) * u;
    return north * (1 - v) + south * v;
  };
}

/**
 * One texel for each sample of the ground. Red and green: the water's direction times its share of the full
 * speed. Blue: height of the bed. Alpha: where foam gathers, in long threads that follow the river.
 */
export function createFlowMap(ground: HeightField): DataTexture {
  const { columns, rows, minX, minZ, step } = FLOW_AREA;
  const pixels = new Uint16Array(columns * rows * 4);
  const place: Place = { dx: 0, dz: 1, along: 0, across: 0 };
  const wide = createNoise(64, 18);
  const fine = createNoise(64, 1807);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i += 4) {
      const height = ground.sample(FIRST + column, row);
      pixels[i + 2] = DataUtils.toHalfFloat(height);
      // Dry at every tide.
      if (height > -1) continue;
      placeOnRiver(minX + column * step, minZ + row * step, place);
      const speed = speedOver(height);
      const sway = (wide(place.along / 45, 7.3) - 0.5) * 26;
      const thread = wide((place.across + sway) / 9, place.along / 210) * 0.65 + fine((place.across + sway) / 4, place.along / 90) * 0.35;
      pixels[i] = DataUtils.toHalfFloat(place.dx * speed);
      pixels[i + 1] = DataUtils.toHalfFloat(place.dz * speed);
      pixels[i + 3] = DataUtils.toHalfFloat(Math.min(1, Math.max(0, (thread - 0.52) / 0.22)));
    }
  }
  const map = new DataTexture(pixels, columns, rows, RGBAFormat, HalfFloatType);
  map.name = 'water-flow';
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

const SIZE = 256;

/**
 * Repeats without a seam. Red and green: slope of the ripples, eastwards and southwards. Blue: bubbles of foam.
 * Alpha: soft blotches.
 */
export function createRipples(): DataTexture {
  const random = createRandom(4711);
  const slopeX = new Float32Array(SIZE * SIZE);
  const slopeY = new Float32Array(SIZE * SIZE);
  const sine = Float32Array.from({ length: SIZE }, (_, i) => Math.sin((i / SIZE) * 2 * Math.PI));
  // Whole numbers of waves across the tile, more of the long ones, in every direction.
  for (let wave = 0; wave < 56; wave++) {
    const count = 2.5 * (34 / 2.5) ** (wave / 55);
    const angle = random() * 2 * Math.PI;
    const kx = Math.round(Math.cos(angle) * count);
    const ky = Math.round(Math.sin(angle) * count);
    const length = Math.hypot(kx, ky) || 1;
    const start = Math.floor(random() * SIZE);
    const slope = length ** -0.35;
    for (let y = 0, i = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++, i++) {
        const value = (sine[(kx * x + ky * y + start) & (SIZE - 1)] ?? 0) * slope;
        slopeX[i] = (slopeX[i] ?? 0) + (value * kx) / length;
        slopeY[i] = (slopeY[i] ?? 0) + (value * ky) / length;
      }
    }
  }
  let largest = 0;
  for (const value of slopeX) largest = Math.max(largest, Math.abs(value));
  for (const value of slopeY) largest = Math.max(largest, Math.abs(value));

  const bubbles = cells(random, 44);
  const grain = [32, 64, 128].map((count, i) => ({ count, noise: createNoise(count, 120 + i) }));
  const octaves = [4, 8, 16, 32].map((count, i) => ({ count, noise: createNoise(count, 90 + i), share: 0.5 ** i }));
  const soft = new Float32Array(SIZE * SIZE);
  const froth = new Float32Array(SIZE * SIZE);
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      let sum = 0;
      for (const { count, noise, share } of octaves) sum += noise((x * count) / SIZE, (y * count) / SIZE) * share;
      soft[i] = sum;
      // Mostly scum in flecks and clots, with a hint of the walls between bubbles.
      let speckle = 0;
      for (const { count, noise } of grain) speckle += noise((x * count) / SIZE, (y * count) / SIZE) / 3;
      froth[i] = (1 - (bubbles[i] ?? 0)) * 0.16 + speckle * 0.8 + (sum / 1.875) * 0.75;
    }
  }
  // Every value is then equally common, so a threshold says how much of the water is covered.
  const [evenFroth, evenSoft] = [equalise(froth), equalise(soft)];
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    pixels[i * 4] = Math.round(((slopeX[i] ?? 0) / largest) * 127 + 128);
    pixels[i * 4 + 1] = Math.round(((slopeY[i] ?? 0) / largest) * 127 + 128);
    pixels[i * 4 + 2] = evenFroth[i] ?? 0;
    pixels[i * 4 + 3] = evenSoft[i] ?? 0;
  }
  const map = new DataTexture(pixels, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  map.name = 'water-ripples';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Each value's rank among all of them, from 0 to 255. */
function equalise(values: Float32Array): Uint8Array {
  const sorted = values.toSorted();
  const ranks = new Uint8Array(values.length);
  values.forEach((value, i) => {
    let [low, high] = [0, sorted.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((sorted[middle] ?? 0) < value) low = middle + 1;
      else high = middle;
    }
    ranks[i] = Math.round((low / sorted.length) * 255);
  });
  return ranks;
}

/** 0 on the lines halfway between scattered points and 1 away from them. */
function cells(random: () => number, count: number): Float32Array {
  const points = Float32Array.from({ length: count * count * 2 }, random);
  const values = new Float32Array(SIZE * SIZE);
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      const [px, py] = [(x * count) / SIZE, (y * count) / SIZE];
      const [column, row] = [Math.floor(px), Math.floor(py)];
      let [first, second] = [9, 9];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cell = (((row + dy + count) % count) * count + ((column + dx + count) % count)) * 2;
          const distance = Math.hypot(column + dx + (points[cell] ?? 0) - px, row + dy + (points[cell + 1] ?? 0) - py);
          if (distance < first) [first, second] = [distance, first];
          else if (distance < second) second = distance;
        }
      }
      values[i] = Math.min(1, (second - first) * 2.2);
    }
  }
  return values;
}
