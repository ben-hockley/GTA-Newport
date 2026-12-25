/**
 * Rodney Parade in its models' own metres, whose zero is the middle of the pitch. The numbers of the rows are also in
 * `tools/blender/landmarks/riverfront/`: `stand_east.py`, `stand_west.py` and `pitch.py`. Change both.
 */
import { Random } from '../../buildings/random.ts';

export interface Spectator {
  x: number;
  y: number;
  z: number;
  /** Turn about the y axis. 0 looks towards +z. */
  turn: number;
  standing: boolean;
}

interface Bank {
  /** Where the lowest row is along the way up, how deep a row is and how high the first one and each one after it are. */
  readonly front: number;
  readonly deep: number;
  readonly low: number;
  readonly rise: number;
  readonly rows: number;
  /** From one end to the other. */
  readonly from: number;
  readonly to: number;
  /** Middles of the gangways. */
  readonly gangways: readonly number[];
  readonly place: 'east' | 'west' | 'north';
  readonly standing: boolean;
  /** Share of the places that are taken. */
  readonly full: number;
}

const SEAT = 0.52;
const GANGWAY = 0.75;

const BANKS: readonly Bank[] = [
  { place: 'east', front: 38.14, deep: 0.74, low: 1.72, rise: 0.36, rows: 11, from: -52, to: 52, gangways: [-39, -26, -13, 0, 13, 26, 39], standing: false, full: 0.78 },
  { place: 'west', front: 42.6, deep: 0.78, low: 3.12, rise: 0.42, rows: 9, from: -31, to: 47, gangways: [-20, -6, 8, 22, 36], standing: false, full: 0.82 },
  { place: 'west', front: 37.4, deep: 0.62, low: 0.3, rise: 0.2, rows: 7, from: -31, to: 47, gangways: [], standing: true, full: 0.55 },
  { place: 'north', front: 62, deep: 0.8, low: 0.3, rise: 0.24, rows: 8, from: -34, to: 33, gangways: [], standing: true, full: 0.45 },
];

/** Everyone at a full ground, shuffled, so that the first so many of them are a ground that fills up. */
export function spectators(seed: number): Spectator[] {
  const random = new Random(seed);
  const found: Spectator[] = [];
  for (const { place, front, deep, low, rise, rows, from, to, gangways, standing, full } of BANKS) {
    for (let row = 0; row < rows; row++) {
      const out = front + deep * (row + 0.5);
      for (let along = from + SEAT / 2; along < to; along += SEAT) {
        if (random.next() > full || gangways.some((middle) => Math.abs(along - middle) < GANGWAY)) continue;
        const [y, at] = [low + rise * row, along + (standing ? (random.next() - 0.5) * 0.2 : 0)];
        if (place === 'north') found.push({ x: at, y, z: -out, turn: 0, standing });
        else found.push({ x: place === 'east' ? out : -out, y, z: at, turn: place === 'east' ? -Math.PI / 2 : Math.PI / 2, standing });
      }
    }
  }
  for (let i = found.length - 1; i > 0; i--) {
    const j = Math.floor(random.next() * (i + 1));
    const [a, b] = [found[i], found[j]];
    if (a && b) [found[i], found[j]] = [b, a];
  }
  return found;
}

/** The heads of the floodlights on the two stands: their middles, and which way along x the pitch lies. */
export const FLOODLIGHTS: readonly { readonly x: number; readonly y: number; readonly z: number; readonly out: 1 | -1 }[] = [
  ...[-39, -13, 13, 39].map((z) => ({ x: 44.06, y: 17.47, z, out: -1 as const })),
  ...[-26, -4, 18, 42].map((z) => ({ x: -43.76, y: 18.32, z, out: 1 as const })),
];
