import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Quat, Vec3 } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import type { RoadVehicle } from './vehicle.ts';

const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
/** How far the ground under a trailer is looked for, above and below that under its tractor. */
const SEARCH = 2.5;
/** Metres between the heights of the road that are remembered, and how many. */
const STEP = 0.5;
const REMEMBERED = 32;
/** The furthest that a trailer folds while it only follows, in radians. */
const FOLD = 1.3;

const [pin, axle, back, turned] = [new Vector3(), new Vector3(), new Vector3(), new Quaternion()];
const FORWARD = new Vector3(0, 0, -1);

/**
 * Holds the halves of an articulated lorry together. In full physics that is a ball joint, and each half stands on its own
 * wheels. While the tractor only follows a line, the trailer is drawn along behind it: its axles go straight towards
 * the coupling, so it cuts corners as a real one does.
 */
export class Coupling {
  readonly tractor: RoadVehicle;
  readonly trailer: RoadVehicle;
  readonly #physics: PhysicsWorld;
  /** From the trailer's coupling back to the middle of its axles. */
  readonly #length: number;
  /** Where the coupling has been, and how high the road was there. The latest is at `#last`. */
  readonly #path = new Float32Array(REMEMBERED * 3);
  #last = 0;
  #known = 0;

  constructor(physics: PhysicsWorld, tractor: RoadVehicle, trailer: RoadVehicle) {
    const [front, rear] = [tractor.handling.hitch, trailer.handling.hitch];
    if (!front || !rear) throw new Error(`The ${tractor.model} cannot pull the ${trailer.model}: both need a hitch`);
    this.tractor = tractor;
    this.trailer = trailer;
    this.#physics = physics;
    this.#length = -rear.z;
    tractor.coupling = trailer.coupling = this;
    this.align();
    const joint = RAPIER.JointData.spherical({ x: 0, y: front.height, z: front.z }, { x: 0, y: rear.height, z: rear.z });
    physics.createImpulseJoint(joint, tractor.body, trailer.body, true);
  }

  other(half: RoadVehicle): RoadVehicle {
    return half === this.tractor ? this.trailer : this.tractor;
  }

  /** Air and cables: brakes and lamps work on both. */
  pass(): void {
    const { tractor, trailer } = this;
    trailer.setControls(tractor.controls);
    trailer.lights.head = tractor.lights.head;
    trailer.lights.indicators = tractor.lights.indicators;
  }

  /** Puts the trailer straight behind the tractor, on the ground. */
  align(): void {
    const { tractor, trailer } = this;
    this.#known = 0;
    this.#pin(tractor.position, tractor.rotation);
    back.copy(FORWARD).negate().applyQuaternion(tractor.rotation).setY(0).normalize();
    axle.copy(pin).addScaledVector(back, this.#length);
    const from = { x: axle.x, y: pin.y + SEARCH, z: axle.z };
    const hit = this.#physics.castRay(new RAPIER.Ray(from, DOWN), SEARCH * 2, true, undefined, GROUND);
    if (hit) axle.y = from.y - hit.timeOfImpact;
    trailer.set(axle, turned.setFromUnitVectors(FORWARD, back.copy(pin).sub(axle).normalize()));
  }

  /** The tractor has been told to be here after this step: the trailer comes along. */
  trail(position: Readonly<Vec3>, rotation: Readonly<Quat>): void {
    const { trailer } = this;
    this.#pin(position, rotation);
    this.#remember();
    back.copy(FORWARD).negate().applyQuaternion(turned.copy(rotation));
    const rise = back.y / Math.max(Math.hypot(back.x, back.z), 0.01);
    const straight = Math.atan2(back.x, back.z);
    const now = Math.atan2(trailer.position.x - pin.x, trailer.position.z - pin.z);
    const folded = Math.max(-FOLD, Math.min(FOLD, Math.atan2(Math.sin(now - straight), Math.cos(now - straight))));
    axle.set(pin.x + Math.sin(straight + folded) * this.#length, 0, pin.z + Math.cos(straight + folded) * this.#length);
    axle.y = this.#heightBehind(pin.y + rise * this.#length);
    trailer.follow(axle, back.copy(pin).sub(axle).normalize());
  }

  /** The ground below the coupling. */
  #pin(position: Readonly<Vec3>, rotation: Readonly<Quat>): void {
    pin.set(0, 0, this.tractor.handling.hitch?.z ?? 0).applyQuaternion(turned.copy(rotation)).add(position);
  }

  #remember(): void {
    const path = this.#path;
    if (this.#known > 0 && Math.hypot(pin.x - (path[this.#last * 3] ?? 0), pin.z - (path[this.#last * 3 + 2] ?? 0)) < STEP) return;
    this.#last = (this.#last + 1) % REMEMBERED;
    this.#known = Math.min(REMEMBERED, this.#known + 1);
    path[this.#last * 3] = pin.x;
    path[this.#last * 3 + 1] = pin.y;
    path[this.#last * 3 + 2] = pin.z;
  }

  /** How high the road was where the coupling passed a trailer's length ago, or a guess if it has not come that far. */
  #heightBehind(guess: number): number {
    const path = this.#path;
    let [x, y, z, along] = [pin.x, pin.y, pin.z, 0];
    for (let i = 0; i < this.#known; i++) {
      const k = ((this.#last - i + REMEMBERED) % REMEMBERED) * 3;
      const [px, py, pz] = [path[k] ?? 0, path[k + 1] ?? 0, path[k + 2] ?? 0];
      const step = Math.hypot(px - x, pz - z);
      if (along + step >= this.#length) return y + ((py - y) * (this.#length - along)) / step;
      along += step;
      [x, y, z] = [px, py, pz];
    }
    // Fades from the guess to what it knows, so that nothing jumps.
    return along > 0 ? y + ((guess - pin.y) * (this.#length - along)) / this.#length : guess;
  }
}
