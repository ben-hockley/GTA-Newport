/** Chooses the vehicles that are heard, and listens for crashes. */
import type { EntityId, Vec3, World } from '../engine/contracts.ts';
import type { SoundHandle, SoundName, SoundOptions } from '../engine/sounds.ts';
import { type Vehicle, vehicles } from '../engine/vehicles.ts';
import type { Bank } from './bank.ts';
import { CAR_REACH, CarSound } from './car.ts';
import { clamp } from './hearing.ts';
import type { Listener } from './listener.ts';
import type { Mixer } from './mixer.ts';
import type { Muffler } from './surroundings.ts';

/** Vehicles with running sounds at the same time, with the player's. */
export const CARS = 7;
/** Seconds between two choices. */
const CHOOSE = 0.2;
/** One that is heard already stays, unless another is this much nearer. */
const STAY = 0.8;
/** Changes of speed within one step, in m/s, that make a noise and that wreck a car. */
const [BUMP, WRECK] = [1.1, 7];
/** Fixed steps before the same vehicle may crash again. */
const PAUSE = 8;

/** What a vehicle did in the last step. */
interface Trace {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  pause: number;
  /** The last step in which it was there. */
  seen: number;
  shifting: boolean;
}

type Play = (name: SoundName, options: SoundOptions) => SoundHandle;

/** How loud a change of speed is, from 0 to about 1. Coming down on the springs is gentler than hitting a wall. */
export function impactOf(dvx: number, dvy: number, dvz: number): number {
  const change = Math.sqrt(dvx * dvx + (dvy * 0.45) ** 2 + dvz * dvz);
  return change < BUMP ? 0 : clamp((change - BUMP) / 9 + 0.12, 0, 1.2);
}

export class TrafficSound {
  readonly #world: World;
  readonly #play: Play;
  readonly #cars: readonly CarSound[];
  readonly #traces = new Map<EntityId, Trace>();
  readonly #nearest: (Vehicle | undefined)[] = Array.from({ length: CARS }, () => undefined);
  readonly #distances = new Float32Array(CARS);
  #ear: Readonly<Vec3> = { x: 0, y: 0, z: 0 };
  #wait = 0;
  #step = 0;
  #horn: SoundHandle | undefined;
  /** The vehicle that the player drives. */
  own: Vehicle | undefined;

  constructor(world: World, mixer: Mixer, bank: Bank, play: Play, random: () => number) {
    this.#world = world;
    this.#play = play;
    this.#cars = Array.from({ length: CARS }, () => new CarSound(mixer, bank, random));
  }

  eachPlaced(visit: (position: Readonly<Vec3>, muffler: Muffler) => void): void {
    for (const { vehicle, muffler } of this.#cars) if (vehicle && vehicle !== this.own) visit(vehicle.position, muffler);
  }

  fixedUpdate(): void {
    this.#step++;
    this.#world.each('drivable', this.#trace);
    // Forget the ones that have gone.
    if (this.#step % 600 === 0) for (const [entity, { seen }] of this.#traces) if (seen < this.#step - 1) this.#traces.delete(entity);
  }

  readonly #trace = (_: unknown, entity: EntityId): void => {
    const vehicle = vehicles.of(entity);
    if (!vehicle) return;
    const { position: p, velocity: v, kinematic } = vehicle;
    const trace = this.#traces.get(entity);
    if (!trace) {
      this.#traces.set(entity, { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, pause: PAUSE, seen: this.#step, shifting: false });
      return;
    }
    const moved = Math.abs(p.x - trace.x) + Math.abs(p.y - trace.y) + Math.abs(p.z - trace.z);
    const travel = (Math.abs(trace.vx) + Math.abs(trace.vy) + Math.abs(trace.vz)) / 60;
    // Put somewhere else, or taken over by the traffic, is not a crash.
    if (kinematic || moved > travel + 0.3) trace.pause = PAUSE;
    else if (trace.pause > 0) trace.pause--;
    else {
      const loud = impactOf(v.x - trace.vx, v.y - trace.vy, v.z - trace.vz);
      if (loud > 0) {
        this.#crash(p, loud, Math.hypot(v.x - trace.vx, v.z - trace.vz));
        trace.pause = PAUSE;
      }
    }
    if (vehicle === this.own && vehicle.engine.shifting && !trace.shifting && Math.abs(vehicle.speed) > 2) this.#play('gear-change', { at: p });
    trace.shifting = vehicle.engine.shifting;
    [trace.x, trace.y, trace.z] = [p.x, p.y, p.z];
    [trace.vx, trace.vy, trace.vz] = [v.x, v.y, v.z];
    trace.seen = this.#step;
  };

  #crash(at: Readonly<Vec3>, loud: number, change: number): void {
    this.#play('crash-light', { at, volume: loud, rate: 1.05 - 0.45 * Math.min(1, loud) });
    if (change < WRECK * 0.45) return;
    this.#play('crash-heavy', { at, volume: loud });
    if (change >= WRECK) this.#play('glass-break', { at, volume: loud });
  }

