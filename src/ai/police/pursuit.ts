/** Where a patrol car wants to be: behind the player, beside them, in front of them, or wherever they may be hiding. */
import type { Vec3 } from '../../engine/contracts.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { Random } from '../crowd/random.ts';
import type { Intel } from './intel.ts';
import { type Around, Pilot } from './pilot.ts';
import type { Place, Roads } from './roads.ts';
import { FOOT, type Response } from './rules.ts';

/** Its place among those who chase. */
export type Role = 'tail' | 'left' | 'right' | 'front' | 'spare';
export const ROLES: readonly Role[] = ['tail', 'left', 'right', 'front', 'spare', 'spare', 'spare', 'spare'];

/** Metres within which a car leaves the road network and goes for the player: after another car, and after someone on foot. */
const DIRECT = { car: 55, foot: 32 } as const;
/** Metres beyond which it does not follow the player but goes where they are going. */
const CUT_OFF = 85;
/** Seconds between two routes, and metres that the goal has to move for a new one. */
const [REPLAN, MOVED] = [1.4, 9];
/** Seconds that a car looks for the player in one place before it tries another. */
const LOOKS = 16;
/** Seconds for which it follows the trail before it searches. */
const TRAIL = 14;
/** Braking that routes are planned with, in m/s². */
const BRAKING = 5.5;

/** What came of the last step. `there` is as close as a car should get. */
export type Progress = 'drives' | 'there';

const target = { x: 0, y: 0, z: 0 };
const eye = { x: 0, y: 0, z: 0 };

export class Pursuit {
  readonly pilot: Pilot;
  role: Role = 'tail';
  /** Metres to where the player is thought to be. */
  away = Infinity;
  readonly #roads: Roads;
  readonly #random: Random;
  readonly #goal = { x: Infinity, y: 0, z: 0 };
  #plan = 0;
  #clear = false;
  #sight = 0;
  /** Seconds left at the present place of the search. */
  #searching = 0;
  /** Has looked on foot where the player was last. */
  #walked = false;
  /** Where it cuts them off, and seconds until it thinks about that again. */
  readonly #ahead = { x: 0, y: 0, z: 0 };
  #lead = 0;
  readonly #spot = { x: 0, y: 0, z: 0 };

  constructor(vehicle: Vehicle, number: number, roads: Roads, random: Random) {
    this.pilot = new Pilot(vehicle, number);
    this.#roads = roads;
    this.#random = random;
    // So that they do not all think in the same step.
    this.#plan = (number % 7) * 0.05;
  }

