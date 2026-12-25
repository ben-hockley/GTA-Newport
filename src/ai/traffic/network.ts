/** The lanes of the whole map, made ready to drive on: evenly spaced points, safe speeds, and who gives way to whom. */
import type { Lane, LaneFile, Place, StopLine, Turn } from '../../../tools/roads/types.ts';
import type { Car } from './car.ts';

/** Metres between the points of a lane, at most: on roads, and inside junctions. */
const [ROAD_STEP, JUNCTION_STEP] = [2, 0.8];
/** Sideways acceleration that drivers like in bends, and how hard they brake for them, in m/s². */
const [SIDEWAYS, EASY_BRAKING] = [2.6, 1.8];
const SLOWEST = 2.3;
/** A turn of more than this in the last four metres of a junction, in radians, takes this many metres of the lane beside it. */
const [SHARP, SWING] = [0.95, 4.5];
/** Two paths closer than this, in metres, cannot be used by two cars at once. */
export const TOUCH = 2.25;

/** A place on a lane. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  /** Direction of travel, a unit vector. */
  tx: number;
  ty: number;
  tz: number;
}
export const createSpot = (): Spot => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 });

/** Where two paths through a junction come too close to each other, in metres along each. */
export interface Conflict {
  readonly other: Track;
  readonly from: number;
  readonly to: number;
  readonly otherFrom: number;
  readonly otherTo: number;
  /** Both end in the same lane. */
  readonly merges: boolean;
}

/** A lane that parts from this one after the same start. */
interface Sibling {
  readonly track: Track;
  /** Metres after which they are clear of each other. */
  readonly split: number;
}

export interface Stop {
  readonly at: number;
  readonly kind: StopLine['kind'];
  /** For `signalState`. */
  readonly signal: { readonly node: string; readonly phase: number; readonly phases: number } | undefined;
  readonly id: string;
}

/** A car that will drive into a junction soon, and the metres to its first point. */
export interface Coming {
  car: Car;
  distance: number;
}

