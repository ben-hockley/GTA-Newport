/** Finds a place outside a vehicle that someone can get to and stand on. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Actor } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay, castShape } from '../../engine/physics.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { Footprint } from './route.ts';

const SOLID = queryGroups('static', 'vehicles');
const DOWN = { x: 0, y: -1, z: 0 };
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
/** Height of the chest above the feet. */
const CHEST = 1.05;
/** Someone climbs down this far, and steps up this high. */
const LOWER = 1.1;
const HIGHER = 0.55;
/** The upward part of the normal of the steepest ground that can be stood on. */
const STEEPEST = 0.66;

export class ExitFinder {
  readonly #physics: PhysicsWorld;
  readonly #hit = new CastHit();
  readonly #ball = new RAPIER.Ball(0.22);
  readonly #from = new Vector3();
  readonly #to = new Vector3();
  readonly #way = new Vector3();
  readonly #turn = new Quaternion();

  constructor(physics: PhysicsWorld) {
    this.#physics = physics;
  }

  /**
   * Whether someone can get from the seat to a place beside the vehicle, given in its space, and stand there. `out` is
   * where their feet then are, in the world. Without `standing` it is enough that there is room, as for someone who jumps.
   */
  check(actor: Actor, vehicle: Vehicle, seat: Readonly<Vec3>, x: number, z: number, out: Vector3, standing = true): boolean {
    const [from, to, way, hit] = [this.#from, this.#to, this.#way, this.#hit];
    this.#turn.copy(vehicle.rotation);
    // Level with the middle of the car, whichever way that leans.
    from.set(seat.x, Math.max(0.9, seat.y + 0.25), seat.z).applyQuaternion(this.#turn).add(vehicle.position);
    to.set(x, 0.1, z).applyQuaternion(this.#turn).add(vehicle.position);
    const ground = to.y;
    to.y = Math.max(from.y, ground + CHEST);
    from.y = to.y;
    way.subVectors(to, from);
    const distance = way.length();
    if (distance > 1e-3) {
      way.divideScalar(distance);
      if (castShape(this.#physics, this.#ball, from, UPRIGHT, way, distance, SOLID, hit, vehicle.body)) return false;
    }
    const reach = to.y - ground + (standing ? LOWER : 0.05);
    if (castRay(this.#physics, to, DOWN, reach, SOLID, hit)) {
      if (hit.normal.y < STEEPEST) return false;
      if (hit.point.y - ground > HIGHER) return false;
      out.copy(hit.point);
      // On a slope the round end of the body needs a little more room.
      out.y += 0.03;
    } else {
      if (standing) return false;
      out.set(to.x, ground + 0.1, to.z);
    }
    return actor.fits(out);
  }

  /** Anywhere at all round the vehicle, or on its roof. */
  anywhere(actor: Actor, vehicle: Vehicle, seat: Readonly<Vec3>, size: Footprint, height: number, out: Vector3): boolean {
    for (const standing of [true, false]) {
      for (const far of [0.5, 0.9, 1.5]) {
        for (const side of [1, -1]) {
          for (const z of [seat.z, seat.z + 0.8, seat.z - 0.8, size.z * 0.8, -size.z * 0.8]) {
            if (this.check(actor, vehicle, seat, side * (size.x + far), z, out, standing)) return true;
          }
          if (this.check(actor, vehicle, seat, 0, side * (size.z + far), out, standing)) return true;
        }
      }
    }
    return this.#above(actor, vehicle, height, out);
  }

  /** On top of it: through the window, when both doors are blocked. */
  #above(actor: Actor, vehicle: Vehicle, height: number, out: Vector3): boolean {
    const from = this.#from.copy(vehicle.position);
    from.y += 0.9;
    // Nothing but the vehicle may be between it and them.
    const up = height + 0.9;
    if (castRay(this.#physics, from, { x: 0, y: 1, z: 0 }, up + 1, SOLID, this.#hit, vehicle.body)) return false;
    from.y += up;
    if (!castRay(this.#physics, from, DOWN, up + 1, SOLID, this.#hit) || this.#hit.normal.y < STEEPEST) return false;
    out.copy(this.#hit.point).y += 0.03;
    return actor.fits(out);
  }
}
