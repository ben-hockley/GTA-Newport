/**
 * Decides where every road ends, how the junctions between them are shaped and how high each place
 * is. Everything else, from meshes to lanes, asks here.
 *
 * Along a road, `left` counts metres to the left of its direction. At a junction each road is an
 * `Arm`: `s` counts metres away from the junction's middle, and `e` metres clockwise of the arm, which
 * is to the right when looking away from the junction.
 */
import { roundaboutSize } from '../../../tools/map/geometry.ts';
import type { Point, Road, RoadNode, Roads } from '../../../tools/map/types.ts';
import { Line, type ProfileSample } from './line.ts';

/** Fall from the crown of a road to its gutters, as a share of the width. */
const CAMBER = 0.025;
/** Height of a gutter above the road's own line. The ground is just below that. */
const GUTTER = 0.02;
export const KERB_HEIGHT = 0.11;
/** Width of a kerbstone's top. */
export const KERB_WIDTH = 0.15;
/** How fast footways rise away from the kerb. */
export const FOOTWAY_FALL = 0.02;
/** Depth of a signal crossing, from kerb drop to kerb drop. */
export const CROSSING_DEPTH = 2.8;
const DROP_RAMP = 0.7;
const DROPPED_KERB = 0.012;

const RANK: Readonly<Record<Road['class'], number>> = {
  motorway: 6, trunk: 5, primary: 4, secondary: 3, residential: 2, service: 1, pedestrian: 0,
};
const CORNER: Readonly<Record<Road['class'], number>> = {
  motorway: 30, trunk: 12, primary: 9, secondary: 7, residential: 5.5, service: 9, pedestrian: 2.5,
};

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const ease = (t: number): number => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

/** The union of two shapes with the corner between them filled by an arc. Distances are negative inside. */
function join(a: number, b: number, radius: number): number {
  return Math.max(radius, Math.min(a, b)) - Math.hypot(Math.max(radius - a, 0), Math.max(radius - b, 0));
}

/** A stretch of a road where people cross. The kerb drops to the road there. */
export interface Drop {
  from: number;
  to: number;
  /** What the crossing is. Left out where nothing gives people priority. */
  kind?: 'zebra' | 'pelican';
}

export interface Way {
  road: Road;
  line: Line;
  /** Half the width between the kerbs. */
  half: number;
  /** The part between its two junctions, in metres along the line. */
  start: number;
  end: number;
  arms: [Arm, Arm];
  /** Crossings away from the junctions. */
  drops: Drop[];
}

export type Control = 'none' | 'signals' | 'give-way' | 'stop' | 'roundabout';

/** Height of the kerb where nobody crosses. */
export function kerbHeight(road: Road, pavement: number): number {
  if (road.class === 'pedestrian') return 0.015;
  if (pavement > 0) return KERB_HEIGHT;
  return road.class === 'trunk' || road.class === 'primary' ? 0.1 : 0;
}

export class Arm {
  readonly way: Way;
  readonly node: RoadNode;
  /** Whether the road starts here. */
  readonly outward: boolean;
  /** Direction away from the junction. */
  readonly angle: number;
  /** Metres it climbs for each metre away from the junction. */
  readonly slope: number;
  /** Pavement widths on the clockwise and anticlockwise sides. */
  readonly pavement: { cw: number; ccw: number };
  /** Where the junction ends and the plain road starts. */
  cut = 0;
  /** Where this road leaves the paths of all the others. Drivers wait beyond it. */
  mouth = 0;
  control: Control = 'none';
  /** Where people cross at this end, if they do. */
  crossing: Drop | undefined;
  /** Where drivers stop. */
  stop = 0;
  /** End of the central reserve. */
  nose = 0;
  /** The island between the two directions at a roundabout, where there is no central reserve. */
  splitter: Drop | undefined;
  /** Signals only: roads with the same phase have green together. */
  phase = 0;
  phases = 1;
  /** How much of the road counts as this arm. Only shrinks. */
  #reach: number;

  constructor(way: Way, node: RoadNode, outward: boolean) {
    this.way = way;
    this.node = node;
    this.outward = outward;
    const { road, line } = way;
    const [a, b] = [this.at(0, 0), this.at(8, 0)];
    this.angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    this.slope = line.at(this.along(0.5)).y * 2 - line.at(this.along(0)).y * 2;
    const { left, right } = road.pavement;
    this.pavement = outward ? { cw: right, ccw: left } : { cw: left, ccw: right };
    this.#reach = Math.min(line.length, 130);
  }

