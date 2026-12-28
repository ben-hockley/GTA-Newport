/**
 * Docks beside the river, lakes, and the drainage ditches of the levels. Gates hold the water of a dock or a ditch at one
 * level while the tide moves outside, so the game gives each of them a surface of its own.
 */
import { HIGH_WATER, type Cover, type GridShape } from '../../src/world/terrain/format.ts';
import { WALL_OFFSET } from '../../src/world/terrain/quay-wall.ts';
import { contains } from '../map/geometry.ts';
import type { Point } from '../map/types.ts';
import { clamp, mix, smoothstep } from './grid.ts';

export interface Basin {
  id: string;
  /** Height of the water in world metres. Above every tide, or the river would show on top. */
  level: number;
  /** Height of the quayside, or of the bank round a lake. A ditch has none: the land around it stays as it is. */
  top?: number;
  bed: number;
  /** What is dug. Every side of a dock runs along a line of the grid, north to south or east to west. Those of a lake only end on it. */
  outline: Point[];
  /** Edge of the water. The same but at the gates, which it stops at, and wider in a lake or a ditch, whose banks slope. */
  water: Point[];
  /** Face of the quay wall, with the water on its left. It may run on along the river. A lake or a ditch has none, only banks of earth. */
  wall?: Point[];
  /** Box dredged from the gates out into the river. Its sides slope. */
  approach?: { minX: number; maxX: number; minZ: number; maxZ: number; bed: number };
}

/** Level quayside behind the wall, and the distance over which it then meets the land. */
const APRON = 10;
const RAMP = 24;
/** Metres of fall per metre at the sides of the approach. */
const SIDES = 0.9;
/** The same at the bank of a lake. */
const BANK = 0.45;

function awayFrom(outline: readonly Point[], x: number, z: number): number {
  let away = Infinity;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length] ?? [ax, az];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    away = Math.min(away, Math.hypot(x - ax - t * dx, z - az - t * dz));
  });
  return away;
}

/** Changes `heights` and `cover`. Call it last: roads may cross a dock on a bridge. `roads` is not zero under one. */
export function digBasin(heights: Float32Array, cover: Cover, roads: Uint8Array, shape: GridShape, basin: Basin): void {
  const { minX, minZ, step, columns, rows } = shape;
  const { outline, approach, top, bed, wall = [] } = basin;
  for (const [x, z] of [...outline, ...wall]) {
    if ((x - minX) % step !== 0 || (z - minZ) % step !== 0) throw new Error(`${basin.id} has a corner off the grid, at ${String(x)}, ${String(z)}`);
  }
  for (let row = 0, i = 0; row < rows; row++) {
    const z = minZ + row * step;
    for (let column = 0; column < columns; column++, i++) {
      const x = minX + column * step;
      const height = heights[i] ?? 0;
      if (approach && x >= approach.minX) {
        const [offX, offZ] = [Math.max(0, x - approach.maxX), Math.max(0, approach.minZ - z, z - approach.maxZ)];
        const dredged = approach.bed + SIDES * Math.hypot(offX, offZ);
        if (dredged >= height) continue;
        heights[i] = dredged;
        cover.mud[i] = Math.max(cover.mud[i] ?? 0, Math.round(255 * (1 - smoothstep(HIGH_WATER, HIGH_WATER + 0.6, dredged))));
        continue;
      }
      const away = awayFrom(outline, x, z);
      if (away < 1e-6 || contains(outline, [x, z])) {
        // A quay wall hides the step at the edge of a dock. The bank of a lake falls gently, or it would look like the teeth of a saw.
        const lake = wall.length === 0 && top !== undefined;
        heights[i] = lake ? Math.max(bed, top - BANK * away) : bed;
        if (wall.length === 0 && !lake) cover.mud[i] = 255;
      } else if (top !== undefined && away < APRON + RAMP && !roads[i]) heights[i] = mix(top, height, smoothstep(APRON, APRON + RAMP, away));
    }
  }
}

/** The wall as the game builds it: a line `WALL_OFFSET` behind its face, with the water on the same side as on a west bank. */
export function basinWall({ wall = [] }: Basin): Point[] {
  const directions = wall.slice(1).map(([x, z], i): Point => {
    const [ax, az] = wall[i] ?? [x, z];
    const length = Math.hypot(x - ax, z - az);
    return [(x - ax) / length, (z - az) / length];
  });
  return wall.map(([x, z], i) => {
    const [bx, bz] = directions[i - 1] ?? directions[i] ?? [0, 0];
    const [ax, az] = directions[i] ?? directions[i - 1] ?? [0, 0];
    // The sides are square to each other, so both offsets hold at a corner. Straight on they are the same one.
    const straight = bx === ax && bz === az;
    const [outX, outZ] = straight ? [az, -ax] : [az + bz, -ax - bx];
    return [x - outX * WALL_OFFSET, z - outZ * WALL_OFFSET];
  });
}
