/** Carves the Usk: mud banks, quay walls and a bed below the lowest tide. */
import { HIGH_WATER, LOW_WATER } from '../../src/world/terrain/format.ts';
import { segments } from '../map/geometry.ts';
import type { Bank, Point, River } from '../map/types.ts';
import { clamp, mix, smoothstep } from './grid.ts';
import { fractal, noise } from './noise.ts';

export interface Quay {
  id: string;
  bank: Bank;
  fromZ: number;
  toZ: number;
  /** Height of the quayside in world metres. */
  top: number;
}

const BED = LOW_WATER - 3;
/** Distance from the bank to the foot of the mud. */
const SLOPE_WIDTH = 30;
/** Low enough that no mud climbs the wall. */
const QUAY_FOOT = -7;
/** How far a quay takes to turn into a mud bank at its ends. */
const QUAY_END = 8;

export interface BankPosition {
  /** Metres from the bank line; positive over the river. */
  inside: number;
  bank: Bank;
  /** Metres along the river from its north end. */
  along: number;
  z: number;
}

/**
 * The river past the map's edges: on to the north, and widening into the Severn in the south. Only
 * the backdrop uses the extra points.
 */
export function extend(river: River): River {
  const first = river.centreline[0];
  const last = river.centreline.at(-1);
  if (!first || !last) throw new Error('The river has no points');
  return {
    ...river,
    centreline: [
      { x: first.x + 620, z: first.z - 3300, width: 60 },
      { x: first.x + 120, z: first.z - 900, width: 90 },
      ...river.centreline,
      { x: last.x + 20, z: last.z + 500, width: 420 },
      { x: last.x + 150, z: last.z + 1300, width: 1700 },
      { x: last.x + 300, z: last.z + 3400, width: 9000 },
    ],
  };
}

const CORNER = 45;

/** Rounds the bends, starting up to `CORNER` metres before each point of the centreline. */
function rounded(river: River): River['centreline'] {
  const points = river.centreline;
  return points.flatMap((point, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (!before || !after) return [point];
    const towards = (end: typeof point): typeof point => {
      const t = Math.min(0.5, CORNER / Math.hypot(end.x - point.x, end.z - point.z));
      return { x: mix(point.x, end.x, t), z: mix(point.z, end.z, t), width: mix(point.width, end.width, t) };
    };
    const a = towards(before);
    const b = towards(after);
    return [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const curve = (key: 'x' | 'z' | 'width'): number => mix(mix(a[key], point[key], t), mix(point[key], b[key], t), t);
      return { x: curve('x'), z: curve('z'), width: curve('width') };
    });
  });
}

function lines(river: River): { a: Point; b: Point; from: number; to: number; along: number }[] {
  const course = rounded(river);
  let along = 0;
  return segments(course.map(({ x, z }): Point => [x, z])).map(([a, b], i) => {
    const start = along;
    along += Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, from: (course[i]?.width ?? 0) / 2, to: (course[i + 1]?.width ?? 0) / 2, along: start };
  });
}

/** Finds where a point is relative to the nearer bank. */
export function bankFinder(river: River): (x: number, z: number) => BankPosition {
  const parts = lines(river);
  return (x, z) => {
    let inside = -Infinity;
    let along = 0;
    let bank: Bank = 'west';
    for (const { a, b, from, to, along: start } of parts) {
      // Most parts are too far away to matter, which is cheap to see.
      if (Math.max(from, to) - Math.max(a[1] - z, z - b[1]) <= inside) continue;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (length * length), 0, 1);
      const away = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
      const depth = mix(from, to, t) - away;
      if (depth <= inside) continue;
      inside = depth;
      along = start + t * length;
      // The river runs south, so its left side is the east.
      bank = dx * (z - a[1]) - dz * (x - a[0]) > 0 ? 'west' : 'east';
    }
    return { inside, bank, along, z };
  };
}

/** The highest the hills may be near the river, so that it lies in a valley and not a gorge. */
export function valleyAt({ inside }: BankPosition): number {
  const away = Math.max(0, -inside - 20);
  return HIGH_WATER + 2.5 + 0.22 * away + 0.0006 * away * away;
}

/** The river's floor at a place inside the banks. */
export function bedAt({ inside, bank, along, z }: BankPosition, quays: readonly Quay[]): number {
  const side = bank === 'west' ? 0 : 1000;
  // Creeks that drain the mud run straight down to the water, so they are long across the bank.
  const creek = Math.abs(noise(along / 9, side + inside / 40, 11));
  const furrow = Math.abs(noise(along / 3.4, side + inside / 25, 12));
  const wander = 5 * fractal(along / 60, side, 13);
  const t = clamp((inside - 2) / (SLOPE_WIDTH + wander), 0, 1);
  // Steep under the grass, a rounded shoulder of mud, then a long flat foot.
  const edge = inside + 2 * fractal(along / 23, side, 15) - 1;
  const lip = mix(3, HIGH_WATER + 0.4, smoothstep(-3, 3, edge));
  const mud = mix(lip, BED + 0.6, 1 - (1 - t) ** 1.25);
  const carved = Math.sin(Math.PI * clamp(t * 1.1, 0, 1));
  const bumps = carved * (1.1 * (1 - creek) ** 6 + 0.35 * (1 - furrow) ** 3);
  const middle = -0.6 * smoothstep(SLOPE_WIDTH, SLOPE_WIDTH + 25, inside);
  const natural = mud - bumps + middle + 0.12 * fractal(along / 7, side + inside / 5, 14);

  let bed = natural;
  for (const quay of quays) {
    if (quay.bank !== bank) continue;
    const share = smoothstep(quay.fromZ - QUAY_END, quay.fromZ, z) * (1 - smoothstep(quay.toZ, quay.toZ + QUAY_END, z));
    if (share === 0) continue;
    const foot = mix(QUAY_FOOT, natural, smoothstep(0, SLOPE_WIDTH, inside));
    bed = mix(bed, inside < 0 ? quay.top : Math.min(foot, natural), share);
  }
  return bed;
}
