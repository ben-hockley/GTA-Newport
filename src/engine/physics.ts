import RAPIER, {
  type Collider,
  type RigidBody,
  type Shape,
  type World as PhysicsWorld,
} from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { Quat, Vec3 } from './contracts.ts';
import { FIXED_STEP } from './loop.ts';

const GRAVITY = -9.81;

/** Loads Rapier and makes an empty world. The game steps it; nothing else may. */
export async function createPhysicsWorld(): Promise<PhysicsWorld> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = FIXED_STEP;
  return world;
}

/** Filled in by `castRay` and `castShape`. Make one and keep it. */
export class CastHit {
  /** What was hit, or null after a miss. */
  collider: Collider | null = null;
  /** How far the ray or shape travelled, in metres. */
  distance = 0;
  /** World position of the contact. */
  readonly point = new Vector3();
  /** Points away from the surface that was hit. */
  readonly normal = new Vector3();
}

// Rapier's own Ray only holds these two.
const ray = { origin: new Vector3(), dir: new Vector3() } as unknown as RAPIER.Ray;

/**
 * Finds the first thing along a line. Returns false, with `hit.collider` null, if there is none.
 *
 * `direction` must be a unit vector. `groups` comes from `queryGroups`. `exclude` is a body to pass
 * through, normally the one that is looking. Colliders added since the last step are not seen yet.
 */
export function castRay(
  world: PhysicsWorld,
  origin: Readonly<Vec3>,
  direction: Readonly<Vec3>,
  maxDistance: number,
  groups: number,
  hit: CastHit,
  exclude?: RigidBody,
): boolean {
  ray.origin = origin;
  ray.dir = direction;
  const found = world.castRayAndGetNormal(
    ray,
    maxDistance,
    true,
    undefined,
    groups,
    undefined,
    exclude,
  );
  hit.collider = found?.collider ?? null;
  if (!found) return false;
  hit.distance = found.timeOfImpact;
  hit.point.copy(origin).addScaledVector(direction, found.timeOfImpact);
  hit.normal.copy(found.normal);
  return true;
}

/** Like `castRay`, but sweeps a shape such as a ball or capsule from `position`. */
export function castShape(
  world: PhysicsWorld,
  shape: Shape,
  position: Readonly<Vec3>,
  rotation: Readonly<Quat>,
  direction: Readonly<Vec3>,
  maxDistance: number,
  groups: number,
  hit: CastHit,
  exclude?: RigidBody,
): boolean {
  const found = world.castShape(
    position,
    rotation,
    direction,
    shape,
    0,
    maxDistance,
    true,
    undefined,
    groups,
    undefined,
    exclude,
  );
  hit.collider = found?.collider ?? null;
  if (!found) return false;
  hit.distance = found.time_of_impact;
  // Rapier gives these two in world space.
  hit.point.copy(found.witness1);
  hit.normal.copy(found.normal1);
  return true;
}
