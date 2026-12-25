/** What everyone on foot shares: the streets, the time, the vehicles, and who sits where. */
import { Vector3 } from 'three/webgpu';
import type { Vec3, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { crossings, redLeft, type SignalPhase, signals } from '../../engine/signals.ts';
import { perception } from '../perception/perception.ts';
import { Cars } from './cars.ts';
import type { Navigation } from './navigation.ts';
import { type Random, seeded } from './random.ts';
import { Router } from './router.ts';
import type { Point, SpotKind, StreetCrossing, Streets, StreetSpot } from './streets.ts';

/** How many people a place holds, where it is more than one. */
const ROOM: Readonly<Partial<Record<SpotKind, number>>> = { 'bus-stop': 4, door: 4 };
/** Metres that people walk to get somewhere, at most. */
const FAR = 230;
/** Metres between people who wait at a kerb. */
const ELBOWS = 0.8;
/** Metres from the middle of the crowd within which places are twice as popular. */
const CLOSE = 45;
const NEAR = 30;

/** Somewhere that someone is going, and their place there. */
export interface Goal {
  spot: StreetSpot;
  seat: number;
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** How much people want to be there, by the hour and the weather. */
function appeal({ kind, shop }: StreetSpot, hour: number, rain: boolean): number {
  const open = hour >= 8.5 && hour < 18;
  switch (kind) {
    case 'door': return shop ? (open ? 0.75 : 0.02) : 0.3;
    case 'window-shop': return open && !rain ? 0.9 : 0.1;
    case 'sit': return rain ? 0 : hour > 8 && hour < 21 ? 1.1 : 0.15;
    case 'shelter': return rain ? 6 : 0.1;
    case 'bus-stop': return hour > 5.5 ? (rain ? 3 : 1.6) : 0;
    default: return rain ? 0.15 : 1.4;
  }
}

/** Metres that the ground may be above or below where the navigation mesh has it. */
const KNEE = 0.35;
const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 } as const;
const high = { x: 0, y: 0, z: 0 };
const hit = new CastHit();

export class Town {
  readonly world: World;
  readonly navigation: Navigation;
  readonly router: Router;
  readonly cars = new Cars();
  readonly random: Random = seeded(1839);
  hour = 12;
  weather: Weather = 'brokenCloud';
  /** Where the player is, and how fast they go. */
  readonly player = new Vector3();
  readonly playerVelocity = new Vector3();
  /** Those who wait at a kerb, and some who no longer do. */
  readonly waiting = new Set<{ readonly mode: string; readonly done: boolean; readonly position: Readonly<Vec3> }>();
  /** Whether the player is on foot, and in people's way. */
  playerWalks = true;
  /** Where the crowd is thickest. */
  readonly middle = new Vector3();
  /** Places near the crowd's middle. */
  readonly #near: number[] = [];
  readonly #taken = new Map<StreetSpot, number>();
  /** Numbers of the nodes and shop doors near there. */
  readonly nodes: number[] = [];
  readonly doors: number[] = [];

  constructor(world: World, navigation: Navigation, streets: Streets) {
    this.world = world;
    this.navigation = navigation;
    this.router = new Router(streets);
  }

  get streets(): Streets {
    return this.router.streets;
  }

  get raining(): boolean {
    return this.weather === 'drizzle' || this.weather === 'heavyRain' || this.weather === 'storm';
  }

  /** Finds what is near again. Now and then. */
  look({ x, z }: Readonly<Vec3>): void {
    this.middle.set(x, 0, z);
    const { nodes, spots } = this.streets;
    const reach = FAR * FAR;
    this.#near.length = this.nodes.length = this.doors.length = 0;
    spots.forEach(({ at, shop }, i) => {
      if ((at[0] - x) ** 2 + (at[2] - z) ** 2 >= reach) return;
      this.#near.push(i);
      if (shop) this.doors.push(i);
    });
    nodes.forEach((at, i) => {
      if ((at[0] - x) ** 2 + (at[2] - z) ** 2 < reach) this.nodes.push(i);
    });
  }

  /** Somewhere for someone to go, with a place kept for them. `within` is the least and most distance. */
  choose(from: Readonly<Vec3>, random: Random, within: readonly [number, number] = [NEAR, FAR], doors = true): Goal | undefined {
    let best: StreetSpot | undefined;
    let most = 0;
    // A few guesses are enough, and leave the best places free now and then.
    for (let i = 0; i < 12; i++) {
      const spot = this.streets.spots[this.#near[Math.floor(random() * this.#near.length)] ?? -1];
      if (!spot || this.#full(spot) || (!doors && spot.kind === 'door')) continue;
      const far = Math.hypot(spot.at[0] - from.x, spot.at[2] - from.z);
      if (far < within[0] || far > within[1]) continue;
      // More where the player can see them.
      const close = Math.hypot(spot.at[0] - this.middle.x, spot.at[2] - this.middle.z) < CLOSE ? 2 : 1;
      const score = appeal(spot, this.hour, this.raining) * close * random();
      if (score > most) [best, most] = [spot, score];
    }
    return best && this.take(best);
  }

  #full(spot: StreetSpot): boolean {
    const room = ROOM[spot.kind] ?? 1;
    const taken = this.#taken.get(spot) ?? 0;
    return taken === (1 << room) - 1;
  }

  /** Metres from someone's feet up to the ground, or 0 if there is none close by. */
  ground({ x, y, z }: Readonly<Vec3>): number {
    high.x = x;
    high.y = y + KNEE;
    high.z = z;
    return castRay(this.world.physics, high, DOWN, KNEE * 2, GROUND, hit) ? KNEE - hit.distance : 0;
  }

  /** The place opposite one to chat at, for whoever they talk to. */
  opposite(spot: StreetSpot): StreetSpot | undefined {
    return this.streets.spots.find((each) => each !== spot && each.kind === 'chat' && Math.hypot(each.at[0] - spot.at[0], each.at[2] - spot.at[2]) < 2);
  }

  /** Whether nobody has a place, or is on the way there. */
  empty(spot: StreetSpot): boolean {
    return !this.#taken.get(spot);
  }

  take(spot: StreetSpot): Goal | undefined {
    if (this.#full(spot)) return undefined;
    const taken = this.#taken.get(spot) ?? 0;
    let seat = 0;
    while (taken & (1 << seat)) seat++;
    this.#taken.set(spot, taken | (1 << seat));
    const [x, y, z] = spot.at;
    const [ahead, left] = [{ x: -Math.sin(spot.heading), z: -Math.cos(spot.heading) }, { x: -Math.cos(spot.heading), z: Math.sin(spot.heading) }];
    const goal: Goal = { spot, seat, x, y, z, heading: spot.heading };
    if (spot.kind === 'bus-stop') {
      goal.x += left.x * seat * 0.8 + ahead.x * (seat % 2) * 0.35;
      goal.z += left.z * seat * 0.8 + ahead.z * (seat % 2) * 0.35;
      goal.heading += (seat - 1) * 0.3;
    }
    return goal;
  }

  leave({ spot, seat }: Goal): void {
    this.#taken.set(spot, (this.#taken.get(spot) ?? 0) & ~(1 << seat));
  }

  /** A node to walk to when there is nothing else to do. */
  anywhere(from: Readonly<Vec3>, random: Random): number | undefined {
    let found: number | undefined;
    for (let i = 0; i < 10; i++) {
      const node = this.nodes[Math.floor(random() * this.nodes.length)];
      const at: Point | undefined = this.streets.nodes[node ?? -1];
      if (node === undefined || !at) continue;
      found ??= node;
      if (Math.hypot(at[0] - from.x, at[2] - from.z) > 60) return node;
    }
    return found;
  }

  /** Where someone waits at a kerb right there, or who did so before `me`. */
  queues(at: Readonly<Vec3>, me?: object): Readonly<Vec3> | undefined {
    for (const each of this.waiting) {
      if (each === me) return undefined;
      if (each.mode !== 'wait' || each.done) this.waiting.delete(each);
      else if ((each.position.x - at.x) ** 2 + (each.position.z - at.z) ** 2 < ELBOWS * ELBOWS) return each.position;
    }
    return undefined;
  }

  /** Whether someone can start to cross now. `patience` falls from 1 to 0 while they wait. */
  canCross(number: number, from: Readonly<Vec3>, to: Readonly<Vec3>, pace: number, patience: number): boolean {
    const crossing = this.streets.crossings[number];
    if (!crossing) return true;
    const seconds = Math.hypot(to.x - from.x, to.z - from.z) / pace;
    if (isTimed(crossing)) return redLeft(crossing, signals.seconds) > seconds * 0.85 + 0.5;
    // Whoever is there already has stopped the traffic.
    if (crossing.kind === 'zebra' && crossings.busy(crossing.id)) return true;
    return this.#clear(from, to, crossing.kind === 'zebra', seconds * (0.55 + 0.45 * patience) + 0.6);
  }

  /** Whether no vehicle comes too close to a way over the road. Drivers stop at a zebra if they can. */
  #clear(from: Readonly<Vec3>, to: Readonly<Vec3>, yields: boolean, seconds: number): boolean {
    for (const car of this.cars.near) {
      if (Math.abs(car.y - from.y) > 4) continue;
      for (let t = 0.1; t < 1; t += 0.1) {
        const [dx, dz] = [from.x + (to.x - from.x) * t - car.x, from.z + (to.z - from.z) * t - car.z];
        // Room to walk past its bumper, and no more: it may have stopped for them.
        if (Math.abs(dx * car.ax + dz * car.az) < car.halfLength + 0.5 && Math.abs(dx * car.az - dz * car.ax) < car.halfWidth + 0.5) return false;
        if (car.speed < 0.7) continue;
        const ahead = (dx * car.vx + dz * car.vz) / car.speed;
        const beside = Math.abs(dx * car.vz - dz * car.vx) / car.speed;
        if (ahead < 0 || beside > car.halfWidth + 1.4) continue;
        const gap = ahead - car.halfLength;
        // Three metres a second in every second is a firm but ordinary stop.
        if (yields ? gap < (car.speed * car.speed) / 6 + car.speed * 0.6 : gap / car.speed < seconds) return false;
      }
    }
    return true;
  }

  enter(crossing: number): void {
    const id = this.streets.crossings[crossing]?.id;
    if (id !== undefined) crossings.enter(id);
  }

  exit(crossing: number): void {
    const id = this.streets.crossings[crossing]?.id;
    if (id !== undefined) crossings.leave(id);
  }

  readonly perception = perception;
}

function isTimed(crossing: StreetCrossing): crossing is StreetCrossing & SignalPhase {
  return crossing.phases !== undefined && crossing.node !== undefined;
}
