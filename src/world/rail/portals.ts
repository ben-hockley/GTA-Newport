/**
 * Where the railway goes under Stow Hill, for the ground, which draws and builds no squares there. Plain numbers, because
 * the ground is made before anything else. A test compares them with the tunnel itself.
 */
import { CHUNK_COLUMNS, NEAR } from '../terrain/format.ts';

/** Squares along the side of a chunk. */
const CHUNK = 64;

interface Place {
  readonly x: number;
  readonly z: number;
  /** Height of the line. */
  readonly y: number;
}

/** Just outside the southern mouth, and just outside the northern one. The line between is straight. */
export const SOUTH: Place = { x: -499.9, y: 22.95, z: 479.6 };
export const NORTH: Place = { x: -440.9, y: 22.6, z: 194.2 };
/** Metres from each of them to where the hill is whole. */
const MOUTH = 20;
/** Half as wide as a mouth, and as the way that is kept clear below the hill. */
const REACH = 8.3;
const CLEAR = 10.8;
/** So far below the line lies the solid ground, where the hill is only a shell over the tunnel. */
const BELOW = 3;

const LENGTH = Math.hypot(NORTH.x - SOUTH.x, NORTH.z - SOUTH.z);
const TX = (NORTH.x - SOUTH.x) / LENGTH;
const TZ = (NORTH.z - SOUTH.z) / LENGTH;

/** How far along the line between the mouths a place is, and how far from it. */
function locate(x: number, z: number): { along: number; away: number } {
  const [dx, dz] = [x - SOUTH.x, z - SOUTH.z];
  return { along: dx * TX + dz * TZ, away: Math.abs(dz * TX - dx * TZ) };
}

/** Whether a square of the ground is missing. */
export function open(column: number, row: number): boolean {
  const { along, away } = locate(NEAR.minX + (column + 0.5) * NEAR.step, NEAR.minZ + (row + 0.5) * NEAR.step);
  return away < REACH && ((along > 0 && along < MOUTH) || (along > LENGTH - MOUTH && along < LENGTH));
}

/** The chunks of the ground with missing squares: column + row * `CHUNK_COLUMNS`. */
export const PIERCED: readonly number[] = [...new Set([SOUTH, NORTH].flatMap((end, i) => {
  const chunks: number[] = [];
  const way = i === 0 ? 1 : -1;
  for (let along = 0; along <= MOUTH; along += 1) {
    for (const aside of [-REACH, 0, REACH]) {
      const column = Math.floor((end.x + TX * along * way - TZ * aside - NEAR.minX) / NEAR.step);
      const row = Math.floor((end.z + TZ * along * way + TX * aside - NEAR.minZ) / NEAR.step);
      if (open(column, row)) chunks.push(Math.floor(column / CHUNK) + Math.floor(row / CHUNK) * CHUNK_COLUMNS);
    }
  }
  return chunks;
}))];

/** How low the solid ground is at a sample below the hill, or nothing where it is as it looks. */
export function floorAt(column: number, row: number): number | undefined {
  const { along, away } = locate(NEAR.minX + column * NEAR.step, NEAR.minZ + row * NEAR.step);
  if (away > CLEAR || along < 0 || along > LENGTH) return undefined;
  return SOUTH.y + (NORTH.y - SOUTH.y) * (along / LENGTH) - BELOW;
}

/** The samples to look at for `floorAt`. */
export const AROUND = {
  column: [Math.floor((SOUTH.x - 14 - NEAR.minX) / NEAR.step), Math.ceil((NORTH.x + 14 - NEAR.minX) / NEAR.step)],
  row: [Math.floor((NORTH.z - 14 - NEAR.minZ) / NEAR.step), Math.ceil((SOUTH.z + 14 - NEAR.minZ) / NEAR.step)],
} as const;