  /** Looks no further along the road than this from now on, which is much faster. */
  shorten(reach: number): void {
    this.#reach = Math.min(this.#reach, reach);
  }

  along(s: number): number {
    return this.outward ? s : this.way.line.length - s;
  }

  left(e: number): number {
    return this.outward ? -e : e;
  }

  at(s: number, e: number): Point {
    const { x, z, tx, tz } = this.way.line.at(this.along(s));
    const left = this.left(e);
    return [x + tz * left, z - tx * left];
  }

  project(x: number, z: number): { s: number; e: number } {
    const { line } = this.way;
    const { along, left } = this.outward
      ? line.project(x, z, 0, this.#reach)
      : line.project(x, z, line.length - this.#reach, line.length);
    return this.outward ? { s: along, e: -left } : { s: line.length - along, e: left };
  }

  /** How far a place is outside this road, or outside its pavements. The end at the junction is round. */
  distance(x: number, z: number, withPavement: boolean): number {
    const { s, e } = this.project(x, z);
    const { half } = this.way;
    const cw = half + (withPavement ? this.pavement.cw : 0);
    const ccw = half + (withPavement ? this.pavement.ccw : 0);
    if (s < 0) return Math.hypot(s, e) - Math.min(cw, ccw);
    return Math.max(e - cw, -e - ccw);
  }

  /** Height of the kerb at a distance from the junction, on one side. */
  kerb(s: number, side: 'cw' | 'ccw'): number {
    return kerbAt(this.way, this.along(s), kerbHeight(this.way.road, this.pavement[side]));
  }
}

/** The kerb's height along a road, given its usual height. */
export function kerbAt(way: Way, along: number, usual: number): number {
  let height = usual;
  const lower = ({ from, to }: Drop): void => {
    const away = Math.max(from - along, along - to, 0);
    height = Math.min(height, DROPPED_KERB + (usual - DROPPED_KERB) * clamp(away / DROP_RAMP, 0, 1));
  };
  if (usual <= DROPPED_KERB) return usual;
  way.drops.forEach(lower);
  for (const arm of way.arms) {
    if (!arm.crossing) continue;
    const [a, b] = [arm.along(arm.crossing.from), arm.along(arm.crossing.to)];
    lower({ from: Math.min(a, b), to: Math.max(a, b) });
  }
  return height;
}

/** Height above the gutters. Roads without a central reserve are highest in the middle. */
export function camber(road: Road, half: number, left: number): number {
  const across = Math.min(Math.abs(left), half);
  if (road.centralReserve !== undefined) {
    return CAMBER * (half - Math.max(across, road.centralReserve / 2));
  }
  // One-way slip roads are narrow enough for the same shape.
  return CAMBER * half * (1 - (across / half) ** 2);
}

export function wayHeight(way: Way, along: number, left: number): number {
  return way.line.at(along).y + GUTTER + camber(way.road, way.half, left);
}

/** One point of a junction's edge: the kerb line, and the back of the pavement behind it. */
export interface Edge {
  inner: Point[];
  outer: Point[];
}

export class Junction {
  readonly node: RoadNode;
  /** Clockwise on the map. */
  readonly arms: Arm[];
  /** Outer radius of a roundabout's road, or 0. */
  readonly radius: number;
  /** Radius of its central island. */
  readonly island: number;
  /** Width of the footway around a roundabout. */
  readonly #ring: number;
  /** The two arms whose road keeps its own shape through the junction. */
  readonly #through: readonly Arm[] = [];

  constructor(node: RoadNode, arms: Arm[]) {
    this.node = node;
    this.arms = arms.toSorted((a, b) => a.angle - b.angle);
    const { radius, island } = roundaboutSize(node, arms.map(({ way }) => way.road));
    this.radius = radius;
    this.island = island;
    this.#ring = arms.some(({ pavement }) => pavement.cw + pavement.ccw > 0) ? 2.5 : 0;
    if (arms.length > 1) this.#place();
    if (this.radius === 0) this.#through = this.#main();
  }

  /** Distance to the edge of the carriageway, or of the pavement, seen from between two arms. Negative inside. */
  #distance(x: number, z: number, a: Arm, b: Arm, withPavement: boolean): number {
    const [toA, toB] = [a.distance(x, z, withPavement), b.distance(x, z, withPavement)];
    const radius = withPavement ? this.fillet(a, b) * 0.35 : this.fillet(a, b);
    let distance = join(toA, toB, radius);
    if (this.radius > 0) {
      const circle = Math.hypot(x - this.node.x, z - this.node.z) - this.radius - (withPavement ? this.#ring : 0);
      const entry = this.#entry() * (withPavement ? 0.6 : 1);
      // Where two entries meet, the kerb between them comes to a blunt point.
      distance = Math.min(distance, join(join(toA, circle, entry), join(toB, circle, entry), 2.5));
    }
    for (const arm of this.arms) {
      if (arm !== a && arm !== b) distance = Math.min(distance, arm.distance(x, z, withPavement));
    }
    return distance;
  }

  #entry(): number {
    return this.node.junction === 'roundabout' ? 11 : 3;
  }

  /** The corner radius between two neighbouring arms. Sharp corners get a small one, so that they stay short. */
  fillet(a: Arm, b: Arm): number {
    const turn = gapBetween(a, b);
    const sine = Math.max(0.05, Math.abs(Math.sin(turn)));
    const usual = Math.min(...[a, b].map(({ way }) => CORNER[way.road.class]));
    const slip = [a, b].some(({ way }) => way.road.class === 'motorway');
    if (turn >= Math.PI) return 1;
    return clamp(sine * (turn < Math.PI / 2 ? 9 : slip ? 28 : 14), 1, slip && turn > Math.PI / 2 ? 30 : usual);
  }

  /** Two arms that carry nearly straight on share a smooth curve instead of a corner. */
  #straight(a: Arm, b: Arm): boolean {
    return this.radius === 0 && Math.abs(gapBetween(a, b) - Math.PI) < 0.5;
  }

