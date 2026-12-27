/** Finds places for parked cars that a car could not stand in level, or not be driven out of. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { existsSync, readFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { queryGroups } from '../../src/engine/layers.ts';
import { CastHit, castRay } from '../../src/engine/physics.ts';
import type { Spots } from '../../src/world/districts/spots.ts';
import type { LaneFile, PlaceFile } from '../roads/types.ts';
import { DISTRICTS, districtIds, LARGEST } from './files.ts';

export interface Stand {
  /** Which row or list it is from, for the message. */
  what: string;
  x: number;
  y: number;
  z: number;
  /** Radians, clockwise from north. */
  heading: number;
  /** Of the largest vehicle that may stand there. */
  length: number;
  width: number;
}

/** A point in the middle of a lane, or on any other ground that counts as away. */
export type Exit = readonly [x: number, y: number, z: number];

const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };

/** Metres that the ground under a car may differ from an even slope. */
const UNEVEN = 0.08;
/** Highest edge under it. On the steepest slope, places 0.4 m apart differ by 0.06. */
const EVEN = 0.09;
/** Steepest slope that a car is parked on: Newport is hilly, but this is more than a steep street. */
const STEEP = Math.tan((9 * Math.PI) / 180);
/** Steepest ground that counts as a way out, uphill and downhill. Cars manage more, but scrape over its edges. */
const [CLIMBED, ROLLED] = [0.3, 0.55];
/** Over the ground, the part of a car that must not touch anything. What is lower, the wheels roll over. */
const BODY = { low: 0.25, high: 1.35 };
/** Highest edge that a wheel climbs or drops off slowly, between two steps of the search. */
const EDGE = 0.2;

/** From the middle of a car to its rear axle, as a part of its length. */
const AXLE = 0.28;
// The search moves the middle of the rear axle.
const STEP = 0.7;
/** Between other cars a car shuffles to and fro, so there the search is finer. */
const SHUFFLE = { reach: 3.5, step: 0.3 };
/** How tightly the van turns, which needs the most room. */
const RADIUS = 4.2;
const [HEADINGS, CELL] = [48, 0.5];
const [FINE_HEADINGS, FINE_CELL] = [90, 0.2];
/** Room that a car needs on both sides together, once it is this far out of its bay. */
const ROOM = { aside: 0.25, from: 4 };
/** Close enough to the middle of a lane to be on the road. */
const ARRIVED = 1.8;
/** Reversing is allowed, but costs more. */
const BACKWARDS = 1.5;
/** Above 1, the search goes for the road and does not look for the shortest way. */
const HASTE = 5;
/** For the first, rougher look: how fine it is, the highest step from one place to the next, and how far round the shortest way it looks. */
const GRID = 0.5;
const CLIMB = 0.17;
const DETOUR = 12;
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** Places looked at before giving up. */
const PATIENCE = 90_000;

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

const cellOf = (x: number, z: number): number => Math.floor(x / 4) * 8192 + Math.floor(z / 4);
const squareOf = (x: number, y: number, z: number): string => `${String(x)},${String(z)},${String(Math.round(y / 2.5))}`;

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

/** Every bay in the city, with the largest car that there is for it: those that the districts mark, and those beside the road. */
export function allBays(): Stand[] {
  const marked = districtIds().flatMap((id) => {
    const file = `${DISTRICTS}/${id}/spots.json`;
    const { parking = [] } = existsSync(file) ? (read(file) as Partial<Spots>) : {};
    // `spots.json` and the roads count headings to the left.
    return parking.map(({ x, y, z, heading, deck }): Stand => ({ what: deck === undefined ? `a bay of ${id}` : `a bay of ${id} on deck ${String(deck)}`, x, y, z, heading: -heading, ...LARGEST }));
  });
  const { parking } = read('data/generated/nav/places.json') as PlaceFile;
  return [...marked, ...parking.map(({ road, at: [x, y, z], turn }): Stand => ({ what: `a bay beside ${road}`, x, y, z, heading: -turn, ...LARGEST }))];
}

/** The middle of every lane, at least every 1.5 m. */
export function laneMiddles(): Exit[] {
  return (read('data/generated/nav/lanes.json') as LaneFile).lanes.flatMap(({ points }) => points.flatMap((to, i): Exit[] => {
    const from = points[i - 1] ?? to;
    const count = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 1.5));
    const at = (axis: 0 | 1 | 2, k: number): number => from[axis] + ((to[axis] - from[axis]) * k) / count;
    return Array.from({ length: count }, (_, k) => [at(0, k + 1), at(1, k + 1), at(2, k + 1)]);
  }));
}