  update(listener: Listener, wetness: number, now: number, dt: number): void {
    this.#ear = listener.position;
    this.#wait -= dt;
    if (this.#wait <= 0) {
      this.#wait = CHOOSE;
      this.#choose(now);
    }
    const { player } = this.#world;
    if (this.own && (this.own.occupants[0] !== player || vehicles.of(this.own.entity) !== this.own)) this.own = undefined;
    for (const car of this.#cars) {
      const { vehicle } = car;
      if (!vehicle) continue;
      if (vehicles.of(vehicle.entity) !== vehicle) {
        car.end();
        continue;
      }
      if (car.power(this.#isOn(vehicle)) && vehicle.occupants[0] === player) this.#play('engine-start', { at: vehicle.position });
      car.update(listener, vehicle === this.own, wetness, dt);
    }
    this.#blow();
  }

  #isOn(vehicle: Vehicle): boolean {
    return vehicle.power > 0 && (vehicle.kinematic || (vehicle.occupants[0] ?? null) !== null);
  }

  /** The horn of the player's vehicle. Others use `sounds.play`. */
  #blow(): void {
    const { own } = this;
    const pressed = own !== undefined && this.#world.input.held('horn');
    if (pressed && !(this.#horn?.playing ?? false)) {
      // Bigger vehicles have deeper horns.
      this.#horn = this.#play('car-horn', { at: own.position, rate: clamp(own.engine.redline / 6500, 0.75, 1.1) });
    } else if (!pressed && this.#horn) {
      this.#horn.stop(0.04);
      this.#horn = undefined;
    }
    if (own) this.#horn?.move(own.position);
  }

  /** Finds the nearest vehicles and gives them the sounds of those that are no longer among them. */
  #choose(now: number): void {
    this.own = undefined;
    this.#nearest.fill(undefined);
    this.#distances.fill(CAR_REACH);
    this.#world.each('drivable', this.#consider);
    for (const car of this.#cars) {
      const place = car.vehicle ? this.#nearest.indexOf(car.vehicle) : -1;
      if (place >= 0) this.#nearest[place] = undefined;
      else car.end();
    }
    for (const vehicle of this.#nearest) {
      if (!vehicle) continue;
      for (const car of this.#cars) {
        if (car.vehicle || car.freeAt > now) continue;
        // The player has just sat down in it, and has to start it first.
        const cold = vehicle.occupants[0] === this.#world.player && Math.abs(vehicle.speed) < 1;
        car.begin(vehicle, this.#isOn(vehicle) && !cold);
        break;
      }
    }
  }

  readonly #consider = (_: unknown, entity: EntityId): void => {
    const vehicle = vehicles.of(entity);
    if (!vehicle || vehicle.pulledBy) return;
    const own = vehicle.occupants[0] === this.#world.player;
    if (own) this.own = vehicle;
    const { x, y, z } = vehicle.position;
    const ear = this.#ear;
    let distance = own ? 0 : Math.hypot(x - ear.x, y - ear.y, z - ear.z);
    for (const car of this.#cars) if (car.vehicle === vehicle) distance *= STAY;
    // Parked, it makes no sound.
    if (!own && !this.#isOn(vehicle) && Math.abs(vehicle.speed) < 0.3) return;
    let place = CARS - 1;
    if (distance >= (this.#distances[place] ?? 0)) return;
    while (place > 0 && distance < (this.#distances[place - 1] ?? 0)) {
      this.#distances[place] = this.#distances[place - 1] ?? 0;
      this.#nearest[place] = this.#nearest[place - 1];
      place--;
    }
    this.#distances[place] = distance;
    this.#nearest[place] = vehicle;
  };

  dispose(): void {
    this.#horn?.stop(0);
    for (const car of this.#cars) car.dispose();
  }
}
