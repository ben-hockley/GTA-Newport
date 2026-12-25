/** The driver of a patrol car: along a route or straight at something, round what is in the way, and out of a corner. */
import { Vector3 } from 'three/webgpu';
import type { DriveControls, EntityId, Vec3 } from '../../engine/contracts.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { Car } from '../crowd/cars.ts';
import { type Size, SIZES } from '../traffic/models.ts';
import { Route, STRIDE } from './roads.ts';

/** Someone on foot. */
export interface Walker {
  entity: EntityId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
}

/** What is around, looked up once per fixed step for all of them. */
export interface Around {
  readonly cars: readonly Car[];
  readonly walkers: readonly Walker[];
  readonly walking: number;
  /** Whether a wall or a post stands between two places. */
  blocked(from: Readonly<Vec3>, to: Readonly<Vec3>): boolean;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** Metres to either side of the line that a driver thinks of. */
const SIDES = [0, -1.6, 1.6, -3.1, 3.1, -4.6, 4.6] as const;
/** Fixed steps between two looks at what is in the way. */
const LOOK = 4;
/** Seconds ahead that count, and metres. */
const [SOON, FAR] = [2.6, 48];
/** Metres kept from cars and from people. */
const [GAP, BERTH] = [0.4, 1.1];
/** Turned away from where it has to go by more than this, in radians, a car turns round. */
const BEHIND = 1.85;
/** Radians a second at which it turns round, and how much of that it gains in a step. */
const [SWING, SWING_GAIN] = [2.3, 0.14];
/** Turns in more than the circle asks for, because the wheels take time to turn. */
const EAGER = 1.2;
/** Seconds behind something that stands there before it backs out to go another way. */
const PATIENCE = 1.6;
/** Radians that a car may slide before the driver steers against it. */
const LOOSE = 0.06;
/** Metres off the route at which the driver needs another. */
const LOST = 16;

const controls: DriveControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const [bonnet, ahead] = [new Vector3(), new Vector3()];

export class Pilot {
  readonly vehicle: Vehicle;
  readonly size: Size;
  readonly route = new Route();
  /** Where it points, along the ground. */
  fx = 0;
  fz = -1;
  /** Too far from the route to follow it. */
  lost = false;
  /** Seconds in which it has got nowhere, although it wanted to. */
  stuck = 0;
  /** How often it has backed out lately. */
  tries = 0;
  /** Someone is allowed to be touched: the player's car. */
  prey: EntityId | undefined;
  /** The share of the engine's power that it uses once it rolls. */
  power = 1;
  #side = 0;
  /** What the obstacles allow, in m/s. */
  #limit = Infinity;
  #backing = 0;
  /** Seconds behind something that does not move. */
  #waits = 0;
  #turn = 1;
  #beat: number;

  constructor(vehicle: Vehicle, number: number) {
    this.vehicle = vehicle;
    const size = SIZES.get(vehicle.model);
    if (!size) throw new Error(`No size is known for "${vehicle.model}"`);
    this.size = size;
    this.#beat = number;
    this.feel();
  }

  /** Reads which way the car points. */
  feel(): void {
    const { x, y, z, w } = this.vehicle.rotation;
    const [fx, fz] = [-2 * (x * z + w * y), -(1 - 2 * (x * x + y * y))];
    const long = Math.hypot(fx, fz) || 1;
    this.fx = fx / long;
    this.fz = fz / long;
  }

  /** Metres left to the end of the route. */
  get left(): number {
    return this.route.left;
  }