/** The corners of a car on the ground: front left, front right, rear left and rear right. */
const cornersOf = ({ x, z, heading }: Omit<Pose, 'y'>, along: number, aside: number): [number, number][] => {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return ([[1, -1], [1, 1], [-1, -1], [-1, 1]] as const).map(([a, b]) => [x + sin * along * a + cos * aside * b, z - cos * along * a + sin * aside * b]);
};

export class ParkingCheck {
  readonly #physics: PhysicsWorld;
  readonly #exits = new Map<number, Exit[]>();
  readonly #stands: readonly Stand[];
  readonly #hit = new CastHit();
  /** Places on ways out that were found, and those that lead nowhere, by the size of the car. */
  readonly #good = new Set<string>();
  readonly #dead = new Set<string>();
  /** Metres to the road, by the width of the car and then by place. */
  readonly #far = new Map<number, Map<string, number>>();

  /** `taken` are the cars that stay where they are while another one leaves. */
  constructor(physics: PhysicsWorld, exits: readonly Exit[], taken: readonly Stand[] = []) {
    this.#physics = physics;
    this.#stands = taken;
    for (const exit of exits) {
      const key = cellOf(exit[0], exit[2]);
      const list = this.#exits.get(key);
      if (list) list.push(exit);
      else this.#exits.set(key, [exit]);
    }
  }

  /** What is wrong with a place, in words, or undefined. */
  problem(stand: Stand): string | undefined {
    const wrong = this.#standing(stand) ?? (this.wayOut(stand) ? undefined : 'has no way out to a road');
    return wrong && `${stand.what} at ${stand.x.toFixed(1)}, ${stand.z.toFixed(1)} ${wrong}`;
  }

  #groundAt(x: number, z: number, from: number, reach: number): number | undefined {
    return castRay(this.#physics, { x, y: from, z }, DOWN, reach, GROUND, this.#hit) ? this.#hit.point.y : undefined;
  }

  /** Looks at the ground every half metre or less, against the plane that fits it best. */
  #standing({ x, y, z, heading, length, width: outside }: Stand): string | undefined {
    // The tyres stand a little inside the body, which may reach over a kerb.
    const width = outside - 0.25;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const points: [along: number, aside: number, y: number][] = [];
    const [rows, columns] = [Math.ceil(length / 0.4), Math.ceil(width / 0.4)];
    for (let i = 0; i <= rows; i++) {
      for (let k = 0; k <= columns; k++) {
        const [along, aside] = [(i / rows - 0.5) * length, (k / columns - 0.5) * width];
        const ground = this.#groundAt(x + sin * along + cos * aside, z - cos * along + sin * aside, y + 1.6, 3.2);
        if (ground === undefined) return 'hangs over a drop';
        points.push([along, aside, ground]);
      }
    }
    // The points lie evenly on both sides of the middle, so the two slopes can be found one at a time.
    const sum = (value: (point: (typeof points)[number]) => number): number => points.reduce((all, point) => all + value(point), 0);
    const middle = sum(([, , h]) => h) / points.length;
    const [rise, tilt] = [sum(([a, , h]) => a * h) / sum(([a]) => a * a), sum(([, b, h]) => b * h) / sum(([, b]) => b * b)];
    const off = Math.max(...points.map(([a, b, h]) => Math.abs(h - middle - a * rise - b * tilt)));
    if (off > UNEVEN) return `stands on a step or a wall: the ground is ${off.toFixed(2)} m from level`;
    for (const [i, [, , h]] of points.entries()) {
      const [beside, behind] = [i % (columns + 1) < columns ? points[i + 1] : undefined, points[i + columns + 1]];
      const step = Math.max(Math.abs((beside?.[2] ?? h) - h), Math.abs((behind?.[2] ?? h) - h));
      if (step > EVEN) return `stands on a step: the ground rises ${step.toFixed(2)} m under it`;
    }
    const slope = Math.hypot(rise, tilt);
    if (slope > STEEP) return `stands on a slope of ${((Math.atan(slope) * 180) / Math.PI).toFixed(0)} degrees`;
    if (this.#touches({ x, y: middle, z, heading }, length, outside, rise, tilt)) return 'stands in something solid';
    return undefined;
  }

