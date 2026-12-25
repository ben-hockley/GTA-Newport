/** Finds the way along the pavements, for people near and far. */
import { between, type Random } from './random.ts';
import type { Point, Streets } from './streets.ts';

/** Somewhere on the way. */
export interface Waypoint {
  x: number;
  y: number;
  z: number;
  /** The crossing to wait for before going there, or -1. They are off it once they are there. */
  crossing: number;
}

/** Somewhere along a pavement. */
export interface Joint {
  path: number;
  /** The number of the path's point after it. */
  before: number;
  at: Point;
}

/** Metres that a crossing seems longer than it is, because people have to wait. */
const DELAY = { zebra: 4, signals: 14, pelican: 14, informal: 22 } as const;
/** Metres between waypoints, at most. */
const STRIDE = 14;
/** Metres that people keep from the edge of the pavement, to the middle of their body. */
const EDGE = 0.45;

export class Router {
  readonly streets: Streets;
  /** For each node, its paths. A path backwards is its number's complement. */
  readonly #ways: number[][];
  readonly #costs: Float32Array;
  readonly #cost: Float32Array;
  readonly #from: Int32Array;
  readonly #heap: number[] = [];
  #latest = 0;

  constructor(streets: Streets) {
    this.streets = streets;
    this.#ways = streets.nodes.map(() => []);
    this.#costs = new Float32Array(streets.paths.length);
    streets.paths.forEach(({ from, to, points, crossing }, i) => {
      const metres = long(points);
      const kind = crossing === undefined ? undefined : streets.crossings[crossing]?.kind;
      this.#costs[i] = Math.max(metres, 0.01) + (kind ? DELAY[kind] : 0);
      this.#ways[from]?.push(i);
      this.#ways[to]?.push(~i);
    });
    this.#cost = new Float32Array(streets.nodes.length);
    this.#from = new Int32Array(streets.nodes.length);
  }

