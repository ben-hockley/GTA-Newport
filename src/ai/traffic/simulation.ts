/**
 * Drives the cars. In every step each one moves along its lanes, and three times out of sixty it looks around and
 * decides again. It knows nothing of the page, the camera or people: `Surroundings` tells it what is outside.
 */
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import type { VehicleSource } from '../../engine/vehicles.ts';
import { Car, type Temper } from './car.ts';
import { follow, free, halt, latest, timeFor } from './following.ts';
import { isLong, MAIN_ROAD, SIZES } from './models.ts';
import { type Coming, type Conflict, createSpot, lineAt, type Network, type Spot, type Stop, type Track } from './network.ts';
import type { Bay, Parking } from './parking.ts';
import { Steering } from './steering.ts';
import { type Thing, Things } from './things.ts';

/** Fixed steps between two looks around. */
export const LOOK_EVERY = 3;
/** How far ahead a route is known, in metres. */
const PLAN = 130;
/** Long vehicles keep out of bends slower than this, in m/s. */
const SHARP = 3.7;
/** The radius in which they turn, with some to spare, in metres. */
const TURNS_IN = 9;
const turned = createSpot();
/** Metres that drivers look ahead for other things. */
const SIGHT = 55;
/** m/s that a car's speed changes in one step only if it touches something, and altogether for the driver to mind. */
const [JOLT, CRASH] = [0.55, 1.1];
/** Room to the side that drivers want, in metres. */
const ELBOW = 0.3;
/** Metres between two standing cars for which it is worth going back to the lane, on top of the car's own length. */
const PULL_IN = 16;
/** What will do after a wait. They may use the kerb then too. */
const [TIGHT, KERB] = [0.15, 0.35];
/** m/s², as in `following.ts`. */
const EASY = 1.9;

export interface Surroundings {
  /** 0 red, 1 red and amber, 2 green, 3 amber. */
  signal(signal: NonNullable<Stop['signal']>): 0 | 1 | 2 | 3;
  /** Whether someone is on a zebra crossing or about to step on to it. */
  crossing(id: string): boolean;
  /** Adds everything on the roads that is not in the traffic. */
  gather(things: Things, dt: number): void;
}

/** Something to drive round: metres until the front of the car reaches it and until its rear has passed, and how far to each side. */
interface Block {
  near: number;
  far: number;
  left: number;
  right: number;
}

export interface Hooks {
  /** A driver sounds the horn for some seconds. */
  horn?(car: Car, seconds: number): void;
  /** Something hit it, or it hit something. `strength` is the change of speed in m/s. */
  crash?(car: Car, strength: number): void;
  /** It leaves the traffic. Called before its vehicle goes, if it does. */
  gone?(car: Car): void;
  /** Reached the edge of the map, or cannot carry on. */
  end?(car: Car): void;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

const here: Spot = createSpot();
const there: Spot = createSpot();
/** A driver who is off the road and has tried this often to get back gives up. */
const MOST_TRIES = 6;
/** Seconds after which a car that stands without a reason is taken out of the physics, and for how long. */
const [HOPELESS, FREED] = [60, 9];
/** The same for someone who tries in vain to get round one thing. */
const THWARTED = 20;

const place = { x: 0, y: 0, z: 0 };
const ahead = { x: 0, y: 0, z: 0 };

/** Metres a second at which a driver edges forward through people who stand in the road. Too slow to hurt anyone. */
const EDGE = 0.8;
/** Without physics it could go through someone. Below 2.2 nobody is hurt. */
const CAREFUL = 1.9;
/** Seconds after which a driver does so between people who keep crossing. */
const STREAM = 18;
/** Metres. In lanes less wide than this, cars that meet have to take care. */
const NARROW = 2.8;
/** Seconds. */
const WARM_STEP = 1 / 30;

export class Simulation {
  readonly network: Network;
  readonly cars: Car[] = [];
  readonly things = new Things();
  readonly hooks: Hooks = {};
  /** How fast people dare to drive in this weather, and how much longer than usual they keep their distance. */
  pace = 1;
  caution = 1;
  /** Where cars can park, if they may. */
  parking: Parking | undefined;
  readonly #vehicles: Pick<VehicleSource, 'spawn' | 'remove'>;
  readonly #outside: Surroundings;
  readonly #random: () => number;
  readonly #byEntity = new Map<EntityId, Car>();
  readonly #touched: Track[] = [];
  readonly #steering = new Steering();
  #step = 0;
  #made = 0;
  #grants = 0;

  constructor(network: Network, vehicles: Pick<VehicleSource, 'spawn' | 'remove'>, outside: Surroundings, random: () => number) {
    this.network = network;
    this.#vehicles = vehicles;
    this.#outside = outside;
    this.#random = random;
  }

  of(entity: EntityId): Car | undefined {
    return this.#byEntity.get(entity);
  }

  // --- Coming and going --------------------------------------------------------------------------

  add(model: string, track: Track, s: number, speed: number): Car {
    track.at(s, here);
    const car = this.#make(model, here, Math.atan2(here.tx, -here.tz));
    car.route.push(track);
    car.s = s;
    car.v = speed;
    car.vehicle.setKinematic(true);
    this.#plan(car);
    this.#list(car);
    return car;
  }

  /** A car that stands in a bay. `seconds` later it drives off. */
  park(model: string, bay: Bay, seconds: number): Car {
    const car = this.#make(model, bay, bay.heading);
    car.route.push(bay.track);
    car.s = bay.s;
    car.side = car.offset = bay.side;
    car.bay = bay;
    bay.car = car;
    car.scenery = true;
    car.mood = 'parked';
    car.parked = seconds;
    this.#rest(car);
    return car;
  }

  #rest(car: Car): void {
    pedals.brake = 0;
    pedals.handbrake = true;
    car.vehicle.setControls(pedals);
    pedals.handbrake = false;
    car.vehicle.lights.indicators = 'off';
    car.vehicle.lights.head = false;
  }

  #make(model: string, at: Readonly<Vec3>, heading: number): Car {
    const vehicle = this.#vehicles.spawn(model, at, heading);
    const random = this.#random;
    const temper: Temper = { pace: 0.88 + random() * 0.24, headway: 1 + random() * 0.8, pull: 1.5 + random() * 0.9, nerve: random() };
    const size = SIZES.get(model);
    if (!size) throw new Error(`There is no "${model}" in data/handling/`);
    const car = new Car(vehicle, size, temper, this.#made++);
    this.cars.push(car);
    this.#byEntity.set(vehicle.entity, car);
    return car;
  }

  /** Takes it out of the traffic. The vehicle stays, for whoever has it now. */
  forget(car: Car): void {
    const at = this.cars.indexOf(car);
    if (at < 0) return;
    this.cars.splice(at, 1);
    this.#byEntity.delete(car.vehicle.entity);
    this.#letGo(car);
    this.hooks.gone?.(car);
    if (car.vehicle.kinematic) car.vehicle.setKinematic(false);
  }

  remove(car: Car): void {
    const at = this.cars.indexOf(car);
    if (at < 0) return;
    this.cars.splice(at, 1);
    this.#byEntity.delete(car.vehicle.entity);
    this.#letGo(car);
    this.hooks.gone?.(car);
    this.#vehicles.remove(car.vehicle.entity);
  }

  #letGo(car: Car): void {
    if (car.bay?.car === car) car.bay.car = undefined;
    car.bay = undefined;
    for (const track of [...car.route, ...car.tail]) this.#revoke(car, track);
    for (const track of this.#touched) drop(track.cars, car);
  }

  // --- Each step ---------------------------------------------------------------------------------

  /**
   * Lets some seconds pass at once, before anyone looks, so that cars are on the roundabouts and queue at the lights.
   * They all follow their lines meanwhile, because the physics world stands still.
   */
  warm(seconds: number): void {
    for (const car of this.cars) this.setReal(car, false);
    this.#warming = true;
    for (let left = seconds; left > 0; left -= WARM_STEP) this.step(WARM_STEP);
    this.#warming = false;
  }
  #warming = false;

