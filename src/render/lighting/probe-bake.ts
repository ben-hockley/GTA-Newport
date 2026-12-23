/**
 * Works out the light that streets get indirectly: how much of the sky each place can see, and how much
 * sunlight the walls around it throw back. Runs without a graphics card, on rays through the physics world.
 *
 * Every chunk gets a grid of probes, three high. Sunlight is baked for five heights of the sun through the day,
 * and the picture blends the two closest to the time. See `probe-field.ts`.
 */
import type { StreamedChunk, Vec3 } from '../../engine/contracts.ts';

/** Metres between probes, and their heights above the ground. */
export const SPACING = 8;
export const HEIGHTS = [1.3, 5, 12] as const;
/** How many times of day the sunlight is baked for. */
export const SUNS = 5;
/** Numbers per probe: four for the sky, then four for each sun. */
export const FLOATS = 4 * (1 + SUNS);

const RAYS = 48;
const RAY_LENGTH = 60;
const SUN_LENGTH = 140;
/** Rays start this far off the surface that the last one hit. */
const LIFT = 0.06;
/** A wall is not black: it passes on part of the sky's light itself. */
const WALL_FILL = 0.28;
/** Average share of light that walls and streets reflect. The sky counts on the same for the ground. */
const WALL = 0.32;
const GROUND = 0.146;

export interface RayHit {
  distance: number;
  readonly normal: Vec3;
}

/** Fills in `hit` and returns true if something solid is in the way. A ray that starts inside is 0 m long. */
export type Cast = (from: Readonly<Vec3>, direction: Readonly<Vec3>, length: number, hit: RayHit) => boolean;

export interface ProbeChunk {
  readonly id: string;
  /** Of the first probe, in whole steps of `SPACING` from the origin of the world. */
  readonly column: number;
  readonly row: number;
  /** Probes along a side. */
  readonly side: number;
  /** Height of the ground below each probe. */
  readonly ground: Float32Array;
  /** `FLOATS` for each probe, by height, then row, then column. */
  readonly light: Float32Array;
}

/** Evenly spread over all directions. */
const DIRECTIONS: readonly Vec3[] = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - (2 * i + 1) / RAYS;
  const across = Math.sqrt(1 - y * y);
  const angle = i * 2.399963229728653;
  return { x: Math.cos(angle) * across, y, z: Math.sin(angle) * across };
});
const DOWN: Vec3 = { x: 0, y: -1, z: 0 };

/** Bakes one column of probes per step, so that the work can be spread over many frames. */
export function* bakeChunk(chunk: StreamedChunk, suns: readonly Vec3[], cast: Cast): Generator<undefined, ProbeChunk> {
  const side = Math.round(chunk.size / SPACING);
  const light = new Float32Array(side * side * HEIGHTS.length * FLOATS);
  const ground = new Float32Array(side * side);
  const known = new Uint8Array(side * side * HEIGHTS.length);
  const hit: RayHit = { distance: 0, normal: { x: 0, y: 0, z: 0 } };
  const at: Vec3 = { x: 0, y: 0, z: 0 };

  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      at.x = chunk.minX + (column + 0.5) * SPACING;
      at.z = chunk.minZ + (row + 0.5) * SPACING;
      at.y = 400;
      // Walls are in the way of a ray from above, so a roof counts as the ground until the neighbours are known.
      const below = cast(at, DOWN, 800, hit) ? 400 - hit.distance : 0;
      ground[row * side + column] = below;
    }
  }
  lowerRoofs(ground, side);
  yield;

  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      for (let layer = 0; layer < HEIGHTS.length; layer++) {
        const probe = (layer * side + row) * side + column;
        at.x = chunk.minX + (column + 0.5) * SPACING;
        at.y = (ground[row * side + column] ?? 0) + (HEIGHTS[layer] ?? 0);
        at.z = chunk.minZ + (row + 0.5) * SPACING;
        known[probe] = bakeProbe(at, suns, cast, light.subarray(probe * FLOATS, (probe + 1) * FLOATS)) ? 1 : 0;
      }
      yield;
    }
  }
  fillUnknown(light, known, side);
  return { id: chunk.id, column: Math.round(chunk.minX / SPACING), row: Math.round(chunk.minZ / SPACING), side, ground, light };
}

/**
 * The street next to a house is the ground there too, not its roof. Takes the lowest of the probes within
 * three steps, unless the land itself is that steep.
 */
