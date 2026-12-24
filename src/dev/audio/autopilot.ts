/** Drives cars along the lanes of Newport by themselves, for the listening test. */
import nav from '../../../data/generated/nav/lanes.json';
import { randomFrom } from '../../audio/random.ts';
import type { DriveControls } from '../../engine/contracts.ts';
import type { Vehicle } from '../../engine/vehicles.ts';

interface Lane {
  readonly id: string;
  readonly use: string;
  readonly points: readonly (readonly number[])[];
  readonly speed: number;
  readonly next: readonly string[];
}

const lanes = new Map((nav.lanes as readonly Lane[]).filter(({ use }) => use === 'car').map((lane) => [lane.id, lane]));

export interface Spot {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** A way through the lanes that goes on for as long as it is asked. */
export class Way {
  readonly #random: () => number;
  readonly #points: { x: number; y: number; z: number; speed: number; at: number }[] = [];
  #lane: Lane;
  #from = 0;

  constructor(start: string, seed: number) {
    const lane = lanes.get(start);
    if (!lane) throw new Error(`There is no lane ${start}`);
    this.#lane = lane;
    this.#random = randomFrom(seed);
    this.#add(lane);
  }

  #add({ points, speed }: Lane): void {
    for (const [x = 0, y = 0, z = 0] of points) {
      const last = this.#points.at(-1);
      const step = last ? Math.hypot(x - last.x, z - last.z) : 0;
      if (last && step < 0.05) continue;
      this.#points.push({ x, y, z, speed, at: (last?.at ?? 0) + step });
    }
  }

  /** The place after this many metres. */
  at(along: number, out: Spot): Spot {
    while ((this.#points.at(-1)?.at ?? 0) < along + 5) {
      const choices = this.#lane.next.flatMap((id) => lanes.get(id) ?? []);
      const next = choices[Math.floor(this.#random() * choices.length)] ?? lanes.get('m4-1/f0');
      if (!next) break;
      this.#lane = next;
      this.#add(next);
    }
    if ((this.#points[this.#from]?.at ?? 0) > along) this.#from = 0;
    while ((this.#points[this.#from + 1]?.at ?? Infinity) < along) this.#from++;
    const [a, b] = [this.#points[this.#from], this.#points[this.#from + 1]];
    if (!a || !b) return out;
    const share = Math.min(1, Math.max(0, (along - a.at) / Math.max(1e-6, b.at - a.at)));
    out.x = a.x + (b.x - a.x) * share;
    out.y = a.y + (b.y - a.y) * share;
    out.z = a.z + (b.z - a.z) * share;
    out.heading = Math.atan2(b.x - a.x, a.z - b.z);
    return out;
  }

  speedAt(along: number): number {
    this.at(along, spare);
    return this.#points[this.#from]?.speed ?? 10;
  }
}

const spare: Spot = { x: 0, y: 0, z: 0, heading: 0 };
const ahead: Spot = { x: 0, y: 0, z: 0, heading: 0 };
const here: Spot = { x: 0, y: 0, z: 0, heading: 0 };
const turn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Drives a car with full physics, faster than is allowed, with a slide now and then. */
export class Racer {
  readonly #way: Way;
  readonly #controls: DriveControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  readonly car: Vehicle;
  along = 0;
  /** How often it had to be put back on the road. */
  rescues = 0;
  #lost = 0;

  constructor(car: Vehicle, way: Way) {
    this.car = car;
    this.#way = way;
  }

  /** `time` in seconds decides about the slides. */
  drive(time: number, dt: number): void {
    const { car } = this;
    const { x, z } = car.position;
    // Follow the lane as far as the car has come.
    for (let i = 0; i < 40; i++) {
      this.#way.at(this.along + 1, here);
      const next = Math.hypot(here.x - x, here.z - z);
      this.#way.at(this.along, here);
      if (next >= Math.hypot(here.x - x, here.z - z)) break;
      this.along += 1;
    }
    const off = Math.hypot(here.x - x, here.z - z);
    this.#lost = off > 14 || Math.abs(car.speed) < 0.7 ? this.#lost + dt : 0;
    if (this.#lost > 3) {
      this.#lost = 0;
      this.rescues++;
      this.along += 25;
      this.#way.at(this.along, here);
      car.place({ x: here.x, y: here.y + 0.1, z: here.z }, here.heading);
      return;
    }

    const { x: qx, y: qy, z: qz, w: qw } = car.rotation;
    const facing = -Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy));
    const speed = Math.max(0, car.speed);
    this.#way.at(this.along + 6 + speed * 0.55, ahead);
    const wanted = turn(facing, Math.atan2(ahead.x - x, z - ahead.z));
    // How sharply the road bends in the distance that it takes to brake.
    let limit = this.#way.speedAt(this.along) * 1.5;
    for (let far = 8; far < 12 + (speed * speed) / 9; far += 8) {
      const before = this.#way.at(this.along + far, ahead).heading;
      const bend = Math.abs(turn(before, this.#way.at(this.along + far + 10, ahead).heading)) / 10;
      limit = Math.min(limit, Math.sqrt((5.5 / Math.max(bend, 1e-3)) + 2 * 5 * Math.max(0, far - 8)));
    }
    const own = this.#controls;
    own.steer = Math.min(1, Math.max(-1, wanted * 3));
    own.throttle = speed < limit ? 1 : 0;
    own.brake = speed > limit * 1.12 ? 0.8 : 0;
    own.handbrake = time % 45 > 44.2 && speed > 9;
    car.setControls(own);
  }
}

/** Moves cars along lanes without physics, near a place. */
export class Follower {
  readonly car: Vehicle;
  readonly #way: Way;
  readonly #speed: number;
  #along: number;
  readonly #forward = { x: 0, y: 0, z: -1 };

  constructor(car: Vehicle, way: Way, along: number, speed: number) {
    this.car = car;
    this.#way = way;
    this.#along = along;
    this.#speed = speed;
    car.setKinematic(true);
  }

  drive(dt: number): void {
    this.#along += this.#way.speedAt(this.#along) * this.#speed * dt;
    this.#way.at(this.#along + 2, ahead);
    this.#way.at(this.#along, here);
    const length = Math.max(1e-6, Math.hypot(ahead.x - here.x, ahead.y - here.y, ahead.z - here.z));
    Object.assign(this.#forward, { x: (ahead.x - here.x) / length, y: (ahead.y - here.y) / length, z: (ahead.z - here.z) / length });
    this.car.follow(here, this.#forward);
  }
}