  step(dt: number): void {
    this.#step++;
    if (this.#step % LOOK_EVERY === 0) this.#gather(dt * LOOK_EVERY);
    this.#fill();
    for (const car of this.cars) {
      if (car.mood === 'drives') {
        if ((this.#step + car.number) % LOOK_EVERY === 0) this.#look(car, dt * LOOK_EVERY);
      } else if (car.mood === 'parked') this.#stay(car, dt);
      else {
        car.accel = car.v > 0.1 ? -5.5 : -1;
      }
    }
    // Backwards, because a car that has reached the end of its road goes.
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      if (car) this.#move(car, dt);
    }
  }

  #gather(dt: number): void {
    const { things } = this;
    things.begin();
    this.#outside.gather(things, dt);
    for (const car of this.cars) {
      if (!car.loose) continue;
      const { vehicle, size, half } = car;
      const { x, y, z, w } = vehicle.rotation;
      things.add(vehicle.entity, 'vehicle', vehicle.position, vehicle.velocity.x, vehicle.velocity.z, half, size.width / 2, -2 * (x * z + w * y), -(1 - 2 * (x * x + y * y)), dt);
    }
    things.end();
  }

  /** Writes down who is on which lane, and who comes to which junction. */
  #fill(): void {
    for (const track of this.#touched) {
      track.cars.length = 0;
      track.comingCount = 0;
    }
    this.#touched.length = 0;
    for (const car of this.cars) this.#list(car);
  }

