/**
 * The player as a solid: a capsule that slides along walls, walks up steps and never ends up inside anything.
 *
 * The capsule that is tested against the world begins `STEP` above the feet. A ball that is dropped from there finds
 * the ground. So kerbs, stairs and rubble need no code of their own: the ball rolls up on to them.
 */
import RAPIER, { type Collider, type RigidBody, type Shape, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { collisionGroups, Layer, queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay, castShape } from '../../engine/physics.ts';

export const RADIUS = 0.3;
/** Highest step that is walked up, in metres. */
export const STEP = 0.35;
export const STANDING = 1.8;
export const CROUCHING = 1.25;
/** Room kept between the capsule and what it touches. */
const SKIN = 0.015;
/** Ground steeper than about 50 degrees is slid down. This is the upward part of its normal. */
const WALKABLE = 0.64;
const BALL = 0.25;
const SOLID = queryGroups('static', 'vehicles', 'characters');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
const UP = { x: 0, y: 1, z: 0 };

/** The capsule from `STEP` to `height`, and how high its middle is above the feet. */
interface Form {
  readonly shape: Shape;
  readonly middle: number;
}
const form = (height: number): Form => ({ shape: new RAPIER.Capsule((height - STEP) / 2 - RADIUS, RADIUS), middle: (height + STEP) / 2 });

export class CharacterBody {
  /** Where the feet are, in the world. */
  readonly position = new Vector3();
  readonly rigid: RigidBody;
  /** What `findGround` found: how the ground faces, and what it is. */
  readonly normal = new Vector3(0, 1, 0);
  groundHeight = 0;
  ground: Collider | null = null;
  /** The last thing that `slide` ran into. */
  touched: Collider | null = null;
  low = false;

  readonly physics: PhysicsWorld;
  readonly #collider: Collider;
  readonly #standing = form(STANDING);
  readonly #crouching = form(CROUCHING);
  readonly #ball = new RAPIER.Ball(BALL);
  readonly #hit = new CastHit();
  readonly #centre = new Vector3();
  readonly #left = new Vector3();
  readonly #direction = new Vector3();
  readonly #facing = new Vector3();
  readonly #before = new Vector3();
  readonly #from = new Vector3();
  readonly #overlaps: Collider[] = [];
  readonly #collect = (collider: Collider): boolean => {
    this.#overlaps.push(collider);
    return this.#overlaps.length < 12;
  };

  constructor(physics: PhysicsWorld, entity: EntityId) {
    this.physics = physics;
    this.rigid = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.rigid.userData = { entity };
    this.#collider = physics.createCollider(
      RAPIER.ColliderDesc.capsule(STANDING / 2 - RADIUS, RADIUS)
        .setTranslation(0, STANDING / 2, 0)
        .setCollisionGroups(collisionGroups('characters'))
        // Vehicles notice the player but do not stop dead: a kinematic body would be like a wall to them.
        .setSolverGroups((collisionGroups('characters') & ~Layer.vehicles) >>> 0),
      this.rigid,
    );
  }

  get #form(): Form {
    return this.low ? this.#crouching : this.#standing;
  }

  /** Whether the player takes part in the world. Not while they sit in a vehicle. */
  set enabled(enabled: boolean) {
    this.#collider.setEnabled(enabled);
  }

  /** Tells the physics world where the body is. Call it once a step. */
  commit(jumped = false): void {
    if (jumped) this.rigid.setTranslation(this.position, true);
    else this.rigid.setNextKinematicTranslation(this.position);
  }

  /** Crouches or stands up. Returns false if there is no room to stand. */
  setLow(low: boolean): boolean {
    if (low === this.low) return true;
    if (!low && !this.fits(this.position, false)) return false;
    this.low = low;
    const height = low ? CROUCHING : STANDING;
    this.#collider.setHalfHeight(height / 2 - RADIUS);
    this.#collider.setTranslationWrtParent({ x: 0, y: height / 2, z: 0 });
    return true;
  }

  /** Whether someone could be at a place. */
  fits(feet: Readonly<Vec3>, low = this.low): boolean {
    const { shape, middle } = low ? this.#crouching : this.#standing;
    this.#from.set(feet.x, feet.y + middle, feet.z);
    return this.physics.intersectionWithShape(this.#from, UPRIGHT, shape, undefined, SOLID, undefined, this.rigid) === null;
  }

  /** Moves the capsule in a straight line without sliding. Returns whether something is in the way; see `hit`. */
  sweep(from: Readonly<Vec3>, direction: Readonly<Vec3>, distance: number, hit: CastHit, low = this.low): boolean {
    const { shape, middle } = low ? this.#crouching : this.#standing;
    this.#from.set(from.x, from.y + middle, from.z);
    return castShape(this.physics, shape, this.#from, UPRIGHT, direction, distance, SOLID, hit, this.rigid);
  }

  /** Drops a ball. `from` is its middle. */
  drop(from: Readonly<Vec3>, ball: Shape, distance: number, hit: CastHit): boolean {
    return castShape(this.physics, ball, from, UPRIGHT, DOWN, distance, SOLID, hit, this.rigid);
  }

  /** Moves by this much, sliding along what is in the way. `upright` turns slopes into walls, for walking. */
  slide(x: number, y: number, z: number, upright: boolean): void {
    const [left, direction, facing, hit] = [this.#left.set(x, y, z), this.#direction, this.#facing, this.#hit];
    this.touched = null;
    let corner = false;
    for (let i = 0; i < 5; i++) {
      const length = left.length();
      if (length < 1e-5) return;
      direction.copy(left).divideScalar(length);
      if (!this.sweep(this.position, direction, length + SKIN, hit)) {
        this.position.add(left);
        return;
      }
      this.touched = hit.collider;
      facing.copy(hit.normal);
      const towards = -direction.dot(facing);
      if (towards < 1e-3) {
        // It only brushes past. Make a little room and try again.
        this.position.addScaledVector(facing, SKIN / 2);
        continue;
      }
      const travel = Math.min(length, hit.distance);
      this.position.addScaledVector(direction, travel);
      left.multiplyScalar(1 - travel / length);
      if (upright && Math.hypot(facing.x, facing.z) > 0.05) facing.setY(0).normalize();
      // Always the same room, so that sliding along a wall never touches it.
      this.position.addScaledVector(facing, Math.max(0, SKIN - (hit.distance - travel) * towards));
      left.addScaledVector(facing, -Math.min(0, left.dot(facing)));
      if (corner && left.dot(this.#before) < -1e-6) {
        // Between two walls, only the way along both is left.
        this.#before.cross(facing);
        const size = this.#before.lengthSq();
        if (size < 1e-6) return;
        left.copy(this.#before.multiplyScalar(left.dot(this.#before) / size));
        if (upright) left.y = 0;
      }
      this.#before.copy(facing);
      corner = true;
    }
  }

  /**
   * Moves along with something else, without sliding. Other things that are moved by the game are not in the way: they
   * go somewhere too in this step, such as the next car of the same train. Returns whether nothing was.
   */
  carry(by: Readonly<Vector3>, carrier: RigidBody): boolean {
    const length = by.length();
    if (length < 1e-6) return true;
    const { shape, middle } = this.#form;
    this.#from.copy(this.position).y += middle;
    const hit = this.physics.castShape(this.#from, UPRIGHT, this.#direction.copy(by).divideScalar(length), shape, 0, length + SKIN, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, SOLID, undefined, carrier);
    this.position.addScaledVector(this.#direction, hit ? Math.max(0, Math.min(length, hit.time_of_impact - SKIN)) : length);
    return !hit;
  }

  /** Pushes the body out of anything that it is in, such as a car that has driven into it. Returns whether it is free. */
  separate(): boolean {
    const { shape, middle } = this.#form;
    for (let i = 0; i < 6; i++) {
      this.#overlaps.length = 0;
      this.#centre.copy(this.position).y += middle;
      this.physics.intersectionsWithShape(this.#centre, UPRIGHT, shape, this.#collect, undefined, SOLID, undefined, this.rigid);
      if (this.#overlaps.length === 0) return true;
      for (const collider of this.#overlaps) {
        this.#centre.copy(this.position).y += middle;
        const contact = collider.contactShape(shape, this.#centre, UPRIGHT, 0);
        if (!contact || contact.distance >= 0) continue;
        this.position.addScaledVector(this.#facing.copy(contact.normal1), SKIN - contact.distance);
      }
    }
    this.#overlaps.length = 0;
    return this.fits(this.position);
  }

  /**
   * Looks for ground, from a step above the feet to `below` them. Fills in `groundHeight`, `ground` and `normal`, and
   * returns whether it can be walked on, is too steep, or is not there.
   */
  findGround(below: number): 'walkable' | 'steep' | 'none' {
    const hit = this.#hit;
    const from = this.#from.copy(this.position);
    from.y += STEP + BALL;
    this.ground = null;
    if (!this.drop(from, this.#ball, STEP + below, hit)) return 'none';
    this.groundHeight = this.position.y + STEP - hit.distance;
    this.ground = hit.collider;
    this.normal.copy(hit.normal);
    if (hit.normal.y >= WALKABLE) return 'walkable';
    // The ball may be touching the edge of something flat, such as a stair.
    const [px, py, pz] = [hit.point.x, hit.point.y, hit.point.z];
    const [ox, oz] = [px - from.x, pz - from.z];
    const out = Math.hypot(ox, oz);
    if (out > 1e-4) {
      from.set(px + (ox / out) * 0.03, py + 0.06, pz + (oz / out) * 0.03);
      if (this.#flatBelow(from, 0.14)) return 'walkable';
    }
    // Or leaning on a steep bank while there is level ground below its middle.
    from.copy(this.position).y += STEP;
    if (this.#flatBelow(from, this.position.y + STEP - this.groundHeight + 0.12)) return 'walkable';
    return 'steep';
  }

  #flatBelow(from: Vector3, distance: number): boolean {
    if (!castRay(this.physics, from, DOWN, distance, SOLID, this.#hit, this.rigid) || this.#hit.normal.y < WALKABLE) return false;
    this.normal.copy(this.#hit.normal);
    return true;
  }

  /** Puts the feet at a height. Returns false, and does nothing, if a ceiling is in the way. */
  setHeight(y: number): boolean {
    const rise = y - this.position.y;
    if (rise > 0 && this.sweep(this.position, UP, rise + SKIN, this.#hit)) return false;
    this.position.y = y;
    return true;
  }

  dispose(): void {
    this.physics.removeRigidBody(this.rigid);
  }
}