function lowerRoofs(ground: Float32Array, side: number): void {
  const seen = ground.slice();
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      const own = seen[row * side + column] ?? 0;
      let lowest = own;
      for (let r = Math.max(0, row - 3); r <= Math.min(side - 1, row + 3); r++) {
        for (let c = Math.max(0, column - 3); c <= Math.min(side - 1, column + 3); c++) {
          // A slope of one in four is a hill. Anything steeper is a wall.
          const slope = Math.hypot(r - row, c - column) * SPACING * 0.25;
          lowest = Math.min(lowest, (seen[r * side + c] ?? 0) + slope);
        }
      }
      ground[row * side + column] = lowest;
    }
  }
}

/** Returns false for a probe inside a building. */
function bakeProbe(at: Readonly<Vec3>, suns: readonly Vec3[], cast: Cast, out: Float32Array): boolean {
  const hit: RayHit = { distance: 0, normal: { x: 0, y: 0, z: 0 } };
  const shade: RayHit = { distance: 0, normal: { x: 0, y: 0, z: 0 } };
  const point: Vec3 = { x: 0, y: 0, z: 0 };
  // Each quantity is kept as its average over all directions, and the average direction it comes from.
  const add = (first: number, direction: Readonly<Vec3>, value: number): void => {
    out[first] = (out[first] ?? 0) + value / RAYS;
    out[first + 1] = (out[first + 1] ?? 0) + (value * direction.x * 2) / RAYS;
    out[first + 2] = (out[first + 2] ?? 0) + (value * direction.y * 2) / RAYS;
    out[first + 3] = (out[first + 3] ?? 0) + (value * direction.z * 2) / RAYS;
  };
  out.fill(0);
  let inside = 0;
  for (const direction of DIRECTIONS) {
    if (!cast(at, direction, RAY_LENGTH, hit)) {
      add(0, direction, 1);
      continue;
    }
    if (hit.distance < 0.001) {
      inside++;
      continue;
    }
    const { normal } = hit;
    const isGround = normal.y > 0.7 && direction.y < 0;
    // The sky's own light already has open, sunlit ground in its lower half.
    add(0, direction, isGround ? 1 : WALL_FILL);
    point.x = at.x + direction.x * hit.distance + normal.x * LIFT;
    point.y = at.y + direction.y * hit.distance + normal.y * LIFT;
    point.z = at.z + direction.z * hit.distance + normal.z * LIFT;
    suns.forEach((sun, i) => {
      const facing = normal.x * sun.x + normal.y * sun.y + normal.z * sun.z;
      if (facing <= 0) return;
      const lit = !cast(point, sun, SUN_LENGTH, shade);
      // Ground in shade gives less than the sky counted on, so it takes some away.
      if (isGround && !lit) add(4 + i * 4, direction, -GROUND * facing);
      else if (!isGround && lit) add(4 + i * 4, direction, WALL * facing);
    });
  }
  return inside < RAYS / 4;
}

/** Probes inside buildings take the light of the nearest ones outside, or darkness would leak out of the walls. */
function fillUnknown(light: Float32Array, known: Uint8Array, side: number): void {
  const cells = side * side;
  for (let layer = 0; layer < HEIGHTS.length; layer++) {
    for (let round = 0; round < side; round++) {
      const before = known.slice(layer * cells, (layer + 1) * cells);
      if (!before.includes(0) || !before.includes(1)) break;
      for (let i = 0; i < cells; i++) {
        if (before[i]) continue;
        const [row, column] = [Math.floor(i / side), i % side];
        const from: number[] = [];
        if (row > 0 && before[i - side]) from.push(i - side);
        if (row < side - 1 && before[i + side]) from.push(i + side);
        if (column > 0 && before[i - 1]) from.push(i - 1);
        if (column < side - 1 && before[i + 1]) from.push(i + 1);
        if (from.length === 0) continue;
        const first = layer * cells;
        for (let f = 0; f < FLOATS; f++) {
          let sum = 0;
          for (const other of from) sum += light[(first + other) * FLOATS + f] ?? 0;
          light[(first + i) * FLOATS + f] = sum / from.length;
        }
        known[first + i] = 1;
      }
    }
    // Nothing outside at all: as if in the open.
    for (let i = layer * cells; i < (layer + 1) * cells; i++) {
      if (known[i]) continue;
      light.fill(0, i * FLOATS, (i + 1) * FLOATS);
      light[i * FLOATS] = 1;
    }
  }
}
