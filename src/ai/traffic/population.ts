/** Decides how many cars there are and where, and which of them have full physics. Nobody should see them come or go. */
import type { Car } from './car.ts';
import { type Demand, rush, type Start } from './demand.ts';
import { isLong, MAIN_ROAD, modelFor, parkedModel, SIZES } from './models.ts';
import type { Bay, Parking } from './parking.ts';
import type { Simulation } from './simulation.ts';

/** What the player can see. */
export interface View {
  /** Where the traffic has to be: the camera, on the ground plane. */
  readonly x: number;
  readonly z: number;
  /** Whose car can touch others: the player. */
  readonly playerX: number;
  readonly playerZ: number;
  /** m/s. */
  readonly speed: number;
  /** Whether a car there would be in the picture, if nothing stood in front of it. */
  frames(x: number, y: number, z: number): boolean;
  /** Whether something solid hides it. Costs a few rays. */
  hides(x: number, y: number, z: number): boolean;
}

/** Metres: cars appear out of the picture no closer than NEAR, and in it only beyond FAR, where they are a few pixels. */
const [NEAR, FAR, FARTHEST] = [75, 320, 400];
/** Out of the picture, no further than this. */
const UNSEEN = 250;
/** Out of the picture they go beyond this, and in it beyond the next. */
const [GONE, OUT_OF_SIGHT] = [300, 440];
/** The circle in which the traffic is counted, and how often, in steps. */
const [AROUND, COUNT_EVERY] = [280, 30];
/** Full physics around the player, further when they are fast, and how much further before it ends. */
const [REAL, REAL_PER_SPEED, STICKY] = [55, 1.1, 14];
const MOST_REAL = 24;
/** Parked cars, how far away they are put, and one bay in how many has one. */
const [PARKED, PARKED_NEAR, PARKED_FAR] = [22, 130, 190];
/** They get the places that are left when this many are kept for each car that may drive. */
const KEPT = 2;
/** Metres that the view may move in one step before it counts as a jump. */
const JUMP = 60;
/** Cars that wait for long, and not at a red light, before fewer new ones come, and how many come in any case. */
const [JAMMED, AT_LEAST] = [6, 10];
/** Seconds of traffic before the player sees it for the first time. */
const WARM = 22;
/** When there are more cars than the limit allows, the circle in which they drive shrinks, but not below this. */
const SMALLEST = 170;
const MOST_LATE = 2;

export class Population {
  /** How many vehicles drive about, at most. */
  limit = 30;
  hours = 12;
  /** How much of the usual traffic there is, from 0 to 1. */
  share = 1;
  /** How many cars there may be in all, with those in bays: the rest would not be drawn. */
  room = Infinity;
  /** How many the roads around the view should have. */
  target = 0;
  readonly #simulation: Simulation;
  readonly #demand: Demand;
  readonly #parking: Parking;
  models: readonly string[];
  readonly #random: () => number;
  /** Places that are close enough, as positions in `demand.starts`. */
  readonly #close: Int32Array;
  #closeCount = 0;
  #busiest = 1;
  #step = 0;
  #x = Infinity;
  #z = Infinity;
  #next = 0;
  #bay = 0;
  #driving = 0;
  #real = 0;
  /** Long vehicles that wait for a main road to start on. */
  readonly #late: string[] = [];
  /** Metres around the view in which cars drive. */
  #around = AROUND;
  /** Shrinks when too many cars are close. */
  #squeeze = 1;

  constructor(simulation: Simulation, demand: Demand, parking: Parking, models: readonly string[], random: () => number) {
    this.#simulation = simulation;
    this.#demand = demand;
    this.#parking = parking;
    this.models = models;
    this.#random = random;
    this.#close = new Int32Array(demand.starts.length);
  }

  /** How many vehicles drive about, without those in bays and wrecks. */
  get driving(): number {
    return this.#driving;
  }

  get real(): number {
    return this.#real;
  }