  /** How steep the ground around a place is, measured over 2 m so that kerbs do not count. */
  #gradeAt(x: number, y: number, z: number): number {
    const at = (dx: number, dz: number): number => this.#groundAt(x + dx, z + dz, y + 0.9, 1.8) ?? y;
    return Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) / 2;
  }

  /** Whether a car's body with its middle here is in something. `rise` is the slope to its front, `tilt` to its right. */
  #touches({ x, y, z, heading }: Pose, length: number, width: number, rise: number, tilt: number): boolean {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const front = new Vector3(sin, rise, -cos).normalize();
    const right = new Vector3(cos, tilt, sin).normalize();
    const up = new Vector3().crossVectors(right, front).normalize();
    right.crossVectors(front, up);
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, front.clone().negate()));
    const at = new Vector3(x, y, z).addScaledVector(up, (BODY.low + BODY.high) / 2);
    const shape = new RAPIER.Cuboid(width / 2, (BODY.high - BODY.low) / 2, length / 2);
    return this.#physics.intersectionWithShape(at, turn, shape, undefined, GROUND) !== null;
  }

  /** Metres to the road from a place, round what is in the way. */
  #about(far: ReadonlyMap<string, number>, x: number, y: number, z: number): number {
    const [i, k] = [Math.round(x / GRID), Math.round(z / GRID)];
    let least = Infinity;
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) {
      // The heights of neighbours may round to different levels.
      const own = far.get(squareOf(a * GRID, y + 0.5, b * GRID)) ?? far.get(squareOf(a * GRID, y - 0.5, b * GRID)) ?? Infinity;
      least = Math.min(least, own + Math.hypot(a * GRID - x, b * GRID - z));
    }
    return least;
  }

  /**
   * Works out the metres to the road for everything between a place and the road, as if a ball as wide as a car rolled there. That is
   * easier than for a car, so where the ball does not get to, no car does. Returns false if it does not reach the road.
   */
  #explore(from: Pose, width: number, known: Map<string, number>): boolean {
    const ball = new RAPIER.Ball(width / 2);
    interface Square { x: number; y: number; z: number; key: string; next: Square[]; grade: number }
    /** By column, because there may be one on each deck. What a ball does not fit in has an endless grade. */
    const found = new Map<number, Square[]>();
    const reached = new Set<Square>();
    const queue = new Queue<{ square: Square; cost: number }>();
    const ends = new Queue<{ square: Square; far: number }>();
    const visit = (x: number, z: number, last: number, cost: number, before?: Square): void => {
      const column = (x * 8192 + z) / GRID;
      let own = found.get(column);
      if (!own) found.set(column, (own = []));
      let square = own.find(({ y }) => Math.abs(y - last) < 0.9);
      if (!square) {
        const y = this.#groundAt(x, z, last + 0.9, 1.8);
        if (y === undefined) return;
        const fits = !before || !this.#physics.intersectionWithShape({ x, y: y + BODY.low + ball.radius, z }, { x: 0, y: 0, z: 0, w: 1 }, ball, undefined, GROUND);
        own.push((square = { x, y, z, key: squareOf(x, y, z), next: [], grade: !fits ? Infinity : before ? this.#gradeAt(x, y, z) : 0 }));
      }
      if (before && (Math.abs(square.y - last) > CLIMB || square.grade >= (square.y > last ? CLIMBED : ROLLED))) return;
      if (before) square.next.push(before);
      if (!reached.has(square)) queue.push({ square, cost }, cost);
      reached.add(square);
    };
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) visit((Math.round(from.x / GRID) + dx) * GRID, (Math.round(from.z / GRID) + dz) * GRID, from.y, 0);
    let limit = Infinity;
    for (let next = queue.pop(); next && next.cost < limit; next = queue.pop()) {
      const { square, cost } = next;
      const { x, y, z, key } = square;
      const far = known.get(key) ?? (this.#isAway(x, y, z) ? 0 : undefined);
      if (far !== undefined) {
        ends.push({ square, far }, far);
        limit = Math.min(limit, cost + DETOUR);
        continue;
      }
      for (const [dx, dz] of WAYS) visit(x + dx * GRID, z + dz * GRID, y, cost + Math.hypot(dx, dz) * GRID, square);
    }
    const done = new Set<string>();
    for (let next = ends.pop(); next; next = ends.pop()) {
      const { square, far } = next;
      if (done.has(square.key)) continue;
      done.add(square.key);
      known.set(square.key, Math.min(far, known.get(square.key) ?? Infinity));
      for (const before of square.next) {
        const so = far + Math.hypot(before.x - square.x, before.z - square.z);
        if (!done.has(before.key)) ends.push({ square: before, far: so }, so);
      }
    }
    return limit < Infinity;
  }

  /** Whether a place is on a lane, and not above or below it. */
  #isAway(x: number, y: number, z: number): boolean {
    for (const dx of [-ARRIVED, ARRIVED]) {
      for (const dz of [-ARRIVED, ARRIVED]) {
        for (const [ex, ey, ez] of this.#exits.get(cellOf(x + dx, z + dz)) ?? []) if (Math.abs(ey - y) < 1 && Math.hypot(ex - x, ez - z) < ARRIVED) return true;
      }
    }
    return false;
  }

  /**
   * Looks for a way that a car can take, forwards and backwards, to the middle of a lane. Gives the places of the middle
   * of its rear axle, from the bay to the road, or to where the way of an earlier car goes on.
   */
  wayOut(stand: Stand): Pose[] | undefined {
    const { length, width } = stand;
    // From the rear axle to the middle, and from there to the wheels.
    const ahead = length * AXLE;
    const others = this.#stands.filter((other) => other !== stand && Math.hypot(other.x - stand.x, other.z - stand.z) < 90);
    const start: Pose = { x: stand.x - Math.sin(stand.heading) * ahead, y: stand.y, z: stand.z + Math.cos(stand.heading) * ahead, heading: stand.heading };

    const isTight = others.some((other) => Math.hypot(other.x - stand.x, other.z - stand.z) < 7);
    const isNear = ({ x, z }: Pose): boolean => isTight && Math.hypot(x - start.x, z - start.z) < SHUFFLE.reach;
    const keyOf = (pose: Pose): string => {
      const near = isNear(pose);
      const [headings, cell] = near ? [FINE_HEADINGS, FINE_CELL] : [HEADINGS, CELL];
      const turn = ((Math.round((pose.heading / (2 * Math.PI)) * headings) % headings) + headings) % headings;
      return `${near ? `near ${String(stand.x)} ${String(stand.z)}` : size} ${String(Math.round(pose.x / cell))},${String(Math.round(pose.z / cell))},${String(Math.round(pose.y / 2))},${String(turn)}`;
    };
    interface Node { pose: Pose; heights: readonly number[]; cost: number; before: Node | undefined }
    /** The same place, on its wheels, or undefined if a car cannot get there from the one before. */
    const settle = ({ pose, cost, before }: Node): Node | undefined => {
      const middle = { ...pose, x: pose.x + Math.sin(pose.heading) * ahead, z: pose.z - Math.cos(pose.heading) * ahead };
      for (const other of others) if (Math.abs(other.y - pose.y) < 1.5 && meet({ ...middle, length, width }, other)) return undefined;
      const heights: number[] = [];
      for (const [i, [x, z]] of cornersOf(middle, ahead, width / 2 - 0.1).entries()) {
        const last = before?.heights[i] ?? pose.y;
        const height = this.#groundAt(x, z, last + 0.7, 1.4);
        if (height === undefined || (before && Math.abs(height - last) > EDGE)) return undefined;
        heights.push(height);
      }
      const [a = 0, b = 0, c = 0, d = 0] = heights;
      const y = (a + b + c + d) / 4;
      const [rise, tilt] = [(a + b - c - d) / (4 * ahead), (b + d - a - c) / (2 * width - 0.4)];
      if (before && Math.hypot(rise, tilt) > (y > before.pose.y ? CLIMBED : ROLLED)) return undefined;
      const room = Math.hypot(pose.x - start.x, pose.z - start.z) > ROOM.from ? ROOM.aside : 0;
      if (this.#touches({ ...middle, y }, length, width + room, rise, tilt)) return undefined;
      return { pose: { ...pose, y }, heights, cost, before };
    };
    const ball = Math.ceil((width + ROOM.aside) * 5 - 1e-6) / 5;
    // Cars of about the same size share what is known.
    const size = `${String(Math.ceil(length))} ${String(ball)}`;
    const far = this.#far.get(ball) ?? new Map<string, number>();
    this.#far.set(ball, far);
    if (this.#about(far, stand.x, stand.y, stand.z) === Infinity && !this.#explore(stand, ball, far)) return undefined;
    const known = new Set<string>();
    const queue = new Queue<Node>();
    queue.push({ pose: start, heights: [], cost: 0, before: undefined }, 0);
    let next = queue.pop();
    for (; next && known.size < PATIENCE; next = queue.pop()) {
      const key = keyOf(next.pose);
      if (known.has(key) || this.#dead.has(key)) continue;
      const node = settle(next);
      if (!node) continue;
      known.add(key);
      const { pose, cost } = node;
      if (this.#good.has(key) || this.#isAway(pose.x, pose.y, pose.z)) {
        const way: Pose[] = [];
        for (let at: Node | undefined = node; at; at = at.before) {
          this.#good.add(keyOf(at.pose));
          way.unshift(at.pose);
        }
        return way;
      }
      const step = isNear(pose) ? SHUFFLE.step : STEP;
      for (const way of [1, -1]) {
        for (const steer of [0, 1, -1, 0.5, -0.5]) {
          const turn = (steer * step * way) / RADIUS;
          const middle = pose.heading + turn / 2;
          const to: Pose = { x: pose.x + Math.sin(middle) * step * way, y: pose.y, z: pose.z - Math.cos(middle) * step * way, heading: pose.heading + turn };
          const so = cost + step * (way > 0 ? 1 : BACKWARDS);
          if (!known.has(keyOf(to))) queue.push({ pose: to, heights: [], cost: so, before: node }, so + HASTE * Math.min(1e3, this.#about(far, to.x, to.y, to.z)));
        }
      }
    }
    if (!next) for (const key of known) this.#dead.add(key);
    return undefined;
  }
}

/** Pairs of places where two cars would stand in each other, in words. Vans would touch at a few bays on the inside of a bend, so this is for cars. */
export function clashes(stands: readonly Stand[]): string[] {
  const sorted = stands.map((stand) => ({ ...stand, length: 4.8, width: 1.9 })).sort((a, b) => a.x - b.x);
  return sorted.flatMap((a, i) => {
    const found: string[] = [];
    for (let k = i + 1; (sorted[k]?.x ?? Infinity) < a.x + a.length + 3; k++) {
      const b = sorted[k];
      if (b && Math.abs(a.y - b.y) < 1.5 && meet(a, b)) found.push(`${a.what} at ${a.x.toFixed(1)}, ${a.z.toFixed(1)} is in ${b.what} at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
    }
    return found;
  });
}

type Outline = Omit<Pose, 'y'> & { length: number; width: number };

/** Whether two cars are in each other, seen from above. */
function meet(a: Outline, b: Outline): boolean {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.length + b.length + a.width + b.width) / 2) return false;
  const [p, q] = [cornersOf(a, a.length / 2, a.width / 2), cornersOf(b, b.length / 2, b.width / 2)];
  return [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2].every((angle) => {
    const along = ([x, z]: [number, number]): number => x * Math.sin(angle) - z * Math.cos(angle);
    const [own, other] = [p.map(along), q.map(along)];
    return Math.max(...own) > Math.min(...other) && Math.max(...other) > Math.min(...own);
  });
}

/** Gives back what has the lowest number first. */
class Queue<T> {
  readonly #heap: { value: T; at: number }[] = [];

  push(value: T, at: number): void {
    const heap = this.#heap;
    let i = heap.push({ value, at }) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      const [own, parent] = [heap[i], heap[up]];
      if (!own || !parent || parent.at <= own.at) return;
      [heap[i], heap[up]] = [parent, own];
      i = up;
    }
  }

  pop(): T | undefined {
    const heap = this.#heap;
    const [first, last] = [heap[0], heap.pop()];
    if (!first || !last || heap.length === 0) return first?.value;
    heap[0] = last;
    for (let i = 0; ; ) {
      const [left, right] = [2 * i + 1, 2 * i + 2];
      const least = (heap[right]?.at ?? Infinity) < (heap[left]?.at ?? Infinity) ? right : left;
      const [own, child] = [heap[i], heap[least]];
      if (!own || !child || own.at <= child.at) return first.value;
      [heap[i], heap[least]] = [child, own];
      i = least;
    }
  }
}
