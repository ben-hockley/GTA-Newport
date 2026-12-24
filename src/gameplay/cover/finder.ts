/** Looks for things to hide behind: walls, vehicles and street furniture. */
import type { Collider, RigidBody, World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';

/** From the wall to the middle of whoever leans on it, in metres. */
export const LEAN = 0.37;
/** Heights above the feet at which it must be solid: to crouch behind, and to stand behind. */
const LOW = 0.55;
const BROW = 0.7;
const TALL = 1.55;
/** Half the width that it must have. */
const HALF = 0.13;
const SOLID = queryGroups('static', 'vehicles');

export interface Spot {
  /** On the face of the cover, at the height of the feet. */
  readonly at: Vector3;
  /** Level, and away from the cover. */
  readonly out: Vector3;
  /** Tall enough to stand behind. */
  tall: boolean;
  collider: Collider | null;
}
export const createSpot = (): Spot => ({ at: new Vector3(), out: new Vector3(), tall: false, collider: null });

export class CoverFinder {
  readonly #physics: PhysicsWorld;
  readonly #hit = new CastHit();
  readonly #from = new Vector3();
  readonly #way = new Vector3();

  constructor(physics: PhysicsWorld) {
    this.#physics = physics;
  }

  /** Distance to something solid at a height above the feet, or Infinity. Leaves the rest in `#hit`. */
  #probe(feet: Readonly<Vec3>, aside: number, height: number, way: Readonly<Vec3>, reach: number, body?: RigidBody): number {
    this.#from.set(feet.x - way.z * aside, feet.y + height, feet.z + way.x * aside);
    return castRay(this.#physics, this.#from, way, reach, SOLID, this.#hit, body) ? this.#hit.distance : Infinity;
  }

  /** The nearest cover along a level unit vector. */
  find(feet: Readonly<Vec3>, way: Readonly<Vec3>, reach: number, out: Spot, body?: RigidBody): boolean {
    const hit = this.#hit;
    const near = this.#probe(feet, 0, LOW, way, reach, body);
    if (near === Infinity || Math.abs(hit.normal.y) > 0.4) return false;
    const { collider } = hit;
    out.out.copy(hit.normal).setY(0).normalize();
    out.at.copy(hit.point).setY(feet.y);
    // Something that is not across the way is not hidden behind.
    if (out.out.dot(way) > -0.25) return false;
    // Straight at it from where someone would lean.
    this.#way.copy(out.out).negate();
    const lean = place.copy(out.at).addScaledVector(out.out, LEAN);
    for (const aside of [-HALF, HALF]) if (this.#probe(lean, aside, LOW, this.#way, LEAN + 0.3, body) === Infinity) return false;
    if (this.#probe(lean, 0, BROW, this.#way, LEAN + 0.35, body) === Infinity) return false;
    out.tall = this.#probe(lean, 0, TALL, this.#way, LEAN + 0.35, body) < Infinity;
    out.collider = collider;
    return true;
  }

  /** Whether the cover goes on `aside` metres to the left of someone who looks away from it. */
  covers(feet: Readonly<Vec3>, out: Readonly<Vec3>, aside: number, tall: boolean, body?: RigidBody): boolean {
    this.#way.set(-out.x, 0, -out.z);
    return this.#probe(feet, aside, tall ? TALL : LOW, this.#way, LEAN + 0.55, body) < Infinity;
  }

  /** How far it is to the end of the cover on one side: 1 is left and -1 right, as above. `most` if it goes on. */
  end(feet: Readonly<Vec3>, out: Readonly<Vec3>, side: number, tall: boolean, most: number, body?: RigidBody): number {
    for (let aside = 0; aside < most; aside += 0.08) if (!this.covers(feet, out, aside * side, tall, body)) return aside;
    return most;
  }

  /** Whether nothing solid is in the way of someone who moves `metres` along a level unit vector. */
  free(feet: Readonly<Vec3>, way: Readonly<Vec3>, metres: number, body?: RigidBody): boolean {
    return this.#probe(feet, 0, 1, way, metres + 0.3, body) === Infinity;
  }
}
const place = new Vector3();