  step(view: View): void {
    const jumped = Math.hypot(view.x - this.#x, view.z - this.#z) > JUMP;
    this.#x = view.x;
    this.#z = view.z;
    if (jumped) {
      this.#restart(view);
      return;
    }
    if (this.#step++ % COUNT_EVERY === 0) this.#count(view);
    this.#look(view);
    if (this.#driving < this.target) for (let i = 0; i < 6 && !this.#tryStart(view, false); i++);
    this.#tryBay(view, false);
  }

  /** The player is somewhere else now, or the game has just begun: the streets are full at once. */
  #restart(view: View): void {
    const { cars } = this.#simulation;
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      if (car && this.#distance(car, view) > GONE) this.#simulation.remove(car);
    }
    this.#count(view);
    for (let i = 0; i < 6000 && this.#driving < this.target; i++) this.#tryStart(view, true);
    for (let i = 0; i < this.#parking.bays.length; i++) this.#tryBay(view, true);
    this.#simulation.warm(WARM);
    for (const car of cars) this.#simulation.setReal(car, this.#isNear(car, view, 0));
  }

  #distance({ vehicle: { position } }: Car, view: View): number {
    return Math.hypot(position.x - view.x, position.z - view.z);
  }

  #count(view: View): void {
    const { starts } = this.#demand;
    const { hours } = this;
    const [through, streets] = [rush('trunk', hours), rush('residential', hours)];
    let wanted = 0;
    this.#closeCount = 0;
    this.#busiest = 0;
    for (let i = 0; i < starts.length; i++) {
      const start = starts[i];
      if (!start) continue;
      const away = (start.x - view.x) ** 2 + (start.z - view.z) ** 2;
      if (away > FARTHEST * FARTHEST) continue;
      this.#close[this.#closeCount++] = i;
      const busy = start.busy * (start.through ? through : streets);
      this.#busiest = Math.max(this.#busiest, busy);
      if (away < AROUND * AROUND) wanted += busy;
    }
    this.#around = Math.min(AROUND, Math.max(SMALLEST, AROUND * Math.sqrt(this.limit / Math.max(1, wanted))));
    this.target = Math.min(this.limit, this.room, Math.round(wanted * this.share));
    this.#driving = this.#real = 0;
    let waiting = 0;
    for (const car of this.#simulation.cars) {
      if (car.mood === 'drives' || car.mood === 'stopped') this.#driving++;
      if (!car.vehicle.kinematic && car.mood !== 'parked') this.#real++;
      if (car.stuck > 15) waiting++;
    }
    // Nobody drives into a part of town where nothing moves.
    if (waiting > JAMMED) this.target = Math.min(this.target, Math.max(AT_LEAST, this.target - (waiting - JAMMED) * 3));
    this.#squeeze = Math.min(1, Math.max(0.4, this.#squeeze * (this.#real > MOST_REAL ? 0.93 : 1.03)));
  }

  // --- Going -------------------------------------------------------------------------------------

  /** One car in each step. */
  #look(view: View): void {
    const { cars } = this.#simulation;
    for (let i = 0; i < 2 && cars.length > 0; i++) {
      this.#next = (this.#next + 1) % cars.length;
      const car = cars[this.#next];
      if (!car) return;
      if (this.#mayGo(car, view)) {
        this.#simulation.remove(car);
        return;
      }
      this.#simulation.setReal(car, this.#isNear(car, view, car.vehicle.kinematic ? 0 : STICKY));
    }
  }

  #isNear(car: Car, view: View, more: number): boolean {
    const { x, z } = car.vehicle.position;
    return Math.hypot(x - view.playerX, z - view.playerZ) < (REAL + view.speed * REAL_PER_SPEED) * this.#squeeze + more;
  }

  #mayGo(car: Car, view: View): boolean {
    const { x, y, z } = car.vehicle.position;
    const away = this.#distance(car, view);
    if (away > OUT_OF_SIGHT) return true;
    const spare = car.mood === 'left' || car.lost > 8 || car.stuck > 75;
    const crowded = car.scenery || car.mood === 'parked' ? this.#simulation.cars.length > this.room : this.#driving > this.target + 3;
    const far = car.scenery ? PARKED_FAR : Math.min(GONE, this.#around + 60);
    if (away < far && !((spare || crowded) && away > 45)) return false;
    if (view.frames(x, y + 0.7, z) && !view.hides(x, y, z)) return false;
    if (crowded && car.mood !== 'parked') this.#driving--;
    return true;
  }

  // --- Coming ------------------------------------------------------------------------------------

  #tryStart(view: View, filling: boolean): boolean {
    if (this.#closeCount === 0 || this.#simulation.cars.length >= this.room) return false;
    const start = this.#demand.starts[this.#close[Math.floor(this.#random() * this.#closeCount)] ?? 0];
    if (!start) return false;
    // Not right in front of a junction, where others have already decided to go.
    if (start.track.length - start.s < 14 && start.track.next.length > 0) return false;
    const away = Math.hypot(start.x - view.x, start.z - view.z);
    if (away < (filling ? 14 : NEAR) || (filling && away > this.#around)) return false;
    const busy = start.busy * rush(start.through ? 'trunk' : 'residential', this.hours);
    // More of them close by, where the player looks first.
    if (filling && this.#random() < (away / this.#around) * 0.75) return false;
    if (this.#random() * this.#busiest > busy) return false;
    const speed = this.#speedAt(start);
    if (!this.#hasRoom(start, speed)) return false;
    if (!filling) {
      const framed = view.frames(start.x, start.y + 0.7, start.z);
      if (framed ? away < FAR && !view.hides(start.x, start.y, start.z) : away > Math.min(UNSEEN, this.#around)) return false;
    }
    const { track, s, district } = start;
    const model = this.#pick(district, track.limit >= MAIN_ROAD);
    // A trailer needs room behind its lorry too, on the same straight piece of road.
    const { back, length } = SIZES.get(model) ?? { back: 0, length: 0 };
    if (back > length && (s < back + 2 || !this.#hasRoom(start, speed + back))) {
      if (this.#late.length < MOST_LATE) this.#late.push(model);
      return false;
    }
    this.#simulation.add(model, track, s, speed);
    this.#driving++;
    this.#maybePark(track, s, away);
    return true;
  }

  /** A model that the district has. Buses and lorries that come up for a side street wait for the next main road. */
  #pick(district: string, main: boolean): string {
    if (main) {
      const late = this.#late.pop();
      if (late !== undefined) return late;
    }
    for (let i = 0; i < 6; i++) {
      const model = modelFor(this.#demand.kindAt(district, this.#random()), this.models, this.#random());
      if (main || !isLong(SIZES.get(model))) return model;
      if (this.#late.length < MOST_LATE) this.#late.push(model);
    }
    return 'hatchback';
  }

  /** Slow enough for the end of the lane, where it may have to stop. */
  #speedAt({ track, s }: Start): number {
    return Math.min(track.speedAt(s) * 0.85, Math.sqrt(3.2 * Math.max(0.2, track.length - s - 6)));
  }

  #hasRoom({ track, x, y, z }: Start, speed: number): boolean {
    const { cars, things } = this.#simulation;
    for (const { vehicle: { position }, v, mood, half, back } of cars) {
      const room = mood === 'parked' ? 0 : Math.abs(position.y - y) > 4 ? 0 : 11 + back - half + speed * 1.3 + v * 0.6;
      if ((position.x - x) ** 2 + (position.z - z) ** 2 < room * room) return false;
    }
    for (let i = 0; i < things.count; i++) {
      const thing = things.list[i];
      if (thing && Math.abs(thing.y - y) < 4 && (thing.x - x) ** 2 + (thing.z - z) ** 2 < (thing.kind === 'person' ? 5 : 9 + speed) ** 2) return false;
    }
    return track.holders.length === 0;
  }

  // --- Bays --------------------------------------------------------------------------------------

  /** Some drivers look for a bay on the road that they are on. */
  #maybePark(track: Bay['track'], s: number, away: number): void {
    const car = this.#simulation.cars.at(-1);
    if (!car || isLong(car.size) || away > 330 || this.#random() > 0.25) return;
    for (const lane of car.route) {
      const bay = this.#parking.find(lane, lane === track ? s + 45 : 14);
      if (!bay) continue;
      car.bay = bay;
      bay.car = car;
      return;
    }
  }

  #tryBay(view: View, filling: boolean): void {
    const { bays } = this.#parking;
    this.#bay = (this.#bay + 1) % Math.max(1, bays.length);
    const bay = bays[this.#bay];
    if (!bay || bay.car || bay.taken) return;
    const away = Math.hypot(bay.x - view.x, bay.z - view.z);
    if (away > PARKED_NEAR + 20 || (!filling && away < 45)) return;
    // The same bays every day, so that a row does not change behind the player's back.
    const n = Math.imul(this.#bay + 1, 0x9e3779b1) >>> 0;
    if (n % 100 >= 38 || this.#countParked() >= Math.min(PARKED, this.room - Math.min(this.limit * KEPT, this.room))) return;
    // Someone is about to drive over it into the next one.
    if (bay.ahead.some(({ car }) => car !== undefined && car.mood !== 'parked')) return;
    if (!filling && view.frames(bay.x, bay.y + 0.7, bay.z) && !view.hides(bay.x, bay.y, bay.z)) return;
    const { things } = this.#simulation;
    for (let i = 0; i < things.count; i++) {
      const thing = things.list[i];
      if (thing && (thing.x - bay.x) ** 2 + (thing.z - bay.z) ** 2 < 25) return;
    }
    const car = this.#simulation.park(parkedModel(this.models, ((n >>> 8) % 997) / 997), bay, n % 3 === 0 ? 20 + this.#random() * 200 : Infinity);
    car.vehicle.locked = n % 5 < 2;
  }

  #countParked(): number {
    let count = 0;
    for (const { mood } of this.#simulation.cars) if (mood === 'parked') count++;
    return count;
  }
}
