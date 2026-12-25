/** Which way to drive from one place on the map to another, over the same lanes as the traffic, but without its manners. */
import type { Vec3 } from '../../engine/contracts.ts';
import { createSpot, type Network, type Track } from '../traffic/network.ts';

/** Metres between two points of a route. */
export const STRIDE = 2.5;
/** Metres that it takes to change into the lane beside. */
const SLANT = 14;
/** What a change of lanes and a turn in the road are worth, in metres of detour. */
const [CHANGE, TURN_ROUND] = [6, 55];
/** Metres to look around a place for a road. */
const REACH = 60;

/** Where a route goes, as points on the road. */
export class Route {
  readonly points: Vec3[] = [];
  /** How fast each point can be passed, for the bends that follow, before anything else is considered. */
  readonly speeds: number[] = [];
  count = 0;
  /** The last place passed. */
  at = 0;

  clear(): void {
    this.count = this.at = 0;
  }

  add(x: number, y: number, z: number): void {
    const last = this.points[this.count - 1];
    if (this.count > 0 && last && Math.hypot(last.x - x, last.z - z) < 0.6) return;
    let point = this.points[this.count];
    if (!point) {
      point = { x, y, z };
      this.points.push(point);
      this.speeds.push(0);
    }
    point.x = x;
    point.y = y;
    point.z = z;
    this.count++;
  }

  /** Metres left from the last place passed. */
  get left(): number {
    return Math.max(0, this.count - 1 - this.at) * STRIDE;
  }

  /** Works out the speeds, for a driver who goes no faster than `top` and takes bends with `nerve` m/s² to the side. */
  pace(top: number, nerve: number, braking: number): void {
    const { points, speeds, count } = this;
    for (let i = 0; i < count; i++) {
      const [a, b, c] = [points[Math.max(0, i - 3)], points[i], points[Math.min(count - 1, i + 3)]];
      let speed = top;
      if (a && b && c) {
        const [ux, uz, vx, vz] = [b.x - a.x, b.z - a.z, c.x - b.x, c.z - b.z];
        const bend = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
        const span = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2;
        if (bend > 0.03) speed = Math.min(top, Math.max(4.5, Math.sqrt((nerve * Math.max(span, 1)) / bend)));
      }
      speeds[i] = speed;
    }
    for (let i = count - 2; i >= 0; i--) speeds[i] = Math.min(speeds[i] ?? top, Math.sqrt((speeds[i + 1] ?? top) ** 2 + 2 * braking * STRIDE));
  }
}

interface Visit {
  readonly track: Track;
  /** Metres along the track where it is joined, and the least cost of getting there. */
  s: number;
  cost: number;
  /** Cost with the distance that is left as the crow flies. */
  guess: number;
  from: Visit | undefined;
  /** Where the track before was left. */
  leftAt: number;
  state: 'new' | 'open' | 'closed';
  round: number;
}

export interface Place {
  track: Track;
  s: number;
}

const spot = createSpot();

export class Roads {
  readonly network: Network;
  readonly #visits = new Map<Track, Visit>();
  readonly #open: Visit[] = [];
  readonly #goals = new Map<Track, number>();
  #round = 0;
  /** Whether nobody has asked for a route in this step yet. Each takes up to a few milliseconds, so there is one at most. */
  free = true;

  constructor(network: Network) {
    this.network = network;
    for (const track of network.tracks) this.#visits.set(track, { track, s: 0, cost: 0, guess: 0, from: undefined, leftAt: 0, state: 'new', round: 0 });
  }

  /** The lane at a place, preferring one that goes this way. */
  nearest({ x, y, z }: Readonly<Vec3>, fx = 0, fz = 0, reach = REACH): Place | undefined {
    let best: Track | undefined;
    let least = Infinity;
    let at = 0;
    for (const track of this.network.tracks) {
      if (track.bus || x < track.minX - reach || x > track.maxX + reach || z < track.minZ - reach || z > track.maxZ + reach) continue;
      const s = track.nearest(x, z, track.length / 2, track.length);
      track.at(s, spot);
      const away = Math.hypot(spot.x - x, spot.z - z);
      if (away > reach) continue;
      // The road on the bridge above is not the one below. Against the traffic is worse than a lane further.
      const cost = away + Math.abs(spot.y - y) * 3 + (spot.tx * fx + spot.tz * fz < -0.2 ? 7 : 0);
      if (cost < least) [best, least, at] = [track, cost, s];
    }
    return best && { track: best, s: at };
  }

