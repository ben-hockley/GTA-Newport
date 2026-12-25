/** Which parked cars there are. Until traffic (#30) and spawn points (#37), these are the only ones in the game. */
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
const MODELS = ['hatchback', 'hatchback', 'saloon', 'saloon', 'van'] as const;

/** By the kerb in Upper Dock Street, a few steps from where the player starts. */
const KERB: readonly Bay[] = [
  { model: 'hatchback', x: -6.05, y: 1.15, z: 37.6, heading: Math.PI + 0.225, locked: false },
  { model: 'saloon', x: -8.2, y: 1.1, z: 47.2, heading: Math.PI + 0.225, locked: true },
  { model: 'van', x: -10.1, y: 1.06, z: 56, heading: Math.PI + 0.225, locked: false },
];

/** From 0 to 1, and the same every time for the same two numbers. */
function chance(n: number, salt: number): number {
  let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

export const BAYS: readonly Bay[] = [
  ...KERB,
  // Bays are counted within their district, so a new district leaves the cars of the others where they are.
  ...Object.values(DISTRICTS).flatMap((parking) => parking.flatMap(({ x, y, z, heading, share = SHARE }, n): Bay[] => {
    if (chance(n, 0) >= share) return [];
    // Half of them have backed in. `spots.json` counts headings to the left, as for people.
    const turned = chance(n, 1) < 0.5 ? Math.PI : 0;
    return [{ model: MODELS[Math.floor(chance(n, 2) * MODELS.length)] ?? 'hatchback', x, y, z, heading: turned - heading, locked: chance(n, 3) < 0.35 }];
  })),
];
