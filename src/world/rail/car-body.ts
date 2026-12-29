import RAPIER, { type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Quat, Vec3 } from '../../engine/contracts.ts';
import { collisionGroups, queryGroups } from '../../engine/layers.ts';
import { blocksOf, type Block, type CarKind, doorBlocks, DOOR, DOORS, FLOOR, WIDE } from './cars.ts';

const SOLID = collisionGroups('static');
const RIDERS = queryGroups('characters', 'ragdolls', 'vehicles');
const [spot, turn] = [new Vector3(), new Quaternion()];

/** The solid side of one car. It only exists while the player is near. */
export class CarBody {
  readonly rigid: RigidBody;
  readonly #physics: PhysicsWorld;
  readonly #doors: { readonly side: 1 | -1; readonly collider: Collider }[] = [];
  /** Where nobody may be when the doors close. */
  readonly #between = new RAPIER.Cuboid(0.24, 0.8, DOOR - 0.1);
  readonly #last = new Vector3();

  constructor(physics: PhysicsWorld, kind: CarKind, position: Readonly<Vec3>, rotation: Readonly<Quat>, moves = true) {
    this.#physics = physics;
    const desc = moves ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.fixed();
    this.rigid = physics.createRigidBody(desc.setTranslation(position.x, position.y, position.z).setRotation(rotation));
    this.rigid.userData = { surface: 'metal' };
    this.#last.copy(position);
    for (const block of blocksOf(kind)) this.#add(block);
    if (kind === 'cab' || kind === 'coach') for (const { side, block } of doorBlocks()) this.#doors.push({ side, collider: this.#add(block) });
  }

  #add([x0, x1, y0, y1, z0, z1]: Block): Collider {
    return this.#physics.createCollider(
      RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(SOLID).setFriction(0.9),
      this.rigid,
    );
  }

  /** Call before the physics step. `open` is the side whose doors are open, as this car sees it, or 0. */
  update(position: Readonly<Vec3>, rotation: Readonly<Quat>, open: number): void {
    // What does not move must not be told to, or nothing on it could ever come to rest.
    if (this.#last.x !== position.x || this.#last.z !== position.z) {
      this.#last.copy(position);
      this.rigid.setNextKinematicTranslation(position);
      this.rigid.setNextKinematicRotation(rotation);
    }
    for (const { side, collider } of this.#doors) if (collider.isEnabled() !== (side !== open)) collider.setEnabled(side !== open);
  }

  /** Whether anyone stands in a doorway of one side. */
  blocked(side: number): boolean {
    turn.copy(this.rigid.rotation());
    return DOORS.some((z) => {
      spot.set(side * (WIDE - 0.05), FLOOR + 0.95, z).applyQuaternion(turn).add(this.rigid.translation());
      return this.#physics.intersectionWithShape(spot, turn, this.#between, undefined, RIDERS) !== null;
    });
  }

  dispose(): void {
    this.#physics.removeRigidBody(this.rigid);
  }
}