  #place(): void {
    const count = this.arms.length;
    this.arms.forEach((arm, i) => {
      const next = this.arms[(i + 1) % count];
      const before = this.arms[(i - 1 + count) % count];
      if (!next || !before) return;
      const { half } = arm.way;
      const limit = arm.way.line.length * 0.62;
      /** Whether a cross-section at this distance is a plain piece of road. */
      const plain = (s: number): boolean => {
        for (const [e, pavement, other, first, second] of [
          [half, false, next, arm, next],
          [-half, false, before, before, arm],
          [half + arm.pavement.cw, true, next, arm, next],
          [-half - arm.pavement.ccw, true, before, before, arm],
        ] as const) {
          const [x, z] = arm.at(s, e);
          if (other !== arm && !this.#straight(first, second)) {
            if (Math.abs(this.#distance(x, z, first, second, pavement)) > 0.004) return false;
            if (other.distance(x, z, true) < 0.3) return false;
          }
        }
        // A slip road can leave from the middle of the road it joins, so look all the way across.
        const [low, high] = [-half - arm.pavement.ccw, half + arm.pavement.cw];
        for (let i = 0; i <= 6; i++) {
          const [x, z] = arm.at(s, low + ((high - low) * i) / 6);
          if (this.arms.some((a) => a !== arm && !(count === 2 && this.#straight(arm, a)) && a.distance(x, z, true) < 0.1)) return false;
        }
        return true;
      };
      // Where a road only changes its width, it does so gently.
      const taper = Math.abs(next.way.road.width - arm.way.road.width) * (arm.way.road.speedLimitMph > 40 ? 6 : 3);
      const least = this.arms.length === 2 && this.radius === 0 ? clamp(taper, 8, arm.way.line.length * 0.3) : 5;
      let cut = least;
      for (let s = least; s < limit; s += 0.5) {
        if (!plain(s)) cut = s + 0.5;
        else if (s - cut > 6) break;
      }
      arm.cut = cut;
      let mouth = 0;
      for (let s = 0; s < cut; s += 0.25) {
        const taken = [-half, -half / 2, 0, half / 2, half].some((e) => {
          const [x, z] = arm.at(s, e);
          if (this.radius > 0 && Math.hypot(x - this.node.x, z - this.node.z) < this.radius) return true;
          return this.arms.some((other) => other !== arm && !this.#straightOn(arm, other) && other.distance(x, z, false) < 0);
        });
        if (taken) mouth = s + 0.25;
      }
      arm.mouth = mouth;
    });
    for (const arm of this.arms) arm.shorten(Math.max(...this.arms.map(({ cut }) => cut)) + 8);
    this.#rule();
  }

  /** Whether one of two roads simply continues the other. */
  #straightOn(a: Arm, b: Arm): boolean {
    return this.arms.length === 2 && Math.abs(gapBetween(a, b) - Math.PI) < 1;
  }

  /** Decides who has to stop, where, and where people cross. */
  #rule(): void {
    const { junction } = this.node;
    const cars = this.arms.filter(({ way }) => way.road.class !== 'pedestrian');
    const main = this.#main();
    for (const arm of this.arms) {
      const { road } = arm.way;
      const walks = arm.pavement.cw > 0 && arm.pavement.ccw > 0 && road.class !== 'pedestrian';
      if (this.radius > 0) arm.control = 'roundabout';
      else if (junction === 'signals') arm.control = 'signals';
      else if (junction === 'priority' && cars.length > 2 && !main.includes(arm)) {
        arm.control = road.class === 'service' && RANK[main[0]?.way.road.class ?? 'service'] > 1 ? 'stop' : 'give-way';
      }
      let back = arm.mouth;
      if (arm.control === 'signals' && walks) {
        const from = Math.max(arm.mouth + 0.8, Math.min(arm.cut, arm.mouth + 7)) + 0.4;
        arm.crossing = { from, to: from + CROSSING_DEPTH };
        back = arm.crossing.to;
      } else if (arm.control === 'roundabout' && walks && this.node.junction === 'roundabout') {
        // One car's length back from the give-way line, as people cross behind the first car.
        const from = arm.mouth + 6;
        if (from + 12 < arm.way.line.length / 2) arm.crossing = { from, to: from + CROSSING_DEPTH };
      }
      if (arm.control === 'roundabout' && junction === 'roundabout' && road.lanes.forward === road.lanes.backward && road.centralReserve === undefined && road.class !== 'pedestrian') {
        arm.splitter = { from: arm.mouth + 0.9, to: arm.mouth + 5.2 };
      }
      arm.stop = arm.control === 'signals' ? back + (arm.crossing ? 1.9 : 1) : arm.mouth + 0.35;
      arm.nose = Math.max(arm.mouth + (this.radius > 0 ? 1.2 : 2), arm.control === 'signals' ? (arm.crossing?.to ?? 0) + 0.6 : 0);
      if (junction === 'grade-separated') arm.nose = arm.cut;
    }
    if (junction === 'signals') this.#share(cars);
  }

  /** Arms that face each other have green together. */
  #share(cars: readonly Arm[]): void {
    const axes: number[] = [];
    for (const arm of cars) {
      if (arm.way.road.oneWay && arm.outward) continue;
      const known = axes.findIndex((axis) => Math.abs(Math.sin(axis - arm.angle)) < 0.5);
      arm.phase = known < 0 ? axes.push(arm.angle) - 1 : known;
    }
    for (const arm of cars) arm.phases = Math.max(1, axes.length);
  }

  /** The two arms whose traffic does not wait at a priority junction. */
  #main(): Arm[] {
    return mainPair(this.arms.map((arm) => ({ arm, road: arm.way.road, angle: arm.angle }))).map(({ arm }) => arm);
  }

  /** The two arms that have right of way, or none where everybody waits. */
  get main(): Arm[] {
    return this.node.junction === 'priority' || this.arms.length === 2 ? this.#main() : [];
  }

  /**
   * Height of the road's surface. Meets every arm exactly, slope included. The bigger road runs through
   * undisturbed, and the others bend up or down to its edge.
   */
  height(x: number, z: number): number {
    let sum = 0;
    let total = 0;
    const main = this.#through;
    const beside = Math.max(0, Math.min(...main.map((arm) => arm.distance(x, z, false))));
    for (const arm of this.arms) {
      const { s, e } = arm.project(x, z);
      // Past the middle of the junction a road carries on at the same slope.
      const beyond = this.radius === 0 ? Math.min(0, s) * arm.slope : 0;
      const height = wayHeight(arm.way, arm.along(Math.max(0, s)), arm.left(e)) + beyond;
      const across = clamp(e, -arm.way.half - arm.pavement.ccw, arm.way.half + arm.pavement.cw);
      const away = Math.hypot(s - arm.cut, e - across);
      if (s >= arm.cut || away < 1e-3) {
        if (e === across || Math.abs(e - across) < 1e-3) return height;
      }
      const share = main.length === 0 || main.includes(arm) ? 1 : (beside / (beside + 2)) ** 2;
      const weight = share / away ** 2;
      sum += weight * height;
      total += weight;
    }
    return total > 0 ? sum / total : 0;
  }

  /** The two arms of a motorway, whose central reserve carries on past the slip roads. */
  get reserve(): [Arm, Arm] | undefined {
    if (this.node.junction !== 'grade-separated') return undefined;
    const [a, b] = this.arms.filter(({ way }) => way.road.class === 'motorway' && way.road.centralReserve !== undefined);
    // In the direction of the road before it, so that the concrete of the barrier matches.
    return a && b ? (a.outward ? [b, a] : [a, b]) : undefined;
  }

  /** From one arm to another, at a distance clockwise of the first one's middle and the second's. */
  across(a: Arm, b: Arm, from: number, to: number, step: number): Point[] {
    const [p, q] = [a.at(a.cut, from), b.at(b.cut, to)];
    const [pBack, qBack] = [a.at(a.cut + 1, from), b.at(b.cut + 1, to)];
    const size = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [ux, uz] = [(p[0] - pBack[0]) * size, (p[1] - pBack[1]) * size];
    const [vx, vz] = [(qBack[0] - q[0]) * size, (qBack[1] - q[1]) * size];
    const steps = Math.ceil(size / step);
    return Array.from({ length: steps + 1 }, (_, i): Point => {
      const t = i / steps;
      const [h, k, r, w] = [(1 + 2 * t) * (1 - t) ** 2, t * (1 - t) ** 2, t * t * (3 - 2 * t), t * t * (t - 1)];
      return [p[0] * h + ux * k + q[0] * r + vx * w, p[1] * h + uz * k + q[1] * r + vz * w];
    });
  }

  /** The edge between an arm and the next one clockwise, from the first arm's cut to the second's. */
  edge(index: number): Edge {
    const a = this.arms[index];
    const b = this.arms[(index + 1) % this.arms.length];
    if (!a || !b) return { inner: [], outer: [] };
    const ends = (pavement: boolean): [Point, Point] => [
      a.at(a.cut, a.way.half + (pavement ? a.pavement.cw : 0)),
      b.at(b.cut, -b.way.half - (pavement ? b.pavement.ccw : 0)),
    ];
    if (this.#straight(a, b)) return { inner: this.#curve(a, b, ends(false)), outer: this.#curve(a, b, ends(true)) };
    const inner = this.#trace(a, b, ends(false), false);
    return { inner, outer: a.pavement.cw + b.pavement.ccw + this.#ring > 0 ? this.#trace(a, b, ends(true), true) : inner };
  }

  #curve(a: Arm, b: Arm, [from, to]: [Point, Point]): Point[] {
    const spotA = a.at(a.cut + 1, 0);
    const baseA = a.at(a.cut, 0);
    const spotB = b.at(b.cut + 1, 0);
    const baseB = b.at(b.cut, 0);
    const size = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uz] = [(baseA[0] - spotA[0]) * size, (baseA[1] - spotA[1]) * size];
    const [vx, vz] = [(spotB[0] - baseB[0]) * size, (spotB[1] - baseB[1]) * size];
    const steps = Math.max(4, Math.ceil(size / 3));
    return Array.from({ length: steps + 1 }, (_, i): Point => {
      const t = i / steps;
      const [p, q] = [(1 + 2 * t) * (1 - t) ** 2, t * (1 - t) ** 2];
      const [r, w] = [t * t * (3 - 2 * t), t * t * (t - 1)];
      return [from[0] * p + ux * q + to[0] * r + vx * w, from[1] * p + uz * q + to[1] * r + vz * w];
    });
  }

  /** Follows the edge by looking outwards from the middle in every direction between two arms. */
  #trace(a: Arm, b: Arm, [from, to]: [Point, Point], pavement: boolean): Point[] {
    const { x: cx, z: cz } = this.node;
    const first = Math.atan2(from[1] - cz, from[0] - cx);
    let sweep = Math.atan2(to[1] - cz, to[0] - cx) - first;
    while (sweep < 0) sweep += Math.PI * 2;
    const [startAway, endAway] = [Math.hypot(from[0] - cx, from[1] - cz), Math.hypot(to[0] - cx, to[1] - cz)];
    const furthest = Math.max(startAway, endAway) + 1;
    const depth = (r: number, dx: number, dz: number): number => {
      const [x, z] = [cx + dx * r, cz + dz * r];
      const own = this.#distance(x, z, a, b, pavement);
      // The pavement never comes forward of the kerb.
      return pavement ? Math.min(own, this.#distance(x, z, a, b, false)) : own;
    };
    const look = (angle: number): Point => {
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      // The distance to the edge says how far it is safe to go before looking again.
      let near = 0;
      let far = furthest;
      for (let r = 2; r < furthest; ) {
        const inside = -depth(r, dx, dz);
        if (inside <= 0) {
          far = r;
          break;
        }
        near = r;
        r += Math.max(0.25, inside * 0.9);
      }
      while (far - near > 0.002) {
        const middle = (near + far) / 2;
        if (depth(middle, dx, dz) < 0) near = middle;
        else far = middle;
      }
      return [cx + dx * near, cz + dz * near];
    };
    // Directions bunch up along the arms, so split until neighbours are close together.
    const points: Point[] = [from];
    const split = (p: Point, q: Point, low: number, high: number, depth: number): void => {
      if (depth === 0 || Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5) return;
      const middle = (low + high) / 2;
      const point = look(middle);
      split(p, point, low, middle, depth - 1);
      points.push(point);
      split(point, q, middle, high, depth - 1);
    };
    split(from, to, first, first + sweep, 9);
    points.push(to);
    return simplify(points, 0.015, 8);
  }
}

/** The two roads at a junction that carry on through it: the biggest ones that are nearly in line. */
export function mainPair<T extends { road: Road; angle: number }>(arms: readonly T[]): T[] {
  let best: T[] = [];
  let score = -Infinity;
  const all = arms.filter(({ road }) => road.class !== 'pedestrian');
  // Slip roads end at the road they join, even where one leaves just across it.
  const onwards = all.filter(({ road }) => !(road.oneWay && road.class === 'trunk'));
  const cars = onwards.length > 1 ? onwards : all;
  cars.forEach((a, i) => {
    for (const b of cars.slice(i + 1)) {
      const turn = Math.abs(a.angle - b.angle) % (Math.PI * 2);
      const bend = Math.PI - Math.min(turn, Math.PI * 2 - turn);
      const same = a.road.name === b.road.name ? 1 : 0;
      const value = (RANK[a.road.class] + RANK[b.road.class]) * 1.2 + same - bend * 1.6;
      if (value > score) {
        score = value;
        best = [a, b];
      }
    }
  });
  return best;
}

/** Clockwise angle from one arm to another, from 0 to a full turn. */
export function gapBetween(a: Arm, b: Arm): number {
  let turn = b.angle - a.angle;
  while (turn <= 1e-9) turn += Math.PI * 2;
  return turn;
}

/** Leaves out points that lie on a straight line between others, but keeps some every few metres. */
export function simplify(points: readonly Point[], tolerance: number, longest: number): Point[] {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 3) return [...points];
  let worst = 0;
  let at = 0;
  const [dx, dz] = [last[0] - first[0], last[1] - first[1]];
  const length = Math.hypot(dx, dz);
  points.forEach(([x, z], i) => {
    if (i === 0 || i === points.length - 1) return;
    const away = length > 1e-6 ? Math.abs((x - first[0]) * dz - (z - first[1]) * dx) / length : Math.hypot(x - first[0], z - first[1]);
    if (away > worst) {
      worst = away;
      at = i;
    }
  });
  if (worst <= tolerance) {
    if (length <= longest) return [first, last];
    at = points.length >> 1;
  }
  return [...simplify(points.slice(0, at + 1), tolerance, longest), ...simplify(points.slice(at), tolerance, longest).slice(1)];
}

