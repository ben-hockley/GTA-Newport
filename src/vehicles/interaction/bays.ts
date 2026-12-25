/// <reference types="vite/client" />
/** Which cars stand in car parks and beside the road. `data/vehicle-spawns.json` says which models, and lists the ones with a place of their own. */
import spawns from '../../../data/vehicle-spawns.json';

interface Marked { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly share?: number }

/** The parking bays that each district's builder marks. */
const DISTRICTS = import.meta.glob<readonly Marked[]>('../../../data/districts/*/spots.json', { eager: true, import: 'parking' });

export interface Bay {
  readonly model: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians, clockwise from north, as for `vehicles.spawn`. */
  readonly heading: number;
  readonly locked: boolean;
}

/** The share of bays with a car in them, where the district does not say. */
const SHARE = 1 / 6;

const PLACED: readonly Bay[] = spawns.placed.map(({ model, at: [x = 0, y = 0, z = 0], faces, locked }) => ({ model, x, y, z, heading: (faces * Math.PI) / 180, locked }));

/** From 0 to 1, and the same every time for the same two numbers. */
function chance(n: number, salt: number): number {
  let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

/** The model for a number from 0 to 1, by weight. */
function choose(weights: Readonly<Record<string, number>>, pick: number): string {
  const all = Object.entries(weights);
  let left = pick * all.reduce((sum, [, weight]) => sum + weight, 0);
  return (all.find(([, weight]) => (left -= weight) < 0) ?? all[0])?.[0] ?? 'hatchback';
}

const { default: usual, ...own } = spawns.carParks;

export const BAYS: readonly Bay[] = [
  ...PLACED,
  // Bays are counted within their district, so a new district leaves the cars of the others where they are.
  ...Object.entries(DISTRICTS).flatMap(([file, parking]) => {
    const weights = (own as Readonly<Record<string, Readonly<Record<string, number>>>>)[file.split('/').at(-2) ?? ''] ?? usual;
    return parking.flatMap(({ x, y, z, heading, share = SHARE }, n): Bay[] => {
      if (chance(n, 0) >= share) return [];
      // Half of them have backed in. `spots.json` counts headings to the left, as for people.
      const turned = chance(n, 1) < 0.5 ? Math.PI : 0;
      return [{ model: choose(weights, chance(n, 2)), x, y, z, heading: turned - heading, locked: chance(n, 3) < 0.35 }];
    });
  }),
];
