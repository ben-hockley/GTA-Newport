/** Where the thirty dragons are. */
import type { Vec3 } from '../../engine/contracts.ts';
import data from '../../../data/activities/dragons.json' with { type: 'json' };

export interface Dragon {
  readonly id: string;
  /** The place that it is near, as the player knows it. */
  readonly place: string;
  /** Where its feet are. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const DRAGONS: readonly Dragon[] = data;

/** Metres along the ground, and up or down, from which someone takes it. */
const [NEAR, LEVEL] = [1.15, 1.4];

export function dragonAt(feet: Readonly<Vec3>, isThere: (dragon: Dragon) => boolean, all: readonly Dragon[] = DRAGONS): Dragon | undefined {
  for (const dragon of all) {
    const [x, z] = [dragon.x - feet.x, dragon.z - feet.z];
    if (x * x + z * z < NEAR * NEAR && Math.abs(dragon.y - feet.y) < LEVEL && isThere(dragon)) return dragon;
  }
  return undefined;
}