/** Where the lanes of a road begin and end, in metres from the junction. */
export function armLane(arm: Arm): number {
  const { junction, deadEnd } = arm.node;
  // Room to turn round where the road just stops.
  if (junction === 'end') return deadEnd === 'map-edge' ? 0 : 5.5;
  return arm.control === 'none' ? arm.mouth + 0.5 : arm.stop;
}

/** Streets busy enough with people for a crossing halfway along. */
const CROSSED = [
  'Commercial Road', 'Commercial Street', 'Upper Dock Street', 'Bridge Street', 'Chepstow Road', 'Caerleon Road', 'Stow Hill', 'Cardiff Road', 'Kingsway', 'Corporation Road',
  'High Street', 'Clytha Park Road', 'Church Street', 'Malpas Road', 'Queensway',
];
const LEAST_CROSSED = 120;

function addCrossings(ways: readonly Way[]): void {
  for (const way of ways) {
    const { road, start, end, line } = way;
    if (road.class === 'pedestrian' || road.speedLimitMph > 30 || end - start < LEAST_CROSSED) continue;
    if (road.pavement.left < 1.4 || road.pavement.right < 1.4 || !CROSSED.some((name) => road.name.endsWith(name))) continue;
    const kind = road.width > 11 ? 'pelican' : 'zebra';
    const depth = kind === 'zebra' ? 3 : CROSSING_DEPTH;
    // The straightest and flattest place near the middle.
    const middle = (start + end) / 2;
    let best = { from: Infinity, cost: Infinity };
    // Not in the dark under a bridge.
    const under = (from: number): boolean => {
      const at = line.at(from + depth / 2);
      return ways.some((other) => {
        if (other === way) return false;
        const over = other.line.project(at.x, at.z);
        return Math.abs(over.left) < other.half + 14 && over.along > 0 && over.along < other.line.length && other.line.at(over.along).y - at.y > 3;
      });
    };
    for (let from = middle - 25; from < middle + 25; from += 5) {
      const [a, b] = [line.at(from - 12), line.at(from + 12)];
      const grounded = [-15, 0, 15].every((s) => line.supportAt(from + s) === 'ground');
      const cost = Math.abs(from - middle) / 40 + (1 - a.tx * b.tx - a.tz * b.tz) * 60 + Math.abs(b.y - a.y) + (grounded && !under(from) ? 0 : 100);
      if (cost < best.cost) best = { from, cost };
    }
    if (best.cost < 50) way.drops.push({ from: best.from, to: best.from + depth, kind });
  }
}