  #list(car: Car): void {
    // Whoever has left its lane or stands after a crash is a thing, to be driven round.
    if (car.lost > 1 || car.mood !== 'drives') return;
    this.#touch(car.track).cars.push(car);
    if (car.from) this.#touch(car.from).cars.push(car);
    let start = -car.s;
    for (let i = 0; i < car.route.length && start < 90; i++) {
      const track = car.route[i];
      if (!track) break;
      if (i > 0 && track.isJunction) this.#touch(track).addComing(car, start);
      start += track.length;
    }
  }

  #touch(track: Track): Track {
    if (track.cars.length === 0 && track.comingCount === 0) this.#touched.push(track);
    return track;
  }

  // --- Where to ----------------------------------------------------------------------------------

  #plan(car: Car): void {
    let known = -car.s;
    for (const track of car.route) known += track.length;
    while (known < PLAN || car.route.at(-1)?.isJunction) {
      const next = this.#choose(car);
      if (!next) return;
      car.route.push(next);
      known += next.length;
      if (car.route.length > 24) return;
    }
  }

  /** Takes another way round when the road that it wants is full: another exit, or once more round the roundabout. */
  #detour(car: Car, track: Track, index: number): void {
    // Those who enter a roundabout may still choose. Others need another way on from where they are.
    const from = track.turn === 'enter' ? index + 1 : index;
    if (from === index && (car.route[index - 1]?.next.length ?? 0) < 2) return;
    let exit: Track | undefined;
    for (let i = index; i < car.route.length && !exit; i++) if (!car.route[i]?.isJunction) exit = car.route[i];
    if (!exit || exit === car.avoid) return;
    car.avoid = exit;
    for (let i = from; i < car.route.length; i++) {
      const gone = car.route[i];
      if (gone) this.#revoke(car, gone);
    }
    car.route.length = from;
    this.#plan(car);
  }

  #choose(car: Car): Track | undefined {
    const last = car.route.at(-1);
    if (!last || last.next.length === 0) return undefined;
    let sum = 0;
    for (const next of last.next) sum += this.#appeal(car, next);
    let pick = this.#random() * sum;
    for (const next of last.next) {
      pick -= this.#appeal(car, next);
      if (pick <= 0) return next;
    }
    return last.next[0];
  }

  #appeal(car: Car, next: Track): number {
    if (next.bus && !car.track.bus) return 0.001;
    // Once round is enough.
    if (car.route.includes(next) || car.tail.includes(next)) return 0.001;
    const road = next.isJunction ? next.next[0] : next;
    if (road && road === car.avoid) return 0.0001;
    let appeal = next.turn === 'u-turn' ? 0.01 : next.turn === 'straight' ? 1.6 : next.turn === 'around' ? 1.2 : 1;
    if (road && !road.isJunction) {
      // Main roads draw traffic, full ones and dead ends do not.
      appeal *= road.limit / 13;
      appeal /= 1 + (road.cars.length * 24) / road.length;
      if (road.next.length === 0) appeal *= 0.15;
      if (road.narrow > this.#step) appeal *= 0.2;
    }
    // Buses and lorries keep to roads with room for them, and out of corners that would take them over the kerb.
    if (isLong(car.size)) {
      if (road && road.limit < MAIN_ROAD) appeal *= 0.02;
      if (next.slowest < SHARP || this.#isSharp(car, next)) appeal *= 0.01;
    }
    return appeal;
  }

  /** Whether this way through a junction turns more than a long vehicle can over its length, from one road to the next. */
  #isSharp(car: Car, next: Track): boolean {
    if (!next.isJunction || next.next[0]?.isJunction !== false) return false;
    let length = next.length;
    let i = car.route.length - 1;
    for (; i > 0 && car.route[i]?.isJunction; i--) length += car.route[i]?.length ?? 0;
    const from = car.route[i];
    if (!from || from.isJunction) return false;
    from.at(from.length, turned);
    const { tx, tz } = turned;
    next.at(next.length, turned);
    return Math.acos(clamp(tx * turned.tx + tz * turned.tz, -1, 1)) > length / TURNS_IN;
  }

  // --- Looking around ----------------------------------------------------------------------------

  #look(car: Car, dt: number): void {
    const { temper, v } = car;
    const hurry = car.panic > 0;
    const track = car.track;
    this.#plan(car);
    if (car.backing > 0 && (car.wary > 0 || !this.#isFreeBehind(car, 0.7))) car.backing = 0;
    const reach = track.nearest(car.vehicle.position.x, car.vehicle.position.z, car.s, 1);
    // The limit, bends on this lane and the next ones, and the weather.
    const pace = temper.pace * this.pace * (hurry ? 1.45 : 1);
    const push = car.nudged > 0 ? 1.2 : 1;
    let wanted = Math.min(track.limit * pace * push, track.speedAt(Math.min(reach, car.s)) * Math.max(1, pace));
    let start = track.length - car.s;
    for (let i = 1; i < car.route.length && start < 70; i++) {
      const next = car.route[i];
      if (!next) break;
      const bend = next.speedAt(0) * (hurry ? 1.2 : 1);
      wanted = Math.min(wanted, Math.sqrt(bend * bend + 2 * EASY * Math.max(0, start - 1)));
      start += next.length;
    }
    // Back to the lane without haste.
    if (car.lost > 0.2) wanted = Math.min(wanted, 3.5);
    if (car.freed > 0) wanted = Math.min(wanted, CAREFUL);
    let accel = free(v, wanted, temper.pull * (hurry ? 1.6 : 1));
    car.blocked = car.reason === 'thing' && car.still > 2;
    car.reason = 'nothing';

    const [lead, gap] = this.#leader(car);
    car.boxed = lead !== undefined && gap < 5.5 && lead.v < 0.3 && v < 0.3 && car.still > 2;
    if (lead) {
      const headway = hurry ? 0.6 : temper.headway * this.caution;
      // With space to back out, for someone who has to get round something.
      const space = lead.reason === 'thing' || lead.passing ? 4.5 : 2;
      const behind = follow(v, gap, Math.max(0, lead.v), space, headway, temper.pull);
      if (behind < accel) {
        accel = behind;
        if (gap < 12) car.reason = lead.reason === 'signal' || lead.reason === 'turn' ? lead.reason : 'car';
      }
    }
    accel = Math.min(accel, this.#lines(car, dt));
    accel = Math.min(accel, this.#avoid(car, wanted), this.#letThrough(car));
    if (car.bay) accel = Math.min(accel, this.#dock(car, car.bay));
    else if (car.nudged > 0 && car.wantedSide === 0 && !car.from && !track.isJunction) car.wantedSide = -0.5;
    if (!car.vehicle.kinematic && !car.passing && car.stuck < 5 && Math.abs(car.offset - car.side) > 0.8) accel = Math.min(accel, this.#swing(car));
    accel = Math.min(accel, this.#squeezeBy(car), this.#mindPeople(car));
    if (isLong(car.size)) accel = Math.min(accel, this.#fallBehind(car));
    if (car.dodge > 0) car.wantedSide = car.dodgeSide * Math.min(1.3, (track.width - car.size.width) / 2 + 0.5);
    if (car.wary > 0 && v < 1.5) accel = Math.min(accel, -2);
    car.accel = accel;
    if (!car.bay) this.#overtake(car, lead, gap, wanted);
    this.#signalTurns(car);
    this.#wait(car, dt, lead, gap);
  }

  /** The next car on the way, and the metres between the two bumpers. */
  readonly #found: [Car | undefined, number] = [undefined, Infinity];
  #leader(car: Car): [Car | undefined, number] {
    const found = this.#found;
    found[0] = undefined;
    found[1] = Infinity;
    const see = 15 + car.v * 4;
    let start = -car.s;
    for (let i = 0; i < car.route.length && start < see; i++) {
      const track = car.route[i];
      if (!track) break;
      for (const other of track.cars) {
        if (other === car) continue;
        const on = other.track === track ? other.s : other.fromS;
        this.#consider(car, other, start + on);
      }
      // Those who have just turned off another way still stick out into this one.
      for (const { track: sibling, split } of track.siblings) {
        for (const other of sibling.cars) {
          if (other !== car && other.track === sibling && other.s - other.back < split + 0.5) this.#consider(car, other, start + other.s);
        }
      }
      if (found[1] < Infinity) break;
      start += track.length;
    }
    // Half in another lane, it has to mind those who are there too.
    if (car.from) for (const other of car.from.cars) if (other !== car && other.track === car.from) this.#consider(car, other, other.s - car.fromS);
    if (car.passing && Math.abs(car.wantedSide) > 1) {
      const beside = car.wantedSide < 0 ? car.track.left : car.track.right;
      if (beside) for (const other of beside.cars) if (other.track === beside) this.#consider(car, other, (other.s * car.track.length) / beside.length - car.s);
    }
    return found;
  }

  #consider(car: Car, other: Car, distance: number): void {
    // Side by side after a lane change: the one with the lower number goes first.
    if (distance < 0 || (distance < 0.5 && other.number > car.number)) return;
    const gap = distance - car.half - other.back;
    if (gap >= this.#found[1]) return;
    this.#found[0] = other;
    this.#found[1] = gap;
  }

  /** Signals, junctions and crossings. */
  #lines(car: Car, dt: number): number {
    const { v, half } = car;
    // Where a driver has to know whether to stop.
    const decide = (v * v) / (2 * EASY) + v * 0.5 + 3;
    let accel = Infinity;
    let start = -car.s;
    let waiting = false;
    if (car.track.isJunction) {
      const mind = this.#giveWay(car, car.track, start);
      accel = Math.min(accel, mind);
      if (mind < 0) car.reason = 'turn';
    }
    for (let i = 0; i < car.route.length; i++) {
      const track = car.route[i];
      if (!track || start - half > decide) break;
      const line = lineAt(track);
      for (const stop of track.stops) {
        const gap = start + stop.at - half;
        if (stop === line || gap < -0.5 || gap > decide || !this.#mustStop(car, stop, gap)) continue;
        accel = Math.min(accel, halt(v, gap));
        if (accel < 0) car.reason = 'signal';
      }
      start += track.length;
      const next = car.route[i + 1];
      if (!next?.isJunction) continue;
      const past = start - half - (line ? track.length - line.at : 0.3);
      const gap = past - track.setback;
      if (gap > decide) break;
      if ((car.boxed || car.blocked) && start - half > 0) {
        // Leaves the junction to those who can use it.
        this.#revoke(car, next);
        accel = Math.min(accel, halt(v, Math.max(0, gap)));
        break;
      }
      if (next.holders.includes(car)) {
        // Allowed, but the lights may have changed before it got here.
        if (line?.signal && gap > 1 && this.#outside.signal(line.signal) !== 2 && (v * v) / (2 * gap) < 2.6 && car.panic <= 0) this.#revoke(car, next);
        else {
          accel = Math.min(accel, this.#giveWay(car, next, start));
          continue;
        }
      }
      if (past < -half) {
        // Already past the line, for example after a crash.
        this.#grant(car, next);
        continue;
      }
      if (this.#mayEnter(car, next, start, line, i + 1)) {
        this.#grant(car, next);
        continue;
      }
      waiting = v < 0.4 && gap < 6;
      accel = Math.min(accel, halt(v, Math.max(0, gap)));
      break;
    }
    car.waited = waiting && car.reason !== 'signal' ? car.waited + dt : waiting ? 0 : Math.max(0, car.waited - dt * 3);
    return accel;
  }

  #revoke(car: Car, track: Track): void {
    if (car.leave.delete(track)) drop(track.holders, car);
  }

  #grant(car: Car, track: Track): void {
    track.holders.push(car);
    car.leave.set(track, ++this.#grants);
  }

  /** At a crossing between junctions. */
  #mustStop(car: Car, stop: Stop, gap: number): boolean {
    if (car.panic > 0) return false;
    const needed = (car.v * car.v) / (2 * Math.max(gap, 0.3));
    if (needed > 4.5) return false;
    if (stop.signal) {
      const state = this.#outside.signal(stop.signal);
      return state !== 2 && !(state === 3 && needed > 2.4);
    }
    return stop.kind === 'zebra' && this.#outside.crossing(stop.id);
  }

  #mayEnter(car: Car, track: Track, start: number, line: Stop | undefined, index: number): boolean {
    const { v, half, back, panic } = car;
    if (line?.signal && panic <= 0) {
      const state = this.#outside.signal(line.signal);
      const gap = Math.max(0.3, start - half);
      if (state !== 2 && !(state === 3 && (v * v) / (2 * gap) > 2.4)) {
        car.reason = 'signal';
        return false;
      }
    }
    car.reason = 'turn';
    car.starved = false;
    // Everybody has to stop at a stop sign.
    if (line?.kind === 'stop' && car.waited < 0.4 && panic <= 0) return false;
    if (track.conflicts.length === 0) return true;
    const patience = Math.max(0.3, 1.6 - car.waited * 0.06);
    if (car.waited < 40 && !this.#hasRoom(car, track, index)) {
      if (car.waited > 4) this.#detour(car, track, index);
      return false;
    }
    if (track.turn === 'enter' && car.waited < 30 && isLong(car.size) && this.#hasLongOne(car)) return false;
    const top = Math.max(track.speedAt(0), 3);
    for (const conflict of track.conflicts) {
      const { other } = conflict;
      const into = timeFor(start + conflict.from - half, v, top);
      const out = latest(start + conflict.to + back, v, track.slowest);
      for (const holder of other.holders) if (holder !== car && !this.#passes(car, holder, conflict, into, out, start + track.length)) return false;
      // After somebody who has waited much longer.
      for (let i = 0; i < other.comingCount; i++) {
        const coming = other.coming[i];
        if (coming?.car.starved && coming.distance < 9 && !car.track.isJunction && coming.car.waited > car.waited + 14 && !other.holders.includes(coming.car) && v < 9) return false;
      }
      if (panic > 0 || car.waited > 30 || other.rank <= track.rank) continue;
      for (let i = 0; i < other.comingCount; i++) {
        const coming = other.coming[i];
        if (coming && coming.car !== car && !this.#leavesTime(coming, conflict, out + patience)) {
          car.starved = true;
          return false;
        }
      }
    }
    return true;
  }

  /** Whether another long vehicle is on the roundabout: two would take up most of it, and touch in its bends. */
  #hasLongOne(car: Car): boolean {
    const { x, z } = car.vehicle.position;
    for (const other of this.cars) {
      const at = other.vehicle.position;
      if (other !== car && other.track.isJunction && isLong(other.size) && Math.hypot(at.x - x, at.z - z) < 45) return true;
    }
    return false;
  }

  /** Whether a car with leave to go is out of the way before or after another needs the place. */
  #passes({ v, half, back, waited }: Car, holder: Car, conflict: Conflict, into: number, out: number, remaining: number): boolean {
    const { other } = conflict;
    const at = holder.along(other);
    if (at === undefined || at - holder.back > conflict.otherTo + 0.4) return true;
    if (conflict.merges) {
      // Into the same lane: behind it, with some room.
      const space = remaining - (other.length - at) - holder.back - half;
      if (space > 3 + Math.max(0, v - holder.v) * 2 && holder.v > 1) return true;
      return -space - (holder.half + holder.back + half + back) > 4 + Math.max(0, holder.v - v) * 2.5 + holder.v * 0.5 && v > 2;
    }
    // Both have waited for each other, or it has broken down.
    if (waited > 20 && holder.v < 0.1 && at + holder.half < conflict.otherFrom) return true;
    const top = Math.max(holder.v, conflict.other.speedAt(0), 3);
    if (at + holder.half < conflict.otherFrom - 2 && out + Math.max(0.3, 0.8 - waited * 0.03) < timeFor(conflict.otherFrom - at - holder.half, holder.v, top)) return true;
    // Or well before.
    return holder.v > 2.5 && holder.accel > -1 && latest(conflict.otherTo - at + holder.back, holder.v, Math.min(holder.v, other.slowest)) + Math.max(0.5, 1.1 - waited * 0.03) < into;
  }

  #leavesTime({ car, distance }: Coming, conflict: Conflict, needed: number): boolean {
    const { other } = conflict;
    const line = lineAt(other.before[0]);
    if (line?.signal && this.#outside.signal(line.signal) !== 2) return true;
    // Held up by something else.
    if (car.v < 0.5 && car.still > 2) return true;
    return timeFor(distance + conflict.otherFrom - car.half, car.v, Math.max(car.v, other.limit * 0.8)) > needed;
  }

  /** Nobody drives into a junction that they cannot leave. */
  #hasRoom(car: Car, track: Track, index: number): boolean {
    if (track.turn === 'enter') {
      // It must not have to stop with its tail across the entry.
      let start = 0;
      for (let i = index + 1; i < car.route.length && start < car.half + car.back * 2; i++) {
        const next = car.route[i];
        if (!next) break;
        for (const other of next.cars) if (other.track === next && other.v < 2 && start + other.s - other.back < car.half + car.back + 1.5) return false;
        start += next.length;
      }
    }
    // On a roundabout the next exit is soon enough.
    if (track.turn === 'around') return true;
    if (track.turn === 'enter' && !this.#canLeave(car, index)) return false;
    let exit: Track | undefined;
    for (let i = index + 1; i < car.route.length; i++) {
      const next = car.route[i];
      if (next && !next.isJunction) {
        exit = next;
        break;
      }
    }
    if (!exit || exit.length < car.half + car.back + 2) return true;
    let room = exit.length + 20;
    for (const other of exit.cars) {
      if (other === car) continue;
      const on = other.track === exit ? other.s : other.fromS;
      // Nobody knows when a car gets past something in its way.
      room = Math.min(room, on - other.back + (exit.narrow > this.#step ? 0 : Math.max(0, other.v - 1) * 3));
    }
    for (const before of exit.before) for (const other of before.holders) if (other !== car && other.track !== exit) room -= other.half + other.back + 2;
    return room > car.half + car.back + 1;
  }

  /** Before a roundabout: whether the road where it wants to leave has space for it and for all who are on their way there. */
  #canLeave(car: Car, index: number): boolean {
    let exit: Track | undefined;
    for (let i = index + 1; i < car.route.length && !exit; i++) if (!car.route[i]?.isJunction) exit = car.route[i];
    if (!exit) return true;
    let room = exit.length;
    for (const other of exit.cars) if (other.track === exit && other.v < 2.5) room = Math.min(room, other.s - other.back);
    if (room > 60) return true;
    for (const other of this.cars) if (other !== car && other.track.isJunction && other.route.includes(exit)) room -= other.half + other.back + 2;
    return room > car.half + car.back + 1;
  }

  /** Keeps out of the way of those who were allowed into the junction first, although it may go too. */
  #giveWay(car: Car, track: Track, start: number): number {
    const { v, half, back } = car;
    const mine = car.leave.get(track) ?? 0;
    const remaining = start + track.length;
    const top = Math.max(track.speedAt(0), 3);
    let accel = Infinity;
    for (const { other, from, to, otherFrom, otherTo, merges } of track.conflicts) {
      if (start + to + back < 0) continue;
      const gap = start + from - half - 0.5;
      for (const holder of other.holders) {
        if (holder === car || (holder.v < 0.1 && holder.still > 12)) continue;
        const at = holder.along(other);
        if (at === undefined || at - holder.back > otherTo) continue;
        const first = (holder.leave.get(other) ?? 0) < mine;
        const inside = at + holder.half > otherFrom;
        // Both have stood here for long: somebody has to begin.
        if (car.stuck > 25 && holder.v < 0.1 && !first) continue;
        if (merges) {
          // Whoever is closer to the lane goes first, and the other one follows.
          const ahead = remaining - (other.length - at);
          if (ahead < 0 || (ahead === 0 && !first)) continue;
          const space = ahead - half - holder.back;
          if (space > 0) accel = Math.min(accel, follow(v, space, holder.v, 1.5, 0.7, car.temper.pull));
          else if (gap > -0.5 && (first || inside)) accel = Math.min(accel, halt(v, Math.max(0, gap)));
          continue;
        }
        if (gap < -0.5) continue;
        if (!inside) {
          if (!first) continue;
          const fastest = Math.max(holder.v, other.speedAt(0), 3);
          const clearAt = latest(otherTo - at + holder.back, holder.v, other.slowest);
          if (timeFor(gap, v, top) > clearAt + 0.4 || latest(start + to + back, v, track.slowest) + 0.4 < timeFor(otherFrom - at - holder.half, holder.v, fastest)) continue;
        }
        // Nose to nose, the one that came first goes on.
        if (inside && !first && gap < 1 && v < 0.3 && holder.v < 0.3) continue;
        accel = Math.min(accel, halt(v, Math.max(0, gap)));
      }
    }
    return accel;
  }

  // --- Bays --------------------------------------------------------------------------------------

  /** Pulls in to a bay beside the lane. */
  #dock(car: Car, bay: Bay): number {
    const along = car.along(bay.track);
    if (along === undefined || along > bay.s + 2.5 || car.panic > 0) {
      if (bay.car === car) bay.car = undefined;
      car.bay = undefined;
      return Infinity;
    }
    const gap = bay.s - along;
    if (gap > 30) return Infinity;
    if (gap < 11) car.wantedSide = bay.side;
    if (gap > 0.6 || car.v > 0.15) return Math.min(halt(car.v, Math.max(0, gap)), free(car.v, gap < 14 ? 3 : 7, 1.5));
    this.#letGo(car);
    car.bay = bay;
    bay.car = car;
    car.mood = 'parked';
    car.side = car.offset;
    car.sideSpeed = car.wantedSide = 0;
    car.parked = 25 + this.#random() * 90;
    car.accel = car.aim = car.v = 0;
    this.#rest(car);
    return -1;
  }

  /** Stands in a bay until it is time to go, and there is a gap in the traffic. */
  #stay(car: Car, dt: number): void {
    car.accel = 0;
    car.parked -= dt;
    const { bay } = car;
    if (car.parked > 0 || !bay || (this.#step + car.number) % 20 !== 0) return;
    if (car.parked > -3) {
      car.vehicle.lights.indicators = 'right';
      return;
    }
    if (!this.parking?.isFreeAhead(bay)) {
      car.parked = 15;
      car.vehicle.lights.indicators = 'off';
      return;
    }
    if (!this.#isClearBehind(bay.track, bay.s)) return;
    car.bay = bay.car = undefined;
    car.scenery = false;
    car.mood = 'drives';
    car.side = car.offset;
    car.still = car.stuck = 0;
    this.#plan(car);
  }

  /** Whether nobody has to brake for a car that pulls out there. */
  #isClearBehind(track: Track, s: number): boolean {
    const clear = (on: Track, before: number): boolean =>
      on.cars.every((other) => {
        const gap = s + before - (other.track === on ? other.s : other.fromS);
        return gap < -9 || gap > 9 + other.v * 4.5;
      });
    return clear(track, 0) && track.before.every((before) => clear(before, before.length));
  }

  // --- Things in the way -------------------------------------------------------------------------

  #avoid(car: Car, wanted: number): number {
    const { things } = this;
    const { x, z } = car.vehicle.position;
    const { v, half, back } = car;
    const own = car.size.width / 2;
    const reach = SIGHT - 5;
    const { blocks } = this;
    blocks.length = 0;
    let accel = Infinity;
    let stuckBehind = false;
    const toBay = car.bay ? car.bay.s - (car.along(car.bay.track) ?? -Infinity) : 0;
    for (let i = 0; i < things.count; i++) {
      const thing = things.list[i];
      if (!thing || thing.entity === car.vehicle.entity || (thing.entity !== null && thing.entity === car.vehicle.trailer?.entity)) continue;
      const away = (thing.x - x) ** 2 + (thing.z - z) ** 2;
      if (away > (reach + thing.long) ** 2) continue;
      const at = this.#locate(car, thing);
      if (at === undefined || Math.abs(there.y - thing.y) > 2.5) continue;
      // Its shadow on the lane.
      const along = Math.abs(thing.fx * there.tx + thing.fz * there.tz);
      const across = Math.sqrt(Math.max(0, 1 - along * along));
      const wide = along * thing.wide + across * thing.long;
      const long = along * thing.long + across * thing.wide;
      const gap = at - long - half;
      const lead = thing.vx * there.tx + thing.vz * there.tz;
      const drift = -thing.vx * there.tz + thing.vz * there.tx;
      let aside = (thing.x - there.x) * -there.tz + (thing.z - there.z) * there.tx;
      // Whatever stands beyond the bay that it turns into does not matter.
      if (at + long + back < 0 || (car.bay && at > toBay + half)) continue;
      const elbow = thing.kind === 'vehicle' ? (car.stuck > 4 ? TIGHT : ELBOW) : 0.55;
      const standing = thing.still > (thing.kind === 'vehicle' ? 1.2 : 2.5);
      if (standing) {
        // To be driven round.
        const [passLeft, passRight] = [aside - wide - own - elbow, aside + wide + own + elbow];
        if (passLeft < 0 && passRight > 0) {
          this.#block(gap, at + long + back, passLeft, passRight);
        }
      } else if (gap > 0) {
        // Where it will be when the car gets there.
        const time = Math.min(1.8, gap / Math.max(v, 2));
        const later = aside + drift * time;
        if (Math.sign(later) !== Math.sign(aside) || Math.abs(later) < Math.abs(aside)) aside = Math.abs(later) < wide || later * aside < 0 ? 0 : later;
      }
      // How far to the side the car will be by then.
      const off = car.offset - car.wantedSide;
      const settled = off * Math.exp(-Math.max(0, gap) / Math.max(5, v * 1.3));
      // At walking pace the wheels can be turned further, and the nose swings out more than the middle of the car.
      const sharp = Math.sign(off) * Math.max(0, Math.abs(off) - Math.max(0, gap) * (car.stuck > 4 ? 0.65 : 0.35));
      const side = car.wantedSide + (v < 3 && Math.abs(sharp) < Math.abs(settled) ? sharp : settled);
      if (Math.abs(aside - side) > wide + own + (standing ? (car.squeeze > 0 ? -0.45 : car.stuck > 4 ? 0.02 : 0.12) : elbow * 0.8)) continue;
      // They wait for the car and the car waits for them. Someone has to go first, and the player gets longer.
      if (thing.long < 0.5 && gap < 4 && (thing.kind === 'player' ? thing.still > 25 : thing.still > 4 || car.stuck > STREAM) && car.stuck > 4 + car.temper.nerve * 5) {
        if (car.edging <= 0) this.#honk(car, 0.5 + car.temper.nerve);
        car.edging = 5;
      }
      if (car.edging > 0 && thing.long < 0.5) {
        if (gap < 3) car.edging = Math.max(car.edging, 2);
        accel = Math.min(accel, free(v, EDGE, car.temper.pull));
        continue;
      }
      // Beside it already: carry on slowly.
      if (gap < -half) {
        accel = Math.min(accel, free(v, 2.5, 1));
        continue;
      }
      // Stops where it can still steer out.
      const space = standing && thing.kind === 'vehicle' && !car.passing && car.edging <= 0 && Math.abs(car.offset) < 1.2 ? 4.5 : 1.4;
      const stop = follow(v, gap, clamp(lead, 0, 30), space, 0.7, car.temper.pull);
      if (stop < accel) {
        accel = stop;
        // Too late to stop: round it.
        if (stop < -6.5 && gap < 16 && v > 4 && car.dodge <= 0 && !car.from) {
          car.dodge = 1;
          car.dodgeSide = aside > side ? -1 : 1;
        }
        if (stop < 0.2) {
          car.reason = 'thing';
          stuckBehind = true;
        }
      }
    }
    const row = this.#row(12 + v * 2.2);
    car.close = row?.near ?? 0;
    if (!row) {
      if (car.wantedSide !== 0 && !car.from) car.wantedSide = 0;
      car.passing = false;
    } else {
      const { near } = row;
      // Oncoming drivers can count on nobody who is on their side of the road.
      if (car.offset > 0.9) this.#claim(car, row.far);
      this.#pass(car, row, wanted);
      // Slowly past.
      if (car.wantedSide !== 0 && near < 25) {
        const turning = near > 0 && near < 9 && Math.abs(car.offset - car.wantedSide) > 0.4;
        accel = Math.min(accel, free(v, turning ? 1.8 : 6.5, car.temper.pull));
      }
    }
    // Far from the player nobody sees it brush past, and there it cannot reverse.
    if (car.vehicle.kinematic && car.passing && car.stuck > 10) car.squeeze = 6;
    if (stuckBehind && v < 1 && car.s < 45) car.track.narrow = this.#step + 5400;
    if (stuckBehind && !car.passing && v < 0.3 && car.stuck > 3 + car.temper.nerve * 5) this.#honk(car, 0.5 + car.temper.nerve);
    return accel;
  }

  /** Standing things that need to be driven round, in the order in which the car meets them. Used again and again. */
  readonly blocks: Block[] = [];
  readonly #spare: Block[] = [];
  readonly #whole: Block = { near: 0, far: 0, left: 0, right: 0 };

  #block(near: number, far: number, left: number, right: number): void {
    const { blocks } = this;
    const block = this.#spare[blocks.length] ?? { near: 0, far: 0, left: 0, right: 0 };
    this.#spare[blocks.length] = block;
    block.near = near;
    block.far = far;
    block.left = left;
    block.right = right;
    let i = blocks.length;
    blocks.push(block);
    for (; i > 0 && (blocks[i - 1]?.near ?? 0) > near; i--) blocks[i] = blocks[i - 1] ?? block;
    blocks[i] = block;
  }

  /** The first one within some metres, together with those that follow so closely that nobody pulls in between. */
  #row(within: number): Block | undefined {
    const [first] = this.blocks;
    if (!first || first.near > within) return undefined;
    const whole = Object.assign(this.#whole, first);
    for (const { near, far, left, right } of this.blocks) {
      if (near > whole.far + PULL_IN) break;
      whole.far = Math.max(whole.far, far);
      whole.left = Math.min(whole.left, left);
      whole.right = Math.max(whole.right, right);
    }
    return whole;
  }

  /** Finds a thing beside the route. Leaves the nearest place on the route in `there` and returns the metres to it. */
  #locate(car: Car, thing: Thing): number | undefined {
    let start = -car.s;
    let best: number | undefined;
    let least = 36;
    for (let i = 0; i < car.route.length && start < SIGHT; i++) {
      const track = car.route[i];
      if (!track) break;
      const [from, to] = [Math.max(0, -start - 8), Math.min(track.length, SIGHT - start + 8)];
      if (to > from) {
        const s = track.nearest(thing.x, thing.z, (from + to) / 2, (to - from) / 2);
        track.at(s, here);
        const away = (here.x - thing.x) ** 2 + (here.z - thing.z) ** 2;
        if (away < least) {
          least = away;
          best = start + s;
          Object.assign(there, here);
        }
      }
      start += track.length;
    }
    return best;
  }

  /** Steers round what stands in the way, on the side with less to do and enough room. */
  #pass(car: Car, { left, right, far }: Block, wanted: number): void {
    const { track, v } = car;
    const own = car.size.width / 2;
    const room = track.width / 2;
    // The kerb is on the left, unless there is another lane.
    const leftmost = track.left && !track.left.bus ? -track.width : own - room - (car.stuck > 4 ? KERB : 0.15);
    const rightmost = track.right ? track.width : track.opposite ? track.width + track.opposite.width / 2 - own : room - own + 0.1;
    const fitsLeft = left >= leftmost;
    const fitsRight = right <= rightmost;
    if (!fitsLeft && !fitsRight) {
      if (!car.from) car.wantedSide = 0;
      car.passing = false;
      return;
    }
    const goLeft = fitsLeft && (!fitsRight || -left < right);
    const side = goLeft ? left : right;
    const outside = Math.abs(side) + own > room + (track.width < NARROW ? 0 : 0.35);
    if (!outside || car.passing) {
      car.wantedSide = side;
      if (outside) {
        car.passing = true;
        if (!goLeft) this.#claim(car, far);
      }
      return;
    }
    if (this.#isClear(car, goLeft ? track.left : (track.right ?? track.opposite), far, goLeft || track.right !== undefined, wanted)) {
      car.passing = true;
      car.wantedSide = side;
      this.#claim(car, far);
      // From where it stands, not from where it wanted to be.
      if (v < 2) car.side = car.offset;
    } else {
      car.wantedSide = 0;
      this.#claim(car, far);
    }
  }

  /** Out of a tight corner it can end up in front of someone who waits in the lane beside its own. */
  #swing(car: Car): number {
    const { v, half, vehicle: { position: { x, y, z }, rotation } } = car;
    const [fx, fz] = [-2 * (rotation.x * rotation.z + rotation.w * rotation.y), -(1 - 2 * (rotation.x ** 2 + rotation.y ** 2))];
    let accel = Infinity;
    for (const other of this.cars) {
      const at = other.vehicle.position;
      const [dx, dz] = [at.x - x, at.z - z];
      const along = dx * fx + dz * fz;
      if (other === car || along < 0 || along > 14 || Math.abs(at.y - y) > 2) continue;
      const turn = other.vehicle.rotation;
      const cos = Math.min(1, Math.abs(-2 * (turn.x * turn.z + turn.w * turn.y) * fx - (1 - 2 * (turn.x ** 2 + turn.y ** 2)) * fz));
      const sin = Math.sqrt(1 - cos * cos);
      const wide = other.size.width / 2;
      if (Math.abs(dz * fx - dx * fz) > car.size.width / 2 + sin * other.half + cos * wide - 0.1) continue;
      const gap = along - half - cos * other.half - sin * wide;
      if (gap > -0.5 && gap < 0.5 + v * 0.4 + (v * v) / 6) accel = Math.min(accel, halt(v, Math.max(0, gap - 0.2)));
    }
    return accel;
  }

  /** The ends of a long vehicle swing out in a bend, so two of them never go into a junction side by side. */
  #fallBehind(car: Car): number {
    const { v, half, number, track, vehicle: { position: { x, y, z }, rotation } } = car;
    if (track.isJunction || track.length - car.s > half + 6 || car.stuck > 8) return Infinity;
    const [fx, fz] = [-2 * (rotation.x * rotation.z + rotation.w * rotation.y), -(1 - 2 * (rotation.x ** 2 + rotation.y ** 2))];
    let accel = Infinity;
    for (const other of this.cars) {
      if (other === car || !isLong(other.size)) continue;
      const at = other.vehicle.position;
      const [dx, dz] = [at.x - x, at.z - z];
      const along = dx * fx + dz * fz;
      if (along > half + other.back + 6 || Math.abs(dz * fx - dx * fz) > 5 || Math.abs(at.y - y) > 2) continue;
      if (along < -0.5 || (along < 0.5 && other.number > number)) continue;
      // Not those who come towards it.
      const turn = other.vehicle.rotation;
      if (-2 * (turn.x * turn.z + turn.w * turn.y) * fx - (1 - 2 * (turn.x ** 2 + turn.y ** 2)) * fz < 0.3) continue;
      accel = Math.min(accel, halt(v, Math.max(0, along - half - other.back - 1)));
    }
    return accel;
  }

  /** Whoever is in front of the bonnet, or will be in a moment, wherever the lane goes. */
  #mindPeople(car: Car): number {
    const { things } = this;
    const { v, half, vehicle: { position: { x, y, z }, rotation } } = car;
    const [fx, fz] = [-2 * (rotation.x * rotation.z + rotation.w * rotation.y), -(1 - 2 * (rotation.x ** 2 + rotation.y ** 2))];
    const reach = half + 2.5 + v * 0.6 + (v * v) / 7;
    let accel = Infinity;
    for (let i = 0; i < things.count; i++) {
      const thing = things.list[i];
      if (!thing || thing.kind !== 'person') continue;
      const [dx, dz] = [thing.x - x, thing.z - z];
      if (Math.abs(dx) > reach || Math.abs(dz) > reach || Math.abs(thing.y - y) > 2) continue;
      const along = dx * fx + dz * fz;
      if (along < half * 0.5 || along > reach) continue;
      const time = clamp((along - half) / Math.max(v, 1.5), 0, 1.2);
      const across = dz * fx - dx * fz;
      const later = across + (thing.vz * fx - thing.vx * fz) * time;
      // Those who stand still at the edge are waiting for the car to go.
      const wide = car.size.width / 2 + (thing.still > 1 ? 0.08 : 0.4);
      // Now, by then, or in between.
      if (Math.min(across, later) > wide || Math.max(across, later) < -wide) continue;
      if (car.edging > 0) {
        accel = Math.min(accel, free(v, EDGE, car.temper.pull));
        continue;
      }
      accel = Math.min(accel, halt(v, Math.max(0, along - half - 0.9)));
      if (accel < 0) car.reason = 'thing';
      if ((thing.still > 4 || car.stuck > STREAM) && car.stuck > 4 + car.temper.nerve * 5) {
        if (car.edging <= 0) this.#honk(car, 0.5 + car.temper.nerve);
        car.edging = 5;
      }
      if (v < 0.3 && car.stuck > 3 + car.temper.nerve * 5) this.#honk(car, 0.5 + car.temper.nerve);
    }
    return accel;
  }

  /** In a street where two vans hardly fit, both keep to their kerb and slow down. */
  #squeezeBy(car: Car): number {
    const { track, v } = car;
    if (track.width >= NARROW || !track.opposite || car.passing || car.wantedSide !== 0 || car.vehicle.kinematic) return Infinity;
    const { x, z } = car.vehicle.position;
    const s = track.opposite.nearest(x, z, track.opposite.length / 2, track.opposite.length);
    for (const other of track.opposite.cars) {
      const gap = s - other.s;
      if (gap < -car.back - other.half || gap > 14 + v * 2) continue;
      car.wantedSide = Math.min(-0.05, (car.size.width - track.width) / 2 - 0.05);
      return free(v, 3.6, car.temper.pull);
    }
    return Infinity;
  }

  /** Asks oncoming drivers to wait before something that stands in this car's lane, so that it gets through some time. */
  #claim(car: Car, far: number): void {
    const { track } = car;
    if (track.right || !track.opposite || track.claim.until > this.#step) return;
    const { claim } = track.opposite;
    if (claim.until > this.#step && claim.car !== car) return;
    const { x, z } = car.vehicle.position;
    claim.car = car;
    claim.from = track.opposite.nearest(x, z, track.opposite.length / 2, track.opposite.length) - far - 5;
    claim.until = this.#step + 200;
  }

  /** Lets such a car through, if there is still time to stop. */
  #letThrough({ v, half, s, stuck, track: { claim, cars }, panic }: Car): number {
    if (claim.until <= this.#step || panic > 0) return Infinity;
    if (stuck > 14) {
      // After a while it is their turn, unless they would only fill the gap that the other one needs.
      let queue = false;
      for (const other of cars) if (other.s > s && other.s < s + 45 && other.v < 1) queue = true;
      if (!queue) return Infinity;
    }
    const gap = claim.from - s - half;
    return gap < 0 || (v * v) / (2 * Math.max(gap, 0.1)) > 2.8 ? Infinity : halt(v, gap);
  }

  /** Whether the lane beside is free for as long as it takes to go past something that ends `far` metres ahead. */
  #isClear(car: Car, beside: Track | undefined, far: number, same: boolean, wanted: number): boolean {
    if (!beside) return true;
    const { x, z } = car.vehicle.position;
    const s = beside.nearest(x, z, beside.length / 2, beside.length);
    const time = timeFor(far + 4, car.v, Math.min(6.5, Math.max(3, wanted)));
    const patience = Math.max(0.5, 2 - car.stuck * 0.06);
    for (const other of beside.cars) {
      if (other.track !== beside) continue;
      if (same) {
        const gap = other.s - s;
        if (gap > -(other.half + car.back + 2 + Math.max(0, other.v - car.v) * 3) && gap < car.half + other.back + 2) return false;
        // Or no way out of it on the other side.
        if (gap > 0 && gap < far + 14 && other.v < 2.5) return false;
      } else {
        const gap = s - other.s;
        // It waits, or is about to.
        const { claim } = beside;
        if (claim.car === car && claim.until > this.#step && this.#letThrough(other) !== Infinity) continue;
        // Whoever reaches no further than its nose is no longer in its way.
        if (gap > car.half - other.half + 0.6 && gap < far + 5 + (time + patience) * Math.max(other.v, other.accel > 0 ? 4 : 0)) return false;
      }
    }
    if (same) return true;
    // Those who are about to turn into it.
    const left = s - far - 5;
    for (const before of beside.before) {
      for (const holder of before.holders) if (left - (time + patience) * Math.max(holder.v, 4) < 0) return false;
      for (const other of before.cars) if (left - (time + patience) * Math.max(other.v, 4) < 0) return false;
    }
    return true;
  }

  /** On a road with more lanes: moves over if the one beside is faster, and back to the left when it is free. */
  #overtake(car: Car, lead: Car | undefined, gap: number, wanted: number): void {
    const { track } = car;
    if (car.from || track.isJunction || car.passing || car.v < 3 || track.length - car.s < 55 + car.v * 3 || car.s < 12) return;
    const slow = lead !== undefined && gap < 12 + car.v * 2.5 && lead.v < wanted * 0.82;
    let target: Track | undefined;
    if (slow) target = track.right && !track.right.bus ? track.right : track.left;
    else if (track.left && (!lead || gap > 40) && this.#random() < 0.02) target = track.left;
    if (!target || target.bus || target.next.length === 0) return;
    const { x, z } = car.vehicle.position;
    const s = target.nearest(x, z, car.s, 30);
    for (const other of target.cars) {
      const on = (other.track === target ? other.s : other.fromS) - s;
      const room = car.back + other.back + 4;
      if (on >= 0 ? on < room + Math.max(0, car.v - other.v) * 3 + car.v * 0.5 : -on < room + Math.max(0, other.v - car.v) * 4 + other.v * 0.7) return;
      if (slow && on > 0 && on < 45 && other.v < lead.v + 1) return;
    }
    // Only the lane changes. Where it is now becomes a distance from the middle of the new one.
    for (const each of car.route) this.#revoke(car, each);
    car.from = track;
    car.fromS = car.s;
    car.route.length = 0;
    car.route.push(target);
    car.indicator = target === track.right ? 'right' : 'left';
    car.side = car.offset = target.aside(x, z, s, here);
    car.wantedSide = 0;
    car.s = s;
    this.#plan(car);
    this.#touch(target).cars.push(car);
  }

  #signalTurns(car: Car): void {
    if (car.from) return;
    car.indicator = 'off';
    if (car.bay) {
      const along = car.along(car.bay.track);
      if (along !== undefined && car.bay.s - along < 35) car.indicator = 'left';
      return;
    }
    // Out of a bay.
    if (car.side < -1.2 && car.wantedSide === 0) {
      car.indicator = 'right';
      return;
    }
    if (car.passing) {
      if (Math.abs(car.wantedSide - car.side) > 0.4) car.indicator = car.wantedSide > car.side ? 'right' : 'left';
      return;
    }
    let start = -car.s;
    for (let i = 0; i < car.route.length && start < 12 + car.v * 2.6; i++) {
      const track = car.route[i];
      if (!track) return;
      if (track.turn === 'left' || track.turn === 'right') {
        car.indicator = track.turn;
        return;
      }
      if (track.turn === 'u-turn') car.indicator = 'right';
      // Off the roundabout to the left, as in the Highway Code.
      if (track.turn === 'leave' && start < 9) car.indicator = 'left';
      if (car.indicator !== 'off') return;
      start += track.length;
    }
  }

  /** Counts how long it has stood, and what for. */
  #wait(car: Car, dt: number, lead: Car | undefined, gap: number): void {
    // Backing out and trying again does not count as getting on.
    if (car.v > 3) car.thwarted = 0;
    else if (car.reason === 'thing') car.thwarted += dt;
    if (car.v > 0.5) {
      car.still = car.stuck = car.jammed = 0;
      // Under way again.
      if (car.v > 4 && car.lost === 0) car.tries = 0;
      return;
    }
    car.still += dt;
    if (car.reason === 'signal') car.stuck = 0;
    else car.stuck += dt;
    if (!car.vehicle.kinematic && ((car.stuck > HOPELESS && car.still > HOPELESS) || car.thwarted > THWARTED)) this.#pullOut(car);
    else if (!car.vehicle.kinematic && car.backing <= 0) {
      if (car.lost > 1.5 && car.still > 1) this.#findRoad(car);
      else this.#free(car, dt);
    }
    // Behind someone who does not go when they could.
    if (lead && gap < 5 && lead.still > 4 && lead.reason === 'nothing' && car.still > 4) this.#honk(car, 0.4);
  }

  /** Backs out if it drives against something, or has stood nose to nose with a car for a while. */
  #free(car: Car, dt: number): void {
    if (car.wary > 0 || car.edging > 0) return;
    const pushes = car.accel > 0.3 && car.aim > 0.5;
    // Too close to get round it, or half in the way of those who come towards it.
    const awkward = car.close < 3 || (!car.passing && Math.abs(car.offset) > 0.9);
    const blocked = car.reason === 'thing' && awkward && car.stuck > (car.passing ? 5 : 9) + car.temper.nerve * 6;
    car.jammed = pushes ? car.jammed + dt : 0;
    if (car.jammed < 2 && !blocked) return;
    car.jammed = car.stuck = 0;
    if (!this.#isFreeBehind(car)) return;
    // Further back every time, and then from the beginning.
    car.tries = (car.tries % MOST_TRIES) + 1;
    car.backing = 1.3 + car.tries * 0.35;
  }

  /** Pushed off its lane, it takes the nearest one that goes its way, or turns round a little and tries again. */
  #findRoad(car: Car): void {
    const { x, z } = car.vehicle.position;
    const { x: qx, y: qy, z: qz, w: qw } = car.vehicle.rotation;
    const track = this.network.nearest(x, z, -2 * (qx * qz + qw * qy), -(1 - 2 * (qx * qx + qy * qy)), 7);
    if (track) {
      this.rejoin(car, track, this.network.found.s);
      return;
    }
    car.still = 0;
    if (++car.tries > MOST_TRIES) {
      const any = this.network.nearest(x, z, -2 * (qx * qz + qw * qy), -(1 - 2 * (qx * qx + qy * qy)), 12, -0.2);
      if (!any) {
        this.giveUp(car);
        return;
      }
      this.rejoin(car, any, this.network.found.s);
      this.#pullOut(car);
    }
    else if (this.#isFreeBehind(car)) car.backing = 1.6;
  }

  /** Nothing else has helped. For a few seconds it follows its line without physics, and brushes past what is in the way. */
  #pullOut(car: Car): void {
    // Slowly, because people may stand there.
    car.freed = car.squeeze = car.edging = FREED;
    car.backing = car.stuck = car.lost = car.thwarted = 0;
    // From where it stands, and back to the middle no faster than any other car.
    car.side = clamp(car.offset, -4.5, 4.5);
    car.vehicle.setKinematic(true);
  }

  /** Whether it can reverse a few metres. */
  #isFreeBehind(car: Car, room = 1.4): boolean {
    // Not back into a junction.
    if (!car.track.isJunction && car.s < car.half + 3.5 && car.track.before.length > 0) return false;
    const { x, z } = car.vehicle.position;
    car.track.at(car.s, here);
    for (const other of this.cars) {
      if (other === car) continue;
      const [dx, dz] = [other.vehicle.position.x - x, other.vehicle.position.z - z];
      const back = -(dx * here.tx + dz * here.tz);
      if (back > 0 && back < car.back + other.half + room && Math.abs(-dx * here.tz + dz * here.tx) < 1.8) return false;
    }
    return true;
  }

  /** The driver does not get any further. It stands there until nobody looks. */
  giveUp(car: Car): void {
    car.mood = 'left';
    car.vehicle.setKinematic(false);
    pedals.brake = 1;
    car.vehicle.setControls(pedals);
    car.vehicle.lights.indicators = 'hazard';
    this.#letGo(car);
    car.still = 0;
  }

  #honk(car: Car, seconds: number): void {
    if (car.hush > 0) return;
    car.hush = 9 + (1 - car.temper.nerve) * 16;
    car.horn = seconds;
    this.hooks.horn?.(car, seconds);
  }

  /** Lets others make a driver sound the horn. */
  honk(car: Car, seconds: number): void {
    this.#honk(car, seconds);
  }

  // --- Moving ------------------------------------------------------------------------------------

  #move(car: Car, dt: number): void {
    const { vehicle } = car;
    if (car.mood === 'parked') return;
    car.panic = Math.max(0, car.panic - dt);
    car.nudged = Math.max(0, car.nudged - dt);
    if (car.wary > 0) {
      car.wary -= dt;
      car.courage -= dt;
    } else car.courage = Math.min(6, car.courage + dt * 0.2);
    car.dodge = Math.max(0, car.dodge - dt);
    car.squeeze = Math.max(0, car.squeeze - dt);
    car.edging = Math.max(0, car.edging - dt);
    car.freed = Math.max(0, car.freed - dt);
    car.horn = Math.max(0, car.horn - dt);
    car.hush = Math.max(0, car.hush - dt);
    if (car.mood === 'left') return;
    if (car.mood === 'stopped' && (car.shaken -= dt) <= 0) car.mood = 'drives';
    vehicle.lights.indicators = car.mood === 'stopped' ? 'hazard' : car.indicator;

    this.#steerAside(car, dt);
    if (vehicle.kinematic) {
      car.v = Math.max(0, car.v + car.accel * dt);
      if (car.v < 0.05 && car.accel <= 0) car.v = 0;
      car.aim = car.v;
      car.s += car.v * dt;
      if (car.from) car.fromS += car.v * dt;
      car.offset = car.side;
      if (!this.#advance(car)) return;
      this.#glide(car, dt);
    } else {
      this.#feel(car, dt);
      this.#steering.locate(car, dt);
      if (!this.#advance(car)) return;
      this.#steering.drive(car, dt);
    }
    if (car.from && Math.abs(car.offset) < 1.1) {
      car.from = undefined;
      car.indicator = 'off';
    }
  }

  /** Notices when the speed over the ground changes more than brakes and tyres could do. */
  #feel(car: Car, dt: number): void {
    const { last } = car;
    const { x, z } = car.vehicle.velocity;
    const jolt = last.known ? Math.hypot(x - last.x, z - last.z) : 0;
    last.x = x;
    last.z = z;
    last.known = true;
    if (jolt > JOLT) car.hit += jolt;
    if (car.hit === 0) return;
    // A crash takes a few steps.
    car.hitFor += dt;
    if (car.hitFor < 0.12) return;
    const strength = car.hit;
    car.hit = car.hitFor = 0;
    if (strength > CRASH) this.hooks.crash?.(car, strength);
  }

  /** The driver stops where the car is and gets over it. */
  stop(car: Car, seconds: number): void {
    if (car.mood !== 'drives' && car.mood !== 'stopped') return;
    car.mood = 'stopped';
    car.shaken = Math.max(car.shaken, seconds);
    car.backing = 0;
    if (car.bay?.car === car) car.bay.car = undefined;
    car.bay = undefined;
  }

  /** Moves smoothly towards the side where it should be, and no faster than the wheels would allow. */
  #steerAside(car: Car, dt: number): void {
    // Into a bay and out of it, the wheels are turned as far as they go.
    const tight = car.v < 5 && (car.passing || Math.abs(car.side - car.wantedSide) > 1);
    const most = Math.min(car.dodge > 0 ? 2.8 : 1.9, car.v * (tight ? (car.v < 2.5 ? 0.6 : 0.42) : 0.24));
    const pull = (car.wantedSide - car.side) * 1.5 - car.sideSpeed * 2.4;
    car.sideSpeed = clamp(car.sideSpeed + pull * dt, -most, most);
    car.side += car.sideSpeed * dt;
  }

  /** Goes on to the next lane at the end of this one. Returns false if the car is gone. */
  #advance(car: Car): boolean {
    while (car.s > car.track.length) {
      const old = car.track;
      if (car.route.length < 2) {
        this.hooks.end?.(car);
        return false;
      }
      car.s -= old.length;
      car.route.shift();
      car.tail.unshift(old);
      // Nobody changes lanes over a junction.
      if (car.from) car.from = undefined;
      this.#plan(car);
    }
    let since = car.s;
    let kept = 0;
    for (const track of car.tail) {
      if (since < car.back + 0.4) kept++;
      else this.#revoke(car, track);
      since += track.length;
    }
    car.tail.length = kept;
    return true;
  }

  /** Puts a car that is far from the player on its line. The two axles are on it, so it turns like a real one. */
  #glide(car: Car, dt: number): void {
    const base = car.size.wheelbase / 2;
    this.#ahead(car, base, place);
    this.#ahead(car, -base, ahead);
    const [dx, dy, dz] = [place.x - ahead.x, place.y - ahead.y, place.z - ahead.z];
    const size = Math.hypot(dx, dy, dz) || 1;
    ahead.x = (place.x + ahead.x) / 2;
    ahead.y = (place.y + ahead.y) / 2;
    ahead.z = (place.z + ahead.z) / 2;
    place.x = dx / size;
    place.y = dy / size;
    place.z = dz / size;
    // Points the way it slides. Without a jump at walking pace: it would keep that spin when it gets full physics.
    if (dt > 0) {
      const lean = clamp(car.sideSpeed / Math.max(car.v, 2.5), -0.5, 0.5);
      const [fx, fz] = [place.x, place.z];
      place.x = fx - fz * lean;
      place.z = fz + fx * lean;
      const flat = Math.hypot(place.x, place.y, place.z);
      place.x /= flat;
      place.y /= flat;
      place.z /= flat;
    }
    pedals.brake = car.accel < -0.6 || car.v < 0.2 ? 0.3 : 0;
    if (this.#warming) {
      car.vehicle.place(ahead, Math.atan2(place.x, -place.z));
      return;
    }
    car.vehicle.setControls(pedals);
    car.vehicle.follow(ahead, place);
  }

  /** A point of its line `distance` metres ahead of its middle, or behind it. */
  #ahead(car: Car, distance: number, out: Vec3): void {
    let s = car.s + distance;
    let track = car.track;
    if (s < 0) {
      const [last] = car.tail;
      if (last) {
        track = last;
        s += last.length;
      }
    } else {
      for (let i = 1; s > track.length && i < car.route.length; i++) {
        s -= track.length;
        track = car.route[i] ?? track;
      }
    }
    track.at(s, here);
    out.x = here.x - here.tz * car.side;
    out.y = here.y;
    out.z = here.z + here.tx * car.side;
  }

  #isTouched(car: Car): boolean {
    const { x, y, z } = car.vehicle.position;
    const turn = car.vehicle.rotation;
    const [fx, fz] = [-2 * (turn.x * turn.z + turn.w * turn.y), -(1 - 2 * (turn.x ** 2 + turn.y ** 2))];
    for (const other of this.cars) {
      const at = other.vehicle.position;
      const [dx, dz] = [at.x - x, at.z - z];
      if (other === car || Math.abs(at.y - y) > 2) continue;
      if (Math.abs(dx * fx + dz * fz) < car.half + other.half - 0.1 && Math.abs(dz * fx - dx * fz) < (car.size.width + other.size.width) / 2 - 0.05) return true;
    }
    return false;
  }

  /** Full physics near the player, and following a line elsewhere. */
  setReal(car: Car, real: boolean): void {
    const { vehicle } = car;
    if (real === !vehicle.kinematic || (real && car.freed > 0)) return;
    // Two that have slid into each other would be thrown apart.
    if (real && this.#isTouched(car)) return;
    if (!real && (car.lost > 0 || car.backing > 0 || Math.abs(car.offset - car.side) > 0.6 || car.mood === 'left' || car.mood === 'parked')) return;
    car.aim = car.v;
    car.last.known = false;
    vehicle.setKinematic(!real);
  }

  /** Puts a car that has been pushed off its lane on the nearest one that goes its way. */
  rejoin(car: Car, track: Track, s: number): void {
    this.#letGo(car);
    car.route.length = car.tail.length = 0;
    car.route.push(track);
    car.from = undefined;
    car.s = s;
    const { x, z } = car.vehicle.position;
    car.offset = car.side = track.aside(x, z, s, here);
    car.sideSpeed = car.wantedSide = 0;
    car.passing = false;
    car.lost = 0;
    this.#plan(car);
  }
}

/** For cars on a line, whose brake lights still have to work. */
const pedals = { throttle: 0, brake: 0, steer: 0, handbrake: false };

function drop(list: Car[], car: Car): void {
  const at = list.indexOf(car);
  if (at >= 0) list.splice(at, 1);
}