  /** Along the route. */
  follow(dt: number, around: Around, top: number): void {
    const { route, vehicle } = this;
    const { x, z } = vehicle.position;
    let least = Infinity;
    let best = route.at;
    // A route that turns back on itself must be followed in order.
    for (let i = route.at; i < Math.min(route.count, route.at + 8); i++) {
      const point = route.points[i];
      if (!point) break;
      const away = Math.hypot(point.x - x, point.z - z);
      if (away < least) [least, best] = [away, i];
    }
    route.at = best;
    this.lost = least > LOST || route.count < 2;
    if (this.lost) {
      this.stop();
      return;
    }
    if (++this.#beat % LOOK === 0) this.#look(around, undefined, 0, 0);
    const v = Math.abs(vehicle.speed);
    const reach = clamp(4.5 + v * 0.5, 5.5, 22);
    const to = Math.min(route.count - 1, best + Math.round(reach / STRIDE));
    const [point, before] = [route.points[to], route.points[Math.max(0, to - 1)]];
    if (!point || !before) return;
    const [tx, tz] = [point.x - before.x, point.z - before.z];
    const long = Math.hypot(tx, tz) || 1;
    const speed = Math.min(top, route.speeds[Math.min(route.count - 1, best + 1)] ?? top, this.#limit);
    this.#wait(dt, best < route.count - 3);
    this.#steer(dt, point.x - (tz / long) * this.#side, point.z + (tx / long) * this.#side, speed);
  }

  /** Whoever stands behind something for long takes a run at another way past it. */
  #wait(dt: number, goes: boolean): void {
    this.#waits = goes && this.#limit < 1.5 && Math.abs(this.vehicle.speed) < 0.7 ? this.#waits + dt : 0;
    if (this.#waits < PATIENCE) return;
    this.#waits = 0;
    this.#backOut(this.#side || 1);
  }

  #backOut(angle: number): void {
    this.stuck = 0;
    this.tries++;
    this.#backing = 1.2 + (this.tries % 3) * 0.5;
    // Every third time the other way round.
    this.#turn = (angle < 0 ? -1 : 1) * (Math.round(this.tries) % 3 === 0 ? -1 : 1);
  }

  /** Straight at a place on the ground, to be there at `speed`. */
  aim(dt: number, around: Around, x: number, z: number, speed: number): void {
    const { position } = this.vehicle;
    const [dx, dz] = [x - position.x, z - position.z];
    const far = Math.hypot(dx, dz) || 1;
    if (++this.#beat % LOOK === 0) this.#look(around, far, dx / far, dz / far);
    this.#steer(dt, x - (dz / far) * this.#side, z + (dx / far) * this.#side, Math.min(speed, this.#limit));
  }

  /** The brake, until it stands. */
  stop(): void {
    controls.throttle = controls.steer = 0;
    controls.brake = 0.85;
    controls.handbrake = Math.abs(this.vehicle.speed) < 1;
    this.stuck = this.#backing = 0;
    this.vehicle.setControls(controls);
  }

  // --- The wheel ---------------------------------------------------------------------------------

  #steer(dt: number, x: number, z: number, wanted: number): void {
    const { vehicle, size, fx, fz } = this;
    const { position, speed: v } = vehicle;
    const dx = x - position.x + (fx * size.wheelbase) / 2;
    const dz = z - position.z + (fz * size.wheelbase) / 2;
    const angle = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
    controls.throttle = controls.brake = 0;
    controls.handbrake = false;

    if (this.#backing > 0) {
      this.#backing -= dt;
      controls.throttle = v > 1 ? -1 : v > -5 ? -0.75 : 0;
      controls.steer = -this.#turn;
      vehicle.setControls(controls);
      return;
    }
    if (Math.abs(angle) > BEHIND && wanted > 0.5) {
      this.#turnRound(v, angle);
      this.#mind(dt, true, angle);
      return;
    }
    const reach = Math.max(3, Math.hypot(dx, dz));
    const bend = Math.atan((EAGER * 2 * Math.sin(angle) * size.wheelbase) / (reach + size.wheelbase / 2));
    const fast = Math.max(Math.abs(v), 1);
    // How far the car slides off to the side of where it points. The wheels follow the slide, or it would spin.
    const { velocity } = vehicle;
    const slide = v > 3 ? Math.atan2(velocity.z * fx - velocity.x * fz, v) : 0;
    const wheel = bend + (Math.abs(slide) > LOOSE ? slide : 0);
    controls.steer = clamp(wheel / Math.min(size.lock, size.bend / (fast * fast) + size.slip), -1, 1);
    // Nobody can go faster than this round the bend that they are in.
    const bearable = Math.sqrt((8 * size.wheelbase) / Math.max(Math.tan(Math.abs(bend)), 0.01));
    const over = Math.min(wanted, Math.max(5, bearable)) - v;
    // Full power in a bend would throw the tail out.
    if (over > 0) controls.throttle = clamp(0.12 + over * 0.4, 0, v < 3.5 ? 1 : clamp(1.1 - Math.abs(controls.steer) * 0.65 - Math.abs(slide) * 2.5, 0.1, this.power));
    else if (over < -0.8) controls.brake = clamp(-over * 0.22, 0.05, 1);
    if (wanted < 0.5 && v < 1) controls.brake = 0.7;
    vehicle.setControls(controls);
    this.#mind(dt, wanted > 1.5, angle);
  }

  /** Round in the road. Police learn to swing the tail about, which no steering lock does within the width of a street. */
  #turnRound(v: number, angle: number): void {
    const { vehicle } = this;
    controls.steer = Math.sign(angle);
    if (v > 8) controls.brake = 0.8;
    else controls.throttle = v < 4 ? 0.9 : 0.1;
    vehicle.setControls(controls);
    let grounded = 0;
    for (const wheel of vehicle.wheels) if (wheel.grounded) grounded++;
    if (v < 1.2 || v > 9 || grounded < 3) return;
    const spin = vehicle.body.angvel();
    const wanted = -Math.sign(angle) * SWING;
    spin.y += clamp(wanted - spin.y, -SWING_GAIN, SWING_GAIN);
    vehicle.body.setAngvel(spin, true);
  }

  /** Backs out of where it can go no further. */
  #mind(dt: number, goes: boolean, angle: number): void {
    const { speed } = this.vehicle;
    if (Math.abs(speed) > 4) this.tries = Math.max(0, this.tries - dt * 0.4);
    this.stuck = goes && Math.abs(speed) < 0.7 ? this.stuck + dt : Math.max(0, this.stuck - dt * 3);
    if (this.stuck >= 1) this.#backOut(angle);
  }

