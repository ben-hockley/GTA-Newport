/** Where the player will stand when the game is loaded. */
import { actors } from '../../engine/actors.ts';
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { record } from '../../engine/saves.ts';
import { vehicles } from '../../engine/vehicles.ts';

export interface Place extends Readonly<Vec3> {
  /** Radians to the left of north. */
  readonly heading: number;
}

const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
/** The edges of the map, in metres. */
const EDGES = { x: [-1150, 1350], y: [-50, 400], z: [-800, 1550] } as const;
/** Metres below the feet, and below the middle of a vehicle, in which the ground must be. */
const [STANDING, DRIVING] = [0.4, 2];

const hit = new CastHit();
const from = { x: 0, y: 0, z: 0 };

/** Where the ground is below a point, if it is firm and stays where it is. */
function groundBelow(world: World, { x, y, z }: Readonly<Vec3>, reach: number): number | undefined {
  from.x = x;
  from.y = y + 0.5;
  from.z = z;
  if (!castRay(world.physics, from, DOWN, reach + 0.5, GROUND, hit)) return undefined;
  // The gondola of the Transporter Bridge will be somewhere else.
  return (hit.collider?.parent()?.isFixed() ?? true) ? hit.point.y : undefined;
}

/** Where the player is now, or undefined if nobody could stand there: in the air, in the water or on something that moves. */
export function placeOf(world: World): Place | undefined {
  const transform = world.get(world.player, 'transform');
  if (!transform) return undefined;
  const { position, rotation: { x, y, z, w } } = transform;
  // Whoever sits in a vehicle has its transform.
  const driving = 'entity' in transform && vehicles.of(transform.entity as EntityId) !== undefined;
  const actor = actors.of(world.player);
  if (!driving && !actor?.ready) return undefined;
  const ground = groundBelow(world, position, driving ? DRIVING : STANDING);
  if (ground === undefined) return undefined;
  const heading = driving ? Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) : (actor?.heading ?? 0);
  return { x: position.x, y: ground, z: position.z, heading };
}

/** Undefined if it is not on the map. */
export function readPlace(data: unknown): Place | undefined {
  const { x, y, z, heading } = record(data);
  const within = (value: unknown, [least, most]: readonly [number, number]): value is number => typeof value === 'number' && value >= least && value <= most;
  if (!within(x, EDGES.x) || !within(y, EDGES.y) || !within(z, EDGES.z)) return undefined;
  return { x, y, z, heading: typeof heading === 'number' && Number.isFinite(heading) ? heading : 0 };
}

/** Whether the player stands there, and the ground is below them. */
export function standsAt(world: World, place: Readonly<Vec3>): boolean {
  const at = world.get(world.player, 'transform')?.position;
  return at !== undefined && Math.hypot(at.x - place.x, at.z - place.z) < 3 && groundBelow(world, at, 1) !== undefined;
}
