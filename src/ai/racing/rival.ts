/** Someone who races the player: the way they drive their car along the line. */
import type { Vec3, World } from '../../engine/contracts.ts';
import { LINE_STRIDE, type Racer, type RacerPlan } from '../../engine/racing.ts';
import { vehicles } from '../../engine/vehicles.ts';
import type { Around } from '../police/pilot.ts';
import { Motorist } from './motorist.ts';

/** Metres a second on a straight, and to the side in a bend, for someone with a skill of 1. */
const [TOP, NERVE, BRAKING] = [42, 6, 4.5];
/** Metres a second at which one that has left the road comes back to it. */
const BACK = 8;
/** Metres from the player within which a rival is a real car, and beyond which it only follows the line. */
const [REAL, SIMPLE] = [85, 110];
/** Metres that another car must be away before one that only followed the line becomes real. */
const ROOM = 5.5;
/** Seconds off the line, or how often it may back out, before it is put back where nobody sees it. */
const [ASTRAY, TRIES] = [2.5, 3];
/** Metres to the player from which that is allowed, and seconds after which it happens anyway. */
const [UNSEEN, ANYWAY] = [38, 9];
/** How much harder those try who are behind, and how much less those ahead, and over how many metres. */
const [EAGER, EASY, SPREAD] = [1.14, 0.76, 140];
/** Metres a second, every second, of one that only follows the line. */
const PULL = 4;

export class Rival extends Motorist implements Racer {
  /** It has been waiting for the start until now. */
  going = false;
  #metres: number;
  readonly #skill: number;
  /** Of one that only follows the line. */
  #speed = 0;
  #astray = 0;
  readonly #road = { x: 0, y: 0, z: 0 };
  readonly #way = { x: 0, y: 0, z: -1 };

  constructor(world: World, line: readonly Readonly<Vec3>[], { model, start, aside, skill }: RacerPlan, number: number) {
    const [road, way] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }];
    along(line, start, line.length, road, way);
    super(world, vehicles.spawn(model, { x: road.x - way.z * aside, y: road.y, z: road.z + way.x * aside }, Math.atan2(way.x, -way.z)), number);
    this.vehicle.lights.head = true;
    this.#skill = skill;
    this.#metres = start;
    const { route } = this.pilot;
    for (const point of line) route.add(point.x, point.y, point.z);
    route.pace(TOP * skill, NERVE * skill * skill, BRAKING);
    route.at = Math.round(start / LINE_STRIDE);
  }

  get metres(): number {
    return this.#metres;
  }

  protected drive(dt: number, around: Around, lead: number, away: number): void {
    if (!this.going) {
      this.pilot.stop();
      return;
    }
    const behind = lead - this.#metres;
    const effort = behind > 0 ? 1 + (EAGER - 1) * Math.min(1, behind / SPREAD) : 1 + (1 - EASY) * Math.max(-1, behind / SPREAD);
    if (this.vehicle.kinematic) this.#glide(dt, around, away, effort);
    else this.#race(dt, around, away, effort);
  }

  #race(dt: number, around: Around, away: number, effort: number): void {
    const { vehicle, pilot } = this;
    pilot.follow(dt, around, TOP * this.#skill * effort);
    this.comeBack(dt, around, BACK);
    this.#metres = Math.max(this.#metres, pilot.route.at * LINE_STRIDE);
    this.#astray = pilot.lost || pilot.tries > TRIES || pilot.stuck > 0.5 ? this.#astray + dt : Math.max(0, this.#astray - dt * 0.5);
    if ((this.#astray > ASTRAY && away > UNSEEN) || this.#astray > ANYWAY) {
      this.#speed = 6;
      vehicle.setKinematic(true);
      pilot.tries = 0;
      return;
    }
    if (away < SIMPLE) return;
    this.#speed = Math.max(0, vehicle.speed);
    vehicle.setKinematic(true);
  }

  /** Along the line, without wheels that have to grip. */
  #glide(dt: number, around: Around, away: number, effort: number): void {
    const { vehicle, pilot: { route } } = this;
    const at = Math.min(route.count - 1, Math.round(this.#metres / LINE_STRIDE));
    // A real car is slower than its driver wants to be.
    const wanted = Math.min((route.speeds[at] ?? 0) * 0.92, TOP * 0.85 * this.#skill) * effort;
    this.#speed = Math.max(0, Math.min(wanted, this.#speed + PULL * dt));
    this.#metres = Math.min((route.count - 1) * LINE_STRIDE, this.#metres + this.#speed * dt);
    route.at = Math.floor(this.#metres / LINE_STRIDE);
    along(route.points, this.#metres, route.count, this.#road, this.#way);
    vehicle.follow(this.#road, this.#way);
    this.#astray = Math.max(0, this.#astray - dt * 4);
    if (away > REAL || this.#astray > 0) return;
    for (const { entity, x, y, z } of around.cars) if (entity !== vehicle.entity && Math.hypot(x - this.#road.x, z - this.#road.z) < ROOM && Math.abs(y - this.#road.y) < 3) return;
    vehicle.setKinematic(false);
  }
}

/** Writes the place this many metres along the line, and which way it goes there. */
function along(line: readonly Readonly<Vec3>[], metres: number, count: number, road: Vec3, way: Vec3): void {
  const i = Math.max(0, Math.min(count - 2, Math.floor(metres / LINE_STRIDE)));
  const [a, b] = [line[i], line[i + 1]];
  if (!a || !b) return;
  const part = Math.min(1, metres / LINE_STRIDE - i);
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  [road.x, road.y, road.z] = [a.x + dx * part, a.y + dy * part, a.z + dz * part];
  // Round a corner it turns by and by.
  const next = line[Math.min(count - 1, i + 2)] ?? b;
  const [ex, ey, ez] = [next.x - b.x || dx, next.y - b.y, next.z - b.z || dz];
  const [x, y, z] = [dx + (ex - dx) * part, dy + (ey - dy) * part, dz + (ez - dz) * part];
  const long = Math.hypot(x, y, z) || 1;
  [way.x, way.y, way.z] = [x / long, y / long, z / long];
}
