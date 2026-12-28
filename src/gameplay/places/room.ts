import { Cuboid, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import type { Quat, Vec3 } from '../../engine/contracts.ts';
import { CastHit, castShape } from '../../engine/physics.ts';
import { headingRotation } from '../../engine/vehicles.ts';

const UP = { x: 0, y: 1, z: 0 };
/** Metres from the middle of the largest car that a garage takes. */
const HALF = { x: 1.1, y: 0.6, z: 2.7 } as const;

/** Whether a car would fit there without touching anything. `heading` is clockwise from north. */
export function boxIsFree(physics: PhysicsWorld, { x, y, z }: Readonly<Vec3>, heading: number, groups: number): boolean {
  const turn: Quat = headingRotation(heading, { x: 0, y: 0, z: 0, w: 1 });
  return !castShape(physics, new Cuboid(HALF.x, HALF.y, HALF.z), { x, y: y + 1, z }, turn, UP, 0.01, groups, new CastHit());
}
