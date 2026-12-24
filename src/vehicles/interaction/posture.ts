/** Someone in their seat: hands on the wheel, and feet at the pedals. */
import { Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { Actor, LimbTarget } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { isModel, type Look, LOOKS } from '../visual/catalogue.ts';
import { type Cabin, CABINS } from './cabins.ts';
import { footwell, seated, seatedHips, type Stand } from './paths.ts';

/** Where the hands hold the rim while the wheel is straight, in radians up from the middle: ten to two. */
const HOLD = 0.42;
/** How much of the wheel's turn the wrists make too. */
const WRIST = 0.55;
/** The brake is this far to the left of the accelerator. */
const BRAKE = 0.13;
const UP = new Vector3(0, 1, 0);

interface Limb extends LimbTarget {
  readonly position: Vector3;
  readonly grip: boolean;
  readonly fist: { readonly along: Vector3; readonly thumb: Vector3 };
}
const createLimb = (): Limb => ({ position: new Vector3(), grip: true, fist: { along: new Vector3(), thumb: new Vector3() } });

/** The middle of the rim at an angle, anticlockwise from the driver's right, in the vehicle's space. */
export function rimAt({ steering: { at, tilt } }: Look, radius: number, angle: number, out: Vector3): Vector3 {
  const lean = (tilt * Math.PI) / 180;
  const high = Math.sin(angle) * radius;
  return out.set(at.x + Math.cos(angle) * radius, at.y + Math.cos(lean) * high, at.z - Math.sin(lean) * high);
}

/** How far the steering wheel is turned, anticlockwise as the driver sees it. */
export const wheelTurn = (vehicle: Vehicle, { steering }: Look): number => -(vehicle.wheels[0]?.steer ?? 0) * steering.ratio;

const [first, second, middle] = [new Vector3(), new Vector3(), new Vector3()];
const heading = new Quaternion();
const stand: Stand = { x: 0, y: 0, z: 0, heading: 0 };

/** One for each person in a vehicle. */
export class Posture {
  readonly #hands = [createLimb(), createLimb()] as const;
  readonly #ankles = [{ position: new Vector3() }, { position: new Vector3() }] as const;
  readonly #hips = new Vector3();
  readonly #eyes = new Vector3();
  #braking = 0;

  /** Where someone is, in the vehicle's space, to where they are drawn. `body` is the vehicle in this frame. */
  static place(actor: Actor, body: Object3D, at: Readonly<Stand>): void {
    actor.object.position.set(at.x, at.y, at.z).applyQuaternion(body.quaternion).add(body.position);
    actor.object.quaternion.copy(body.quaternion).multiply(heading.setFromAxisAngle(UP, at.heading));
  }

  /** Call once a frame. `shift` moves them within the vehicle, such as from one seat to the other. */
  sit(actor: Actor, vehicle: Vehicle, body: Object3D, seat: number, dt: number, shift?: Readonly<Vec3>): void {
    if (!isModel(vehicle.model)) return;
    const cabin = CABINS[vehicle.model];
    const hips = cabin.seats[seat];
    if (!hips) return;
    const { animator } = actor;
    animator.mode = 'seat';
    animator.hips = seatedHips(actor, this.#hips);
    animator.velocity.copy(vehicle.velocity);
    seated(actor, hips, stand);
    if (shift) {
      stand.x += shift.x;
      stand.y += shift.y;
      stand.z += shift.z;
    }
    Posture.place(actor, body, stand);
    const drives = seat === 0 && !shift;
    if (drives) this.#drive(actor, vehicle, cabin, body, dt);
    else {
      this.rest(actor);
      if (!shift) this.plant(animator, cabin, body, seat);
    }
  }

  /** Both feet on the floor in front of the seat. */
  plant(animator: Actor['animator'], cabin: Cabin, body: Object3D, seat: number): void {
    for (const foot of [0, 1] as const) {
      footwell(cabin, seat, foot, this.#ankles[foot].position);
      this.step(animator, foot, body);
    }
  }

  /** A place of the vehicle's space to work out for a foot, for `step`. */
  ankle(foot: 0 | 1): Vector3 {
    return this.#ankles[foot].position;
  }

  /** Puts a foot where `ankle` says. */
  step(animator: Actor['animator'], foot: 0 | 1, body: Object3D): void {
    const ankle = this.#ankles[foot];
    ankle.position.applyQuaternion(body.quaternion).add(body.position);
    animator.ankles[foot] = ankle;
  }

  /** Lets go of everything. */
  rest({ animator }: Actor): void {
    animator.hands[0] = animator.hands[1] = animator.ankles[0] = animator.ankles[1] = undefined;
    animator.lookAt = undefined;
  }

  #drive({ animator }: Actor, vehicle: Vehicle, cabin: Cabin, body: Object3D, dt: number): void {
    if (!isModel(vehicle.model)) return;
    this.holdWheel(animator, vehicle, body);
    const braking = vehicle.lights.brake ? 1 : 0;
    this.#braking += (braking - this.#braking) * (1 - Math.exp(-dt * 14));
    const [rest, pedal] = this.#ankles;
    this.#put(rest.position, cabin.rest, 0, body);
    this.#put(pedal.position, cabin.pedal, -BRAKE * this.#braking, body);
    animator.ankles[0] = rest;
    animator.ankles[1] = pedal;
    // Into the bend.
    const steer = vehicle.wheels[0]?.steer ?? 0;
    animator.lookAt = this.#eyes.set((cabin.seats[0]?.x ?? 0) + Math.sin(steer * 1.4) * 12, (cabin.seats[0]?.y ?? 0) + 0.6, -Math.cos(steer * 1.4) * 12).applyQuaternion(body.quaternion).add(body.position);
  }

  /** Both fists round the rim, and round with it. */
  holdWheel(animator: Actor['animator'], vehicle: Vehicle, body: Object3D): void {
    if (!isModel(vehicle.model)) return;
    const [look, { rim }] = [LOOKS[vehicle.model], CABINS[vehicle.model]];
    const turn = wheelTurn(vehicle, look);
    this.#hands.forEach((hand, side) => {
      const own = side === 0 ? Math.PI - HOLD : HOLD;
      const { position, fist } = hand;
      rimAt(look, rim, own + turn, position).applyQuaternion(body.quaternion).add(body.position);
      // The thumb lies along the rim, and the knuckles point away from the driver.
      const angle = own + turn * WRIST;
      rimAt(look, 1, angle + 0.01, first);
      rimAt(look, 1, angle - 0.01, second);
      fist.thumb.subVectors(first, second).multiplyScalar(side === 0 ? -1 : 1).normalize();
      rimAt(look, 1, 0, first);
      rimAt(look, 1, Math.PI / 2, second);
      const { x, y, z } = look.steering.at;
      middle.set(x, y, z);
      first.sub(middle);
      second.sub(middle);
      fist.along.crossVectors(second, first).normalize();
      fist.along.applyQuaternion(body.quaternion);
      fist.thumb.applyQuaternion(body.quaternion);
      animator.hands[side] = hand;
    });
  }

  #put(out: Vector3, at: Readonly<Vec3>, x: number, body: Object3D): void {
    out.set(at.x + x, at.y, at.z).applyQuaternion(body.quaternion).add(body.position);
  }
}