export interface Layout {
  ways: Way[];
  junctions: Junction[];
  way(id: string): Way;
  junction(id: string): Junction;
}

export interface Profiles {
  lines: readonly { id: string; samples: readonly ProfileSample[] }[];
}

export function layOut(roads: Roads, profiles: Profiles): Layout {
  const samples = new Map(profiles.lines.map((line) => [line.id, line.samples]));
  const nodes = new Map(roads.nodes.map((node) => [node.id, node]));
  const arms = new Map<string, Arm[]>();
  const ways = roads.roads.map((road): Way => {
    const profile = samples.get(road.id);
    const [from, to] = [nodes.get(road.from), nodes.get(road.to)];
    if (!profile || !from || !to) throw new Error(`The road ${road.id} has no profile. Run npm run terrain:build`);
    const line = new Line(profile);
    const way = { road, line, half: road.width / 2, start: 0, end: line.length, drops: [] } as unknown as Way;
    way.arms = [new Arm(way, from, true), new Arm(way, to, false)];
    for (const arm of way.arms) {
      const list = arms.get(arm.node.id);
      if (list) list.push(arm);
      else arms.set(arm.node.id, [arm]);
    }
    return way;
  });
  const junctions = roads.nodes.map((node) => new Junction(node, arms.get(node.id) ?? []));
  for (const way of ways) {
    way.start = way.arms[0].cut;
    way.end = way.line.length - way.arms[1].cut;
  }
  addCrossings(ways);
  const byId = new Map(ways.map((way) => [way.road.id, way]));
  const byNode = new Map(junctions.map((junction) => [junction.node.id, junction]));
  const known = <T>(map: Map<string, T>, id: string): T => {
    const found = map.get(id);
    if (!found) throw new Error(`There is no road or junction called ${id}`);
    return found;
  };
  return { ways, junctions, way: (id) => known(byId, id), junction: (id) => known(byNode, id) };
}

export { ease, clamp, RANK };