  // --- What is in the way ------------------------------------------------------------------------

  /** Where something is on the way ahead: metres along it and to its right. False if it has nothing to do with it. */
  #place(x: number, z: number, line: number | undefined, tx: number, tz: number): boolean {
    const { position } = this.vehicle;
    if (line !== undefined) {
      const [dx, dz] = [x - position.x, z - position.z];
      place.along = dx * tx + dz * tz;
      place.aside = dx * -tz + dz * tx;
      place.tx = tx;
      place.tz = tz;
      return place.along > 0 && place.along < Math.min(FAR, line + 3);
    }
    const { route } = this;
    let least = 64;
    let found = false;
    for (let i = route.at; i < Math.min(route.count - 1, route.at + FAR / STRIDE); i++) {
      const [a, b] = [route.points[i], route.points[i + 1]];
      if (!a || !b) break;
      const away = (x - a.x) ** 2 + (z - a.z) ** 2;
      if (away >= least) continue;
      least = away;
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      place.tx = (b.x - a.x) / long;
      place.tz = (b.z - a.z) / long;
      place.along = (i - route.at) * STRIDE + (x - a.x) * place.tx + (z - a.z) * place.tz;
      place.aside = (x - a.x) * -place.tz + (z - a.z) * place.tx;
      found = place.along > 0;
    }
    return found;
  }

  #meet(x: number, z: number, vx: number, vz: number, long: number, wide: number, margin: number, line: number | undefined, tx: number, tz: number): void {
    if (!this.#place(x, z, line, tx, tz)) return;
    const v = Math.max(0, this.vehicle.speed);
    const theirs = vx * place.tx + vz * place.tz;
    // Those who stand must see what stands in front of them too.
    const closing = Math.max(v, 3) - theirs;
    const gap = Math.max(0, place.along - long - this.size.length / 2);
    const time = gap / Math.max(closing, 0.1);
    if (time > SOON) return;
    const aside = place.aside + (vx * -place.tz + vz * place.tx) * time;
    const room = wide + this.size.width / 2 + margin;
    for (let i = 0; i < SIDES.length; i++) {
      if (Math.abs(aside - (SIDES[i] ?? 0)) > room) continue;
      costs[i] = (costs[i] ?? 0) + 12 + 30 * (1 - time / SOON);
      // Fast enough to stop behind it.
      limits[i] = Math.min(limits[i] ?? Infinity, Math.max(0, theirs) + Math.sqrt(2 * 6 * Math.max(0, gap - 1.5)));
    }
  }

  #look(around: Around, line: number | undefined, tx: number, tz: number): void {
    const { position, entity } = this.vehicle;
    for (let i = 0; i < SIDES.length; i++) {
      const side = SIDES[i] ?? 0;
      costs[i] = Math.abs(side) * 1.1 + Math.abs(side - this.#side) * 0.8;
      limits[i] = Infinity;
    }
    for (const { entity: other, x, y, z, vx, vz, ax, az, halfLength, halfWidth } of around.cars) {
      if (other === entity || other === this.prey) continue;
      if (Math.abs(x - position.x) > FAR || Math.abs(z - position.z) > FAR || Math.abs(y - position.y) > 4) continue;
      // How much of it shows from here, however it stands.
      const along = Math.abs(ax * this.fx + az * this.fz);
      const across = Math.sqrt(Math.max(0, 1 - along * along));
      this.#meet(x, z, vx, vz, halfLength * along + halfWidth * across, halfWidth * along + halfLength * across, GAP, line, tx, tz);
    }
    for (let i = 0; i < around.walking; i++) {
      const walker = around.walkers[i];
      if (!walker || Math.abs(walker.x - position.x) > FAR || Math.abs(walker.z - position.z) > FAR || Math.abs(walker.y - position.y) > 3) continue;
      this.#meet(walker.x, walker.z, walker.vx, walker.vz, 0.4, 0.3, BERTH, line, tx, tz);
    }
    let best = 0;
    for (let i = 1; i < SIDES.length; i++) if ((costs[i] ?? 0) < (costs[best] ?? 0) && this.#fits(around, SIDES[i] ?? 0)) best = i;
    this.#side = SIDES[best] ?? 0;
    this.#limit = limits[best] ?? Infinity;
  }

  /** Whether there is a wall in the way on that side. */
  #fits(around: Around, side: number): boolean {
    if (Math.abs(side) < 0.1) return true;
    const { position } = this.vehicle;
    const reach = clamp(5 + Math.abs(this.vehicle.speed) * 0.5, 6, 16);
    bonnet.set(position.x, position.y + 0.75, position.z);
    // Its outer wing.
    const wide = side + Math.sign(side) * (this.size.width / 2);
    ahead.set(position.x + this.fx * reach - this.fz * wide, position.y + 0.75, position.z + this.fz * reach + this.fx * wide);
    return !around.blocked(bonnet, ahead);
  }
}

const place = { along: 0, aside: 0, tx: 0, tz: -1 };
const costs: number[] = SIDES.map(() => 0);
const limits: number[] = SIDES.map(() => Infinity);
