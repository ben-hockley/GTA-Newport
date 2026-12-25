/** People who come off a motorbike. */
import { Vector3 } from 'three/webgpu';
import type { Actor } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import { ragdolls } from '../../engine/ragdolls.ts';

/** Metres a second upwards for each one that they were going, up to the most of it. */
const [UP, HIGHEST] = [0.16, 3.4];
/** From the seat to the ground under someone's feet, were they standing in it. */
const LOWER = 0.4;

const [feet, velocity] = [new Vector3(), new Vector3()];

/** Lets go of someone who has been held on a seat. They fly on with this speed, limp. */
export function throwOff(actor: Actor, { x, y, z }: Readonly<Vec3>): void {
  const { position, quaternion } = actor.object;
  velocity.set(x, Math.max(0, y) + Math.min(HIGHEST, 0.6 + Math.hypot(x, z) * UP), z);
  feet.copy(position);
  feet.y += LOWER * 0.5;
  actor.release({ feet, heading: 2 * Math.atan2(quaternion.y, quaternion.w), velocity });
  ragdolls.drop(actor.entity, { velocity });
}