  get #position(): Readonly<Vec3> {
    return this.pilot.vehicle.position;
  }

  /** After the player. */
  chase(dt: number, intel: Intel, around: Around, response: Response): Progress {
    const { pilot } = this;
    pilot.feel();
    pilot.power = response.power;
    const { x, y, z } = this.#position;
    const { here } = intel;
    this.away = Math.hypot(here.x - x, here.z - z);
    if (intel.unseen > 4.5) {
      pilot.prey = undefined;
      return this.#search(dt, intel, around, response);
    }
    this.#searching = 0;
    this.#walked = false;
    const { vehicle } = intel;
    const stands = !vehicle || intel.speed < 1.5;
    if (stands && this.away < FOOT.leaveCar && Math.abs(here.y - y) < 3) {
      pilot.stop();
      return 'there';
    }
    if ((this.#sight -= dt) <= 0) {
      this.#sight = 0.25;
      eye.x = x;
      eye.y = y + 0.9;
      eye.z = z;
      target.x = here.x;
      target.y = here.y + 0.9;
      target.z = here.z;
      this.#clear = this.away < (vehicle ? DIRECT.car : DIRECT.foot) && Math.abs(here.y - y) < 4 && !around.blocked(eye, target);
    }
    if (vehicle && intel.seen && this.#meets(intel)) {
      // Turns round before they are past, and stands across the road while it does.
      pilot.prey = undefined;
      pilot.aim(dt, around, x + intel.fx * 60, z + intel.fz * 60, Math.max(7, intel.speed * 0.7));
      return 'drives';
    }
    if (this.#clear) {
      if (vehicle) this.#close(dt, intel, around, response);
      else {
        // Never into someone on foot.
        pilot.prey = undefined;
        pilot.aim(dt, around, here.x, here.z, Math.sqrt(2 * 5 * Math.max(0, this.away - FOOT.leaveCar + 3)));
      }
      return 'drives';
    }
    pilot.prey = undefined;
    // A little faster while nobody is near, so that a chase does not begin with a long wait.
    this.#drive(dt, vehicle && this.away > CUT_OFF && intel.speed > 8 ? this.#cutOff(dt, intel) : here, around, response.top * (this.away > 170 ? 1.15 : 1), response.nerve);
    if (stands && pilot.left < 6 && this.away < FOOT.giveUp) {
      pilot.stop();
      return 'there';
    }
    return 'drives';
  }

  /** Where the player will be by the time it gets there, if they stay on their road. */
  #cutOff(dt: number, { here, fx, fz, speed }: Intel): Readonly<Vec3> {
    const ahead = this.#ahead;
    if ((this.#lead -= dt) > 0) return ahead;
    this.#lead = 0.8;
    Object.assign(ahead, { x: here.x, y: here.y, z: here.z });
    const from = this.#roads.nearest(here, fx, fz, 20);
    const place = from && this.#roads.ahead(from, speed * Math.min(8, this.away / 32));
    if (!place) return ahead;
    place.track.at(Math.min(place.s, place.track.length), spot);
    Object.assign(ahead, { x: spot.x, y: spot.y, z: spot.z });
    return ahead;
  }

  /** Whether the player comes towards it. */
  #meets({ here, fx, fz, speed }: Intel): boolean {
    const { x, y, z } = this.#position;
    const [dx, dz] = [x - here.x, z - here.z];
    const along = dx * fx + dz * fz;
    if (speed < 8 || along < 12 || along > speed * 4.5 || Math.abs(dx * -fz + dz * fx) > 7 + along * 0.15 || Math.abs(here.y - y) > 6) return false;
    return this.pilot.fx * fx + this.pilot.fz * fz < 0.75;
  }

  /** Close enough to see the driver: takes its place round their car. */
  #close(dt: number, intel: Intel, around: Around, { top, rams, closing }: Response): void {
    const { pilot, role } = this;
    const { here, fx, fz, speed } = intel;
    const { x, z } = this.#position;
    const long = (intel.vehicle ? 4.6 : 1) / 2 + pilot.size.length / 2;
    let [along, aside] = [0, 0];
    switch (role) {
      case 'tail': along = rams ? -(long - 0.6) : -(long + 2.2 + speed * 0.28); break;
      case 'left': [along, aside] = [0.9, -2.35]; break;
      case 'right': [along, aside] = [0.9, 2.35]; break;
      case 'front': along = long + 3 + speed * 0.12; break;
      case 'spare': along = -(long + 11 + speed * 0.4); break;
    }
    const [dx, dz] = [x - here.x, z - here.z];
    const mine = dx * fx + dz * fz;
    const beside = dx * -fz + dz * fx;
    // Whoever is still behind goes past on the open side first, and does not cut in before it is ahead.
    if (role === 'front' && mine < long + 1) aside = beside < 0 ? -2.9 : 2.9;
    if ((role === 'left' || role === 'right') && Math.abs(beside) < 1.6 && mine < -long) aside *= 1.25;
    pilot.prey = rams || role !== 'spare' ? intel.vehicle?.entity : undefined;
    const gap = along - mine;
    // Behind and level, they match its speed. The one in front goes slower and slower, to stop it.
    const pace = role === 'front' && gap < 1 && Math.abs(beside) < 1.8 ? speed * 0.72 - 0.8 : speed + Math.min(gap * 0.75, closing);
    // The aim is a little ahead of the place, or the car would circle round it.
    const lead = 3.5 + speed * 0.42;
    const ahead = Math.max(along, mine) + lead;
    pilot.aim(dt, around, here.x + fx * ahead - fz * aside, here.z + fz * ahead + fx * aside, Math.min(top * 1.05, Math.max(0, pace)));
  }

  /** Goes where the player must be by now if they stayed on their road, and then looks here and there in the circle. */
  #search(dt: number, intel: Intel, around: Around, response: Response): Progress {
    const { x, z } = this.#position;
    // Someone on foot cannot be far, and rarely where a car can go. So the crew gets out there, once.
    if (!intel.vehicle && !this.#walked) {
      this.#drive(dt, intel.at, around, response.top, response.nerve);
      if (pilotEnds(this.pilot)) {
        this.#walked = true;
        this.pilot.stop();
        return 'there';
      }
      return 'drives';
    }
    const fresh = intel.unseen < TRAIL;
    this.#searching -= dt;
    if (this.#searching <= 0 || Math.hypot(this.#spot.x - x, this.#spot.z - z) < 12) {
      this.#searching = fresh ? 2 : LOOKS + this.#random() * 8;
      const place = fresh ? this.#trail(intel) : this.#somewhere(intel);
      if (place) place.track.at(Math.min(place.s, place.track.length), spot);
      Object.assign(this.#spot, place ? { x: spot.x, y: spot.y, z: spot.z } : intel.centre);
    }
    this.#drive(dt, this.#spot, around, response.top * (fresh ? 0.95 : 0.6), response.nerve * (fresh ? 1 : 0.8));
    return 'drives';
  }

  #trail({ at, fx, fz, speed, unseen, vehicle }: Intel): Place | undefined {
    const place = this.#roads.nearest(at, fx, fz);
    if (!place || !vehicle) return place;
    return this.#roads.ahead(place, Math.min(speed, 24) * unseen) ?? place;
  }

  #somewhere({ centre, radius }: Intel): Place | undefined {
    const angle = this.#random() * Math.PI * 2;
    const far = Math.sqrt(this.#random()) * radius * 0.8;
    return this.#roads.nearest({ x: centre.x + Math.cos(angle) * far, y: centre.y, z: centre.z + Math.sin(angle) * far }, 0, 0, 120);
  }

  /** To a place, by road. */
  drive(dt: number, to: Readonly<Vec3>, around: Around, top: number, nerve: number): void {
    this.pilot.feel();
    this.pilot.prey = undefined;
    this.#drive(dt, to, around, top, nerve);
  }

  #drive(dt: number, to: Readonly<Vec3>, around: Around, top: number, nerve: number): void {
    const { pilot } = this;
    this.#plan -= dt;
    const moved = Math.hypot(to.x - this.#goal.x, to.z - this.#goal.z) > MOVED;
    if (this.#plan <= 0 && this.#roads.free && (moved || pilot.lost || pilot.route.count === 0)) {
      this.#plan = REPLAN;
      Object.assign(this.#goal, { x: to.x, y: to.y, z: to.z });
      this.#roads.plan(this.#position, pilot.fx, pilot.fz, to, pilot.route);
      pilot.route.pace(top, nerve, BRAKING);
    }
    const first = pilot.route.points[0];
    if (pilot.lost && pilot.route.count > 1 && first) {
      // Off the road. Straight back to it, until it is near enough to be followed.
      const { x, z } = this.#position;
      if (Math.hypot(first.x - x, first.z - z) > 9) {
        pilot.aim(dt, around, first.x, first.z, 9);
        return;
      }
    }
    if (pilot.left < 2 && !pilot.lost) pilot.stop();
    else pilot.follow(dt, around, top);
  }
}

/** At the end of its route, or as far as the others who stand there let it. */
const pilotEnds = ({ route, lost, left, tries }: Pilot): boolean => !lost && route.count > 1 && (left < 6 || (left < 40 && tries >= 2));
const spot = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 };