const [back, mid, front] = [createSpot(), createSpot(), createSpot()];
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export class Track {
  readonly id: string;
  readonly length: number;
  readonly width: number;
  /** The speed limit. */
  readonly limit: number;
  readonly road: string | undefined;
  readonly node: string | undefined;
  readonly turn: Turn | undefined;
  readonly bus: boolean;
  /** Who goes first where paths cross: the higher number. */
  rank = 0;
  /** Only filled in for paths through junctions. */
  readonly conflicts: Conflict[] = [];
  readonly siblings: Sibling[] = [];
  readonly next: Track[] = [];
  readonly before: Track[] = [];
  left: Track | undefined;
  right: Track | undefined;
  /** The lane of oncoming traffic beside this one, if there is nothing between them. */
  opposite: Track | undefined;
  /** By distance. The line at the end of the lane, if any, comes last. */
  readonly stops: Stop[] = [];

  // Who is here. The simulation fills these in again in every step.
  /** Cars whose middle is on this lane, or that still stick out into it from the lane beside it. */
  readonly cars: Car[] = [];
  /** Cars that may drive through, first come first. Only for paths through junctions. */
  readonly holders: Car[] = [];
  readonly coming: Coming[] = [];
  comingCount = 0;
  /** Until this step nobody relies on cars moving on after the start of the lane, because something stands there. */
  narrow = 0;
  /** An oncoming car that wants to drive round something on this lane, from which metre on, and until which step. */
  readonly claim: { car: Car | undefined; from: number; until: number } = { car: undefined, from: 0, until: 0 };

  /** Metres that waiting cars leave free at the end, because others need the room to swing into the lane beside it. */
  setback = 0;
  /** Ends in a bend that no car can follow exactly. */
  tight = false;

  /** The speed in its tightest bend. */
  slowest = 0;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly step: number;
  readonly count: number;
  readonly #x: Float32Array;
  readonly #y: Float32Array;
  readonly #z: Float32Array;
  /** Fast enough for the bends that follow on this lane. */
  readonly #speed: Float32Array;

  constructor(lane: Lane, reserve: boolean) {
    this.id = lane.id;
    this.width = lane.width;
    this.limit = lane.speed;
    this.road = lane.road;
    this.node = lane.node;
    this.turn = lane.turn;
    this.bus = lane.use === 'bus';
    const { points } = lane;
    let length = 0;
    const along = points.map((p, i) => (length += i === 0 ? 0 : gap(points[i - 1] ?? p, p)));
    this.length = Math.max(length, 0.1);
    const pieces = Math.max(1, Math.ceil(this.length / (lane.node === undefined ? ROAD_STEP : JUNCTION_STEP)));
    this.step = this.length / pieces;
    this.count = pieces + 1;
    this.#x = new Float32Array(this.count);
    this.#y = new Float32Array(this.count);
    this.#z = new Float32Array(this.count);
    this.#speed = new Float32Array(this.count);
    let at = 0;
    for (let i = 0; i < this.count; i++) {
      const s = i * this.step;
      while (at < points.length - 2 && (along[at + 1] ?? 0) < s) at++;
      const [a, b] = [points[at], points[at + 1] ?? points[at]];
      if (!a || !b) continue;
      const [from, to] = [along[at] ?? 0, along[at + 1] ?? 0];
      const t = to > from ? clamp((s - from) / (to - from), 0, 1) : 0;
      this.#x[i] = a[0] + (b[0] - a[0]) * t;
      this.#y[i] = a[1] + (b[1] - a[1]) * t;
      this.#z[i] = a[2] + (b[2] - a[2]) * t;
    }
    this.minX = Math.min(...this.#x);
    this.maxX = Math.max(...this.#x);
    this.minZ = Math.min(...this.#z);
    this.maxZ = Math.max(...this.#z);
    this.reserve = reserve;
  }

  /** Whether a central reserve keeps oncoming traffic apart. */
  readonly reserve: boolean;

  get isJunction(): boolean {
    return this.node !== undefined;
  }

  /**
   * Works out the speed for the bends of this lane, together with the start of the next lanes and the end of the ones
   * before it: many a tight bend is where two of them meet.
   */
  limitSpeed(): void {
    const reach = 2.8;
    this.#speed.fill(this.limit);
    for (const before of this.before.length > 0 ? this.before : [undefined]) {
      for (const next of this.next.length > 0 ? this.next : [undefined]) {
        for (let i = 0; i < this.count; i++) {
          const s = i * this.step;
          this.at(s, mid);
          if (s < reach && before) before.at(before.length + s - reach, back);
          else this.at(s - reach, back);
          if (s + reach > this.length && next) next.at(s + reach - this.length, front);
          else this.at(s + reach, front);
          const [ux, uz, vx, vz] = [mid.x - back.x, mid.z - back.z, front.x - mid.x, front.z - mid.z];
          const bend = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
          const span = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2;
          if (bend < 0.02) continue;
          const speed = clamp(Math.sqrt((SIDEWAYS * span) / bend), SLOWEST, this.limit);
          // The whole car has to be through before it goes faster.
          const wide = speed < 6 ? Math.ceil(2 / this.step) : 0;
          for (let k = Math.max(0, i - wide); k <= Math.min(this.count - 1, i + wide); k++) this.#speed[k] = Math.min(this.#of(this.#speed, k), speed);
        }
      }
    }
    this.slowest = Math.max(2, this.#speed.reduce((least, speed) => Math.min(least, speed), Infinity));
    for (let i = this.count - 2; i >= 0; i--) {
      this.#speed[i] = Math.min(this.#of(this.#speed, i), Math.sqrt(this.#of(this.#speed, i + 1) ** 2 + 2 * EASY_BRAKING * this.step));
    }
  }

  #of(list: Float32Array, index: number): number {
    return list[index] ?? 0;
  }

  /** The middle of the lane at a distance. Beyond its ends it runs straight on. */
  at(s: number, out: Spot): Spot {
    const i = clamp(Math.floor(s / this.step), 0, this.count - 2);
    const t = s / this.step - i;
    const [ax, ay, az] = [this.#of(this.#x, i), this.#of(this.#y, i), this.#of(this.#z, i)];
    const [dx, dy, dz] = [this.#of(this.#x, i + 1) - ax, this.#of(this.#y, i + 1) - ay, this.#of(this.#z, i + 1) - az];
    const size = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    out.x = ax + dx * t;
    out.y = ay + dy * t;
    out.z = az + dz * t;
    out.tx = dx / size;
    out.ty = dy / size;
    out.tz = dz / size;
    return out;
  }

  /** The fastest that suits the bends from here to the end. */
  speedAt(s: number): number {
    return this.#of(this.#speed, clamp(Math.round(s / this.step), 0, this.count - 1));
  }

  /** The nearest place on the lane, looking only `reach` metres to either side of `guess`. */
  nearest(x: number, z: number, guess: number, reach: number): number {
    const from = clamp(Math.floor((guess - reach) / this.step), 0, this.count - 2);
    const to = clamp(Math.ceil((guess + reach) / this.step), 1, this.count - 1);
    let best = guess;
    let least = Infinity;
    for (let i = from; i < to; i++) {
      const [ax, az] = [this.#of(this.#x, i), this.#of(this.#z, i)];
      const [dx, dz] = [this.#of(this.#x, i + 1) - ax, this.#of(this.#z, i + 1) - az];
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const [ox, oz] = [x - ax - dx * t, z - az - dz * t];
      const away = ox * ox + oz * oz;
      if (away >= least) continue;
      least = away;
      best = (i + t) * this.step;
    }
    return best;
  }

  /** Metres to the left (negative) or right of the lane's middle. */
  aside(x: number, z: number, s: number, spot: Spot): number {
    this.at(s, spot);
    return (x - spot.x) * -spot.tz + (z - spot.z) * spot.tx;
  }

  /** From its first point to its last, in the ground plane, for quick checks of distance. */
  xAt(index: number): number {
    return this.#of(this.#x, index);
  }

  zAt(index: number): number {
    return this.#of(this.#z, index);
  }

  addComing(car: Car, distance: number): void {
    const known = this.coming[this.comingCount];
    if (known) {
      known.car = car;
      known.distance = distance;
    } else this.coming.push({ car, distance });
    this.comingCount++;
  }
}

function gap(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** The parts of two paths that are too close. Undefined if they are clear of each other. */
function overlap(a: Track, b: Track): Omit<Conflict, 'other' | 'merges'> | undefined {
  let [from, to, otherFrom, otherTo] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < a.count; i++) {
    const [x, z] = [a.xAt(i), a.zAt(i)];
    for (let j = 0; j < b.count; j++) {
      if ((b.xAt(j) - x) ** 2 + (b.zAt(j) - z) ** 2 > TOUCH * TOUCH) continue;
      from = Math.min(from, i * a.step);
      to = Math.max(to, i * a.step);
      otherFrom = Math.min(otherFrom, j * b.step);
      otherTo = Math.max(otherTo, j * b.step);
    }
  }
  return from === Infinity ? undefined : { from, to, otherFrom, otherTo };
}

/** Whether one path carries on into another after no more than `reach` metres. */
function leadsTo(from: Track, to: Track, reach: number): boolean {
  return from.next.some((next) => next === to || (next.isJunction && next.length < reach && leadsTo(next, to, reach - next.length)));
}

/** How far two paths from the same start stay together. */
function splitOf(a: Track, b: Track): number {
  const count = Math.floor(Math.min(a.length, b.length) / JUNCTION_STEP);
  const [p, q] = [createSpot(), createSpot()];
  for (let i = 1; i <= count; i++) {
    a.at(i * JUNCTION_STEP, p);
    b.at(i * JUNCTION_STEP, q);
    if (Math.hypot(p.x - q.x, p.z - q.z) > TOUCH) return i * JUNCTION_STEP;
  }
  return Math.min(a.length, b.length);
}

/** Metres taken off two lanes that overlap, on top of the overlap. */
const TRIM = 3;

/** The part of a line between two distances from its start. */
function cut(points: readonly Place[], from: number, to: number): Place[] {
  const out: Place[] = [];
  let along = 0;
  points.forEach((b, i) => {
    const a = points[i - 1];
    if (!a) {
      if (from <= 0) out.push(b);
      return;
    }
    const size = gap(a, b);
    const at = (s: number): Place => {
      const t = (s - along) / (size || 1);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };
    if (from > along && from < along + size) out.push(at(from));
    if (to > along && to < along + size) out.push(at(to));
    else if (along + size > from && along + size <= to) out.push(b);
    along += size;
  });
  return out;
}

/** Where a road bends sharply, two of its lanes can overlap, and the path between them runs backwards. Joins them with an arc. */
function mend(lanes: readonly Lane[]): { lanes: readonly Lane[]; cuts: ReadonlyMap<string, number> } {
  /** Metres that the start of a lane has lost. */
  const cuts = new Map<string, number>();
  const all = new Map(lanes.map((lane) => [lane.id, lane]));
  for (const { id, node, next } of lanes) {
    const path = all.get(id);
    const before = lanes.filter((lane) => node !== undefined && path && path.length < 4 && lane.next.includes(id));
    const [from, to] = [all.get(before[0]?.id ?? ''), all.get(next[0] ?? '')];
    if (!path || !from || !to || before.length !== 1 || from.next.length !== 1 || next.length !== 1) continue;
    const [p, q, a, b] = [from.points.at(-2), from.points.at(-1), to.points[0], to.points[1]];
    if (!p || !q || !a || !b || (q[0] - p[0]) * (a[0] - q[0]) + (q[2] - p[2]) * (a[2] - q[2]) >= 0) continue;
    const off = gap(q, a) + TRIM;
    const [first, last] = [cut(from.points, 0, from.length - off), cut(to.points, off, Infinity)];
    const [start, end] = [first.at(-1), last[0]];
    if (!start || !end) continue;
    const corner: Place = [(q[0] + a[0]) / 2, (q[1] + a[1]) / 2, (q[2] + a[2]) / 2];
    const arc = Array.from({ length: 9 }, (_, i): Place => {
      const t = i / 8;
      const mix = (k: 0 | 1 | 2): number => start[k] * (1 - t) ** 2 + corner[k] * 2 * t * (1 - t) + end[k] * t * t;
      return [mix(0), mix(1), mix(2)];
    });
    all.set(from.id, { ...from, points: first, length: from.length - off });
    all.set(to.id, { ...to, points: last, length: to.length - off });
    all.set(id, { ...path, points: arc });
    cuts.set(to.id, off);
  }
  return { lanes: lanes.map((lane) => all.get(lane.id) ?? lane), cuts };
}

/** Roads with something between their two directions. */
export type Reserves = ReadonlySet<string>;

export class Network {
  readonly tracks: readonly Track[];
  readonly #byId = new Map<string, Track>();

  constructor({ lanes: drawn, stops }: LaneFile, reserves: Reserves) {
    const { lanes, cuts } = mend(drawn);
    this.tracks = lanes.map((lane) => new Track(lane, lane.road !== undefined && reserves.has(lane.road)));
    for (const track of this.tracks) this.#byId.set(track.id, track);
    const middle = new Map<string, Track>();
    for (const lane of lanes) {
      const track = this.of(lane.id);
      for (const id of lane.next) {
        const next = this.of(id);
        track.next.push(next);
        next.before.push(track);
      }
      if (lane.left !== undefined) track.left = this.of(lane.left);
      if (lane.right !== undefined) track.right = this.of(lane.right);
      // The lane beside the middle of the road has none to its right.
      if (lane.road !== undefined && lane.right === undefined) middle.set(`${lane.road}/${String(lane.forward)}`, track);
    }
    for (const lane of lanes) {
      const track = this.of(lane.id);
      if (lane.road !== undefined && lane.right === undefined && !track.reserve) track.opposite = middle.get(`${lane.road}/${String(!(lane.forward ?? true))}`);
    }
    for (const { lane, at, kind, id, phase, phases } of stops) {
      this.of(lane).stops.push({ at: at - (cuts.get(lane) ?? 0), kind, id, signal: phase === undefined || phases === undefined ? undefined : { node: id, phase, phases } });
    }
    for (const track of this.tracks) track.stops.sort((a, b) => a.at - b.at);
    for (const track of this.tracks) track.limitSpeed();
    for (const lane of lanes) this.#connect(lane);
    for (const track of this.tracks) if (track.opposite && track.length > 30) track.setback = swingInto(track.opposite);
  }

  #connect(lane: Lane): void {
    const track = this.of(lane.id);
    for (const other of track.before[0]?.next ?? []) {
      if (other !== track) track.siblings.push({ track: other, split: splitOf(track, other) });
    }
    if (lane.node === undefined) return;
    const line = lineAt(track.before[0]);
    // Whoever has right of way, then whoever has no line to stop at, and last of all those who wait at one.
    track.rank = (lane.priority === true ? 4 : line === undefined ? 3 : line.kind === 'stop' ? 1 : 2) - (track.turn === 'right' || track.turn === 'u-turn' ? 0.5 : 0);
    for (const id of lane.conflicts ?? []) {
      const other = this.of(id);
      // Those who drive one after the other, or part from the same lane, only have to keep their distance.
      if (leadsTo(track, other, 4) || leadsTo(other, track, 4) || track.before.some((before) => before.next.includes(other))) continue;
      const where = overlap(track, other);
      if (where) track.conflicts.push({ other, ...where, merges: track.next[0] === other.next[0] });
    }
  }

  /**
   * The lane whose middle is nearest, out of those within `reach` metres that go more or less this way: `along` is the
   * least cosine. Leaves the
   * metres along it in `found.s`.
   */
  nearest(x: number, z: number, fx: number, fz: number, reach: number, along = 0.5): Track | undefined {
    let best: Track | undefined;
    let least = reach * reach;
    for (const track of this.tracks) {
      if (x < track.minX - reach || x > track.maxX + reach || z < track.minZ - reach || z > track.maxZ + reach || track.bus) continue;
      const s = track.nearest(x, z, track.length / 2, track.length);
      track.at(s, mid);
      const away = (mid.x - x) ** 2 + (mid.z - z) ** 2;
      if (away >= least || mid.tx * fx + mid.tz * fz < along) continue;
      least = away;
      best = track;
      this.found.s = s;
    }
    return best;
  }

  readonly found = { s: 0 };

  of(id: string): Track {
    const track = this.#byId.get(id);
    if (!track) throw new Error(`There is no lane "${id}" in data/generated/nav/lanes.json`);
    return track;
  }
}

/** How much of the lane beside it a car needs, in metres, to turn into this lane. */
function swingInto(track: Track): number {
  let tightest = 0;
  const sharp = track.width < 2.8 ? SHARP * 0.6 : SHARP;
  track.at(1, front);
  for (const path of track.before) {
    if (!path.isJunction) continue;
    path.at(Math.max(0, path.length - 4), back);
    const bend = Math.acos(clamp(back.tx * front.tx + back.tz * front.tz, -1, 1));
    path.tight = bend > sharp;
    tightest = Math.max(tightest, bend);
  }
  return tightest > sharp ? SWING : 0;
}

/** The line at the end of a lane, where it meets a junction. */
export function lineAt(track: Track | undefined): Stop | undefined {
  const last = track?.stops.at(-1);
  return track && last && last.at > track.length - 1 ? last : undefined;
}