  /** Writes the way from one place, facing (fx, fz), to another. Returns false if there is none. */
  plan(from: Readonly<Vec3>, fx: number, fz: number, to: Readonly<Vec3>, out: Route): boolean {
    out.clear();
    this.free = false;
    const [start, goal] = [this.nearest(from, fx, fz), this.nearest(to)];
    if (!start || !goal) return false;
    this.#goals.clear();
    this.#aim(goal.track, to);
    for (const other of [goal.track.left, goal.track.right, goal.track.opposite]) if (other) this.#aim(other, to);
    const end = this.#search(start, to);
    if (!end) return false;
    this.#write(end, this.#goals.get(end.track) ?? 0, out);
    return out.count > 1;
  }

  #aim(track: Track, { x, z }: Readonly<Vec3>): void {
    this.#goals.set(track, track.nearest(x, z, track.length / 2, track.length));
  }

  #search(start: Place, to: Readonly<Vec3>): Visit | undefined {
    this.#round++;
    this.#open.length = 0;
    this.#reach(start.track, start.s, 0, undefined, 0, to);
    for (let turns = 0; turns < 2500; turns++) {
      const visit = this.#take();
      if (!visit) return undefined;
      visit.state = 'closed';
      const { track, s, cost } = visit;
      const goal = this.#goals.get(track);
      if (goal !== undefined && goal >= s - 6) return visit;
      const rest = track.length - s;
      for (const next of track.next) if (!next.bus) this.#reach(next, 0, cost + rest, visit, track.length, to);
      if (track.isJunction) continue;
      for (const beside of [track.left, track.right]) {
        if (beside && !beside.bus && rest > SLANT + 4) this.#reach(beside, Math.min(beside.length, s + SLANT), cost + SLANT + CHANGE, visit, s, to);
      }
      const { opposite } = track;
      if (opposite) this.#reach(opposite, Math.max(0, opposite.length - s), cost + TURN_ROUND, visit, s, to);
    }
    return undefined;
  }

  #reach(track: Track, s: number, cost: number, from: Visit | undefined, leftAt: number, to: Readonly<Vec3>): void {
    const visit = this.#visits.get(track);
    if (!visit) return;
    if (visit.round === this.#round && (visit.state === 'closed' || visit.cost <= cost)) return;
    const known = visit.round === this.#round && visit.state === 'open';
    track.at(s, spot);
    visit.round = this.#round;
    visit.state = 'open';
    visit.s = s;
    visit.cost = cost;
    visit.guess = cost + Math.hypot(spot.x - to.x, spot.z - to.z);
    visit.from = from;
    visit.leftAt = leftAt;
    if (!known) this.#open.push(visit);
  }

  #take(): Visit | undefined {
    let best = -1;
    for (let i = 0; i < this.#open.length; i++) if (best < 0 || (this.#open[i]?.guess ?? Infinity) < (this.#open[best]?.guess ?? Infinity)) best = i;
    const visit = this.#open[best];
    const last = this.#open.pop();
    if (last && last !== visit) this.#open[best] = last;
    return visit;
  }

  #write(end: Visit, goal: number, out: Route): void {
    const chain: Visit[] = [];
    for (let visit: Visit | undefined = end; visit; visit = visit.from) chain.push(visit);
    chain.reverse();
    chain.forEach((visit, i) => {
      const next = chain[i + 1];
      const until = next ? next.leftAt : Math.max(goal, visit.s);
      for (let s = visit.s; s < until; s += STRIDE) {
        visit.track.at(s, spot);
        out.add(spot.x, spot.y, spot.z);
      }
      if (next) return;
      visit.track.at(until, spot);
      out.add(spot.x, spot.y, spot.z);
    });
  }

  /**
   * Where a car on this lane will be after so many metres if it keeps to the main road. Undefined where the road ends.
   */
  ahead(place: Readonly<Place>, metres: number): Place | undefined {
    let { track } = place;
    let s = place.s + metres;
    for (let i = 0; i < 40 && s > track.length; i++) {
      s -= track.length;
      const next = straightest(track);
      if (!next) return undefined;
      track = next;
    }
    return { track, s };
  }
}

const [end, begin] = [createSpot(), createSpot()];
/** The next lane, with the least turn. */
export function straightest(track: Track): Track | undefined {
  let best: Track | undefined;
  let most = -Infinity;
  track.at(track.length, end);
  for (const next of track.next) {
    if (next.bus) continue;
    // Where a path through a junction comes out says more than where it begins.
    next.at(next.length, begin);
    const along = begin.tx * end.tx + begin.tz * end.tz + (next.limit / 40);
    if (along > most) [best, most] = [next, along];
  }
  return best;
}
