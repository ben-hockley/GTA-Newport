/** The hands and feet of a driver whose car is in full physics. */
import type { DriveControls } from '../../engine/contracts.ts';
import type { Car } from './car.ts';
import { createSpot } from './network.ts';

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** Off the line by this much, in metres, or this far turned away from it, a driver is lost. Tight corners are cut or overshot. */
const [FAR, FAR_AT_CORNER, TURNED] = [2.2, 3.6, Math.cos(1.15)];

/** Turns in a little more than the circle asks for, because the wheels take time to turn. */
const EAGER = 1.18;

/** Metres it looks further ahead before a corner that is tighter than it can turn. */
const EARLY = 1.6;

/** At walking pace round a parked car: as far over as the wheels go. */
const HARD = 3;

const spot = createSpot();
const controls: DriveControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };

export class Steering {
  /** Finds out where the physics has taken the car. */
  locate(car: Car, dt: number): void {
    const { vehicle } = car;
    const { x, z } = vehicle.position;
    // It may be past the end of its lane.
    const { track } = car;
    track.at(car.s, spot);
    const moved = (x - spot.x) * spot.tx + (z - spot.z) * spot.tz;
    const before = car.s;
    car.s = Math.max(0, car.s + clamp(moved, -2, 2));
    if (car.s <= track.length) {
      const found = track.nearest(x, z, car.s, 2);
      if (found < track.length - 0.05) car.s = found;
    }
    if (car.from) car.fromS += car.s - before;
    car.v = vehicle.speed;
    track.at(car.s, spot);
    car.offset = (x - spot.x) * -spot.tz + (z - spot.z) * spot.tx;
    const { x: qx, y: qy, z: qz, w: qw } = vehicle.rotation;
    const [fx, fz] = [-2 * (qx * qz + qw * qy), -(1 - 2 * (qx * qx + qy * qy))];
    const upright = 1 - 2 * (qx * qx + qz * qz);
    const off = Math.abs(car.offset - car.side) > (track.isJunction || car.s < 9 ? FAR_AT_CORNER : FAR) || fx * spot.tx + fz * spot.tz < TURNED * Math.hypot(spot.tx, spot.tz) || upright < 0.6;
    car.lost = off ? car.lost + dt : Math.max(0, car.lost - dt * 2);
  }

  drive(car: Car, dt: number): void {
    const { vehicle, size, v } = car;
    controls.throttle = controls.brake = controls.steer = 0;
    controls.handbrake = false;
    if (car.backing > 0) {
      car.backing -= dt;
      const angle = this.#angle(car, 5);
      controls.throttle = v > -2.4 ? -0.45 : 0;
      controls.steer = clamp(-angle * 2.5, -1, 1);
      vehicle.setControls(controls);
      return;
    }
    // From the rear axle, along a circle to a point ahead.
    // Out of a roundabout into a side street it has to turn in early, or it ends up on the wrong side.
    const early = car.track.tight || (car.s > car.track.length - 4 && car.route[1]?.tight === true) ? EARLY : 0;
    const reach = clamp(1.4 + size.wheelbase / 2 + Math.abs(v) * 0.4, 3.2, 22) + early;
    const bend = Math.atan((EAGER * 2 * Math.sin(this.#angle(car, reach)) * size.wheelbase) / (reach + size.wheelbase / 2));
    const fast = Math.max(Math.abs(v), 1);
    controls.steer = clamp(bend / Math.min(size.lock, size.bend / (fast * fast) + size.slip), -1, 1);

    // Nobody pulls away while the wheels are turned.
    const comfortable = Math.sqrt((3.2 * size.wheelbase) / Math.max(Math.tan(Math.abs(bend)), 0.01));
    const accel = v > comfortable ? Math.min(car.accel, (comfortable - v) * 1.5) : car.accel;
    car.aim = clamp(car.aim + accel * dt, Math.max(0, v - 1.2), Math.max(0, v) + 1.2);
    const wanted = accel + (car.aim - v) * 1.8;
    if ((v < 0.35 && car.accel <= 0) || car.mood !== 'drives') {
      car.aim = 0;
      controls.brake = car.mood === 'parked' ? 0 : 0.6;
    } else if (wanted > -0.25) {
      // What a small engine can do: much from a standstill, and less the faster it goes.
      const strength = clamp(42 / Math.max(v, 1), 1.4, 4.4);
      controls.throttle = clamp((wanted + 0.3 + v * 0.012) / strength, 0, car.panic > 0 ? 1 : 0.8);
    } else {
      controls.brake = clamp(-wanted / size.braking, 0.02, 1);
    }
    vehicle.setControls(controls);
  }

  /** From straight ahead to a point on the planned line, clockwise, as seen from the rear axle. */
  #angle(car: Car, distance: number): number {
    const { vehicle, size } = car;
    let s = car.s + distance;
    let track = car.track;
    for (let i = 1; s > track.length && i < car.route.length; i++) {
      s -= track.length;
      track = car.route[i] ?? track;
    }
    track.at(s, spot);
    // The plan moves aside on the way.
    const side = car.passing && car.v < 3 ? car.offset + (car.wantedSide - car.offset) * HARD : car.side + car.sideSpeed * Math.min(1, distance / Math.max(car.v, 2));
    const { x: qx, y: qy, z: qz, w: qw } = vehicle.rotation;
    const [fx, fz] = [-2 * (qx * qz + qw * qy), -(1 - 2 * (qx * qx + qy * qy))];
    const dx = spot.x - spot.tz * side - vehicle.position.x + (fx * size.wheelbase) / 2;
    const dz = spot.z + spot.tx * side - vehicle.position.z + (fz * size.wheelbase) / 2;
    return Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
  }
}
