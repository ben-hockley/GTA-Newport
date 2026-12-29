import RAPIER, { CoefficientCombineRule, type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Quat, Vec3 } from '../../engine/contracts.ts';
import { collisionGroups, queryGroups } from '../../engine/layers.ts';
import { blocksOf, type Block, type CarKind, doorBlocks, DOOR, DOORS, FLOOR, WIDE } from './cars.ts';

/** Where the point of the nose is, to the right of the middle. */
const TIP = 0.35;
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
    if (kind === 'cab' || kind === 'loco') this.#plough(kind === 'cab' ? 9.95 : 10.1);
    if (kind === 'cab' || kind === 'coach') for (const { side, block } of doorBlocks()) this.#doors.push({ side, collider: this.#add(block) });
  }

  #add([x0, x1, y0, y1, z0, z1]: Block): Collider {
    return this.#physics.createCollider(
      RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(SOLID).setFriction(0.9),
      this.rigid,
    );
  }

  /** The nose is a wedge, sharper on one side, so that what it hits slides off and is not pushed along for ever. */
  #plough(front: number): void {
    const points: number[] = [];
    for (const y of [0.4, 2.3]) for (const [x, z] of [[-WIDE, 0.1], [TIP, -0.75], [WIDE, 0.1], [WIDE, 1], [-WIDE, 1]] as const) points.push(x, y, z - front);
    const hull = RAPIER.ColliderDesc.convexHull(Float32Array.from(points));
    if (hull) this.#physics.createCollider(hull.setCollisionGroups(SOLID).setFriction(0).setFrictionCombineRule(CoefficientCombineRule.Min), this.rigid);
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