  /** The paths from one node to another, each a path or the complement of one walked backwards. Undefined if there is no way. */
  plan(start: number, goal: number): number[] | undefined {
    const { nodes, paths } = this.streets;
    const [cost, from, heap] = [this.#cost, this.#from, this.#heap];
    const end = nodes[goal];
    if (!end || !nodes[start]) return undefined;
    cost.fill(Infinity);
    cost[start] = 0;
    heap.length = 0;
    const guess = (node: number): number => {
      const at = nodes[node];
      return at ? Math.sqrt((at[0] - end[0]) ** 2 + (at[2] - end[2]) ** 2) : 0;
    };
    // Two numbers for each entry: the estimate, and the node.
    push(heap, guess(start), start);
    while (heap.length > 0) {
      const estimate = heap[0] ?? 0;
      const node = pop(heap);
      const so = cost[node] ?? Infinity;
      if (node === goal) break;
      if (estimate > so + guess(node) + 1e-3) continue;
      for (const way of this.#ways[node] ?? []) {
        const path = way < 0 ? ~way : way;
        const next = way < 0 ? paths[path]?.from : paths[path]?.to;
        if (next === undefined) continue;
        const total = so + (this.#costs[path] ?? 0);
        if (total >= (cost[next] ?? 0) - 1e-4) continue;
        cost[next] = total;
        from[next] = way;
        push(heap, total + guess(next), next);
      }
    }
    this.#latest = cost[goal] ?? Infinity;
    if (this.#latest === Infinity) return undefined;
    const route: number[] = [];
    for (let node = goal; node !== start; ) {
      const way = from[node] ?? 0;
      route.push(way);
      const path = paths[way < 0 ? ~way : way];
      node = (way < 0 ? path?.to : path?.from) ?? start;
    }
    return route.reverse();
  }

  /** Metres of the latest plan, and more for its crossings. */
  get cost(): number {
    return this.#latest;
  }

  /** The place on a pavement that is nearest to somewhere. */
  nearest(x: number, y: number, z: number): Joint | undefined {
    let best: Joint | undefined;
    let least = Infinity;
    this.streets.paths.forEach(({ points, crossing }, path) => {
      if (crossing !== undefined) return;
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        if (!a || !b) continue;
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
        const [px, pz] = [a[0] + dx * t, a[2] + dz * t];
        const py = a[1] + (b[1] - a[1]) * t;
        // Something above or below is far away for someone on foot.
        const far = (px - x) ** 2 + (pz - z) ** 2 + ((py - y) * 5) ** 2;
        if (far >= least) continue;
        least = far;
        best = { path, before: i, at: [px, py, pz] };
      }
    });
    return best;
  }

  /** The number of the node nearest to a place. */
  nodeAt(x: number, z: number): number | undefined {
    let best: number | undefined;
    let least = Infinity;
    this.streets.nodes.forEach((at, i) => {
      const far = (at[0] - x) ** 2 + (at[2] - z) ** 2;
      if (far < least) [best, least] = [i, far];
    });
    return best;
  }

  /** The way from a place on a pavement to a node, whichever way round is shorter. */
  way(from: Joint, goal: number, lane: number, random: Random, out: Waypoint[]): boolean {
    const path = this.streets.paths[from.path];
    if (!path) return false;
    out.length = 0;
    const { points } = path;
    const forwards = [from.at, ...points.slice(from.before)];
    const backwards = [from.at, ...points.slice(0, from.before).reverse()];
    const ahead = this.plan(path.to, goal);
    const costAhead = ahead ? this.#latest + long(forwards) : Infinity;
    const behind = this.plan(path.from, goal);
    const costBehind = behind ? this.#latest + long(backwards) : Infinity;
    const [route, first] = costAhead <= costBehind ? [ahead, forwards] : [behind, backwards];
    if (!route) return false;
    this.#lay(first, path.width, lane, out);
    this.lay(route, lane, random, out);
    return true;
  }

  /**
   * Turns paths into places to walk to. `lane` is how far to the left of the middle someone likes to keep: 1 is the
   * edge of the pavement and -1 the other edge, whichever way they go.
   */
  lay(route: readonly number[], lane: number, random: Random, out: Waypoint[]): void {
    const { paths, crossings } = this.streets;
    for (const way of route) {
      const path = paths[way < 0 ? ~way : way];
      if (!path) continue;
      const { points, crossing = -1, width } = path;
      const last = points.length - 1;
      const at = (i: number): Point | undefined => points[way < 0 ? last - i : i];
      if (crossing >= 0) {
        const [a, b] = [at(0), at(last)];
        if (!a || !b) continue;
        const aside = Math.max(0, (crossings[crossing]?.depth ?? width) / 2 - EDGE) * between(random, -0.9, 0.9);
        // To the kerb first, and then all the way over.
        place(out, a, a, b, aside, -1);
        place(out, b, a, b, aside, crossing);
        continue;
      }
      this.#lay(way < 0 ? points.toReversed() : points, width, lane, out);
    }
  }

  #lay(points: readonly Point[], width: number, lane: number, out: Waypoint[]): void {
    const aside = Math.max(0, width / 2 - EDGE) * lane;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (!a || !b) continue;
      const pieces = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / STRIDE));
      for (let k = 1; k <= pieces; k++) {
        const t = k / pieces;
        place(out, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], a, b, aside, -1);
      }
    }
  }
}

const long = (points: readonly Point[]): number => points.reduce((sum, p, i) => sum + Math.hypot(p[0] - (points[i - 1]?.[0] ?? p[0]), p[2] - (points[i - 1]?.[2] ?? p[2])), 0);

function place(out: Waypoint[], at: Point, a: Point, b: Point, aside: number, crossing: number): void {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const metres = Math.sqrt(dx * dx + dz * dz) || 1;
  out.push({ x: at[0] + (dz / metres) * aside, y: at[1], z: at[2] - (dx / metres) * aside, crossing });
}

function push(heap: number[], key: number, value: number): void {
  let i = heap.length / 2;
  heap.push(key, value);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if ((heap[parent * 2] ?? 0) <= key) break;
    heap[i * 2] = heap[parent * 2] ?? 0;
    heap[i * 2 + 1] = heap[parent * 2 + 1] ?? 0;
    i = parent;
  }
  heap[i * 2] = key;
  heap[i * 2 + 1] = value;
}

function pop(heap: number[]): number {
  const top = heap[1] ?? 0;
  const value = heap.pop() ?? 0;
  const key = heap.pop() ?? 0;
  const size = heap.length / 2;
  if (size === 0) return top;
  let i = 0;
  for (;;) {
    let child = i * 2 + 1;
    if (child >= size) break;
    if (child + 1 < size && (heap[child * 2 + 2] ?? 0) < (heap[child * 2] ?? 0)) child++;
    if ((heap[child * 2] ?? 0) >= key) break;
    heap[i * 2] = heap[child * 2] ?? 0;
    heap[i * 2 + 1] = heap[child * 2 + 1] ?? 0;
    i = child;
  }
  heap[i * 2] = key;
  heap[i * 2 + 1] = value;
  return top;
}
