/** A flat world to drive on, without a page. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { DriveControls, EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';

export const KMH = 1 / 3.6;
const UP = new Vector3(0, 1, 0);

export class ProvingGround {
  readonly fleet: Fleet;
  readonly physics: RAPIER.World;

  private constructor(physics: RAPIER.World) {
    this.physics = physics;
    let last = 0;
    this.fleet = new Fleet({
      physics,
      createEntity: () => ++last as EntityId,
      destroyEntity: () => undefined,
      attach: () => undefined,
    });
  }

  /** `slope` is in radians, uphill to the north. `top` is the height of the ground. */
  static async create(surface = 'asphalt', slope = 0, top = 0): Promise<ProvingGround> {
    const own = new ProvingGround(await createPhysicsWorld());
    own.box(surface, [6000, 0.5, 6000], [0, top - 0.5, 0], slope);
    own.physics.step();
    return own;
  }

  box(surface: string, half: readonly [number, number, number], at: readonly [number, number, number], pitch = 0): void {
    const body = this.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at).setRotation({ x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }));
    body.userData = { surface };
    this.physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups('static')), body);
  }

  /** Runs for a time, or until `each` returns false. */
  run(seconds: number, each?: (time: number) => boolean | undefined): number {
    const steps = Math.round(seconds / FIXED_STEP);
    for (let i = 0; i < steps; i++) {
      this.fleet.step(FIXED_STEP);
      this.physics.step();
      this.fleet.settle();
      if (each?.((i + 1) * FIXED_STEP) === false) return (i + 1) * FIXED_STEP;
    }
    return seconds;
  }
}

export const controls = (part: Partial<DriveControls> = {}): DriveControls => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, ...part });

/** Degrees between the body's up and the world's. */
export const lean = (vehicle: RoadVehicle): number => (new Vector3(0, 1, 0).applyQuaternion(vehicle.rotation).angleTo(UP) * 180) / Math.PI;

/** Degrees between where it points and where it goes, up to 180. */
export function drift(vehicle: RoadVehicle): number {
  const forward = new Vector3(0, 0, -1).applyQuaternion(vehicle.rotation);
  return (forward.angleTo(new Vector3().copy(vehicle.velocity)) * 180) / Math.PI;
}
