/** Gives every road and railway a height along its length that a vehicle can drive. */
import { contains, roadPoints, segments, water } from '../map/geometry.ts';
import type { MapData, Point, Road } from '../map/types.ts';
import { mainPair } from '../../src/world/roads/layout.ts';
import { HIGH_WATER } from '../../src/world/terrain/format.ts';

/** What carries the line: the terrain itself, or a structure that others build. */
export type Support = 'ground' | 'bridge' | 'tunnel';

export interface Profile {
  id: string;
  kind: 'road' | 'rail';
  /** Half the width that has to be flat, with pavements. */
  halfWidth: number;
  samples: { x: number; z: number; y: number; support: Support }[];
}

const SPACING = 5;
/** Space under a bridge plus the thickness of its deck. */
const ROAD_CLEARANCE = 6.2;
const RAIL_CLEARANCE = 6.8;
const TUNNEL_COVER = 11;
const RIVER_CLEARANCE = 4;
/** Room beside the lower road for the bank that carries the upper one to slope down. */
const ABUTMENT = 9;
/** How far from a junction its roads still have to fit each other, and the slope allowed between them. Slip roads run alongside. */
const JUNCTION = { reach: 95, gap: 4, grade: 0.06, alongside: 0.025 };
/** Side roads are nearly level where they meet a bigger one, and so is every road at a roundabout. */
const APPROACH = { grade: 0.04, side: 20, roundabout: 38 };

/** Steepest slope, and the radius in metres of the tightest hump or dip. */
const LIMITS: Readonly<Record<Road['class'] | 'rail', { grade: number; radius: number }>> = {
  motorway: { grade: 0.045, radius: 2000 },
  trunk: { grade: 0.06, radius: 700 },
  primary: { grade: 0.07, radius: 450 },
  secondary: { grade: 0.12, radius: 250 },
  residential: { grade: 0.13, radius: 180 },
  service: { grade: 0.13, radius: 180 },
  pedestrian: { grade: 0.1, radius: 180 },
  rail: { grade: 0.025, radius: 3000 },
};

interface Line {
  id: string;
  kind: 'road' | 'rail';
  points: Point[];
  halfWidth: number;
  limits: { grade: number; radius: number };
  from?: string;
  to?: string;
  level: number;
  /** Whether the line is in a tunnel halfway between these two of its points. */
  tunnel: (segment: number) => boolean;
  road?: Road;
}

interface Break {
  segment: number;
  t: number;
}

interface Meeting {
  upper: Line;
  lower: Line;
  onUpper: Break;
  onLower: Break;
  /** Sine of the angle between them. */
  sine: number;
}

function toLines({ roads, rail }: MapData): Line[] {
  const lines = roads.roads.map((road): Line => ({
    id: road.id,
    kind: 'road',
    points: roadPoints(road, roads) ?? [],
    halfWidth: road.width / 2 + Math.max(road.pavement.left, road.pavement.right) + 1.5,
    limits: LIMITS[road.class],
    from: road.from,
    to: road.to,
    level: road.level ?? 0,
    tunnel: () => road.tunnel === true,
    road,
  }));
  for (const { id, points, tracks, tunnels } of rail.lines) {
    const index = (end: Point): number => points.findIndex(([x, z]) => x === end[0] && z === end[1]);
    lines.push({
      id,
      kind: 'rail',
      points: [...points],
      halfWidth: tracks * 2 + 2,
      limits: LIMITS.rail,
      level: 0,
      tunnel: (segment) => (tunnels ?? []).some(({ from, to }) => segment >= index(from) && segment < index(to)),
    });
  }
  return lines;
}

function findMeetings(lines: readonly Line[]): Meeting[] {
  const meetings: Meeting[] = [];
  lines.forEach((a, i) => {
    for (const b of lines.slice(i + 1)) {
      const nodes = [a.from, a.to].filter((node) => node !== undefined);
      if (nodes.some((node) => node === b.from || node === b.to)) continue;
      segments(a.points).forEach(([p, q], onA) => {
        segments(b.points).forEach(([r, s], onB) => {
          const ax = q[0] - p[0];
          const az = q[1] - p[1];
          const bx = s[0] - r[0];
          const bz = s[1] - r[1];
          const turn = ax * bz - az * bx;
          if (turn === 0) return;
          const t = ((r[0] - p[0]) * bz - (r[1] - p[1]) * bx) / turn;
          const u = ((r[0] - p[0]) * az - (r[1] - p[1]) * ax) / turn;
          if (t < 0 || t > 1 || u < 0 || u > 1) return;
          const first = { segment: onA, t };
          const second = { segment: onB, t: u };
          const road = a.road ?? b.road;
          const aOnTop = a.kind === b.kind ? a.level > b.level : (road?.rail === 'over') === (a.kind === 'road');
          const sine = Math.abs(turn) / (Math.hypot(ax, az) * Math.hypot(bx, bz));
          meetings.push(
            aOnTop
              ? { upper: a, lower: b, onUpper: first, onLower: second, sine }
              : { upper: b, lower: a, onUpper: second, onLower: first, sine },
          );
        });
      });
    }
  });
  return meetings;
}

/** All heights in one flat list, so that roads share the sample at a junction. */
class Solver {
  readonly x: number[] = [];
  readonly z: number[] = [];
  readonly y: number[] = [];
  readonly target: number[] = [];
  readonly floor: number[] = [];
  readonly #steps: { a: number; b: number; rise: number }[] = [];
  readonly #levels: { a: number; b: number; rise: number }[] = [];
  readonly #bends: { a: number; b: number; c: number; toA: number; toC: number; limit: number }[] = [];
  readonly #gaps: { upper: number; lower: number; gap: number }[] = [];

  add(x: number, z: number, target: number): number {
    this.x.push(x);
    this.z.push(z);
    this.y.push(target);
    this.target.push(target);
    return this.floor.push(-Infinity) - 1;
  }

  #distance(a: number, b: number): number {
    return Math.max(0.01, Math.hypot((this.x[a] ?? 0) - (this.x[b] ?? 0), (this.z[a] ?? 0) - (this.z[b] ?? 0)));
  }

  step(a: number, b: number, grade: number): void {
    this.#steps.push({ a, b, rise: grade * this.#distance(a, b) });
  }

  /** A sample with no ground below it is kept straight, so that bridges do not ripple. */
  bend(a: number, b: number, c: number, radius: number): void {
    const toA = this.#distance(a, b);
    const toC = this.#distance(b, c);
    this.#bends.push({ a, b, c, toA, toC, limit: Number.isNaN(this.target[b]) ? 0 : (toA * toC) / (2 * radius) });
  }

  /** Two samples of different roads that share a junction's surface. */
  level(a: number, b: number, grade: number): void {
    this.#levels.push({ a, b, rise: grade * this.#distance(a, b) });
  }

  gap(upper: number, lower: number, gap: number): void {
    this.#gaps.push({ upper, lower, gap });
  }

  /** Pulls towards the ground while keeping the rules, then only keeps the rules. */
  run(rounds: number): void {
    const steps = [...this.#steps, ...this.#levels];
    for (let round = 0; round < rounds * 1.5; round++) {
      if (round < rounds) {
        const pull = 0.03 * (1 - round / rounds);
        for (let i = 0; i < this.y.length; i++) {
          const target = this.target[i] ?? NaN;
          if (!Number.isNaN(target)) this.#move(i, pull * (target - this.#at(i)));
        }
      }
      for (const { a, b, c, toA, toC, limit } of this.#bends) {
        const straight = (this.#at(a) * toC + this.#at(c) * toA) / (toA + toC);
        const off = this.#at(b) - straight;
        const excess = off - Math.min(limit, Math.max(-limit, off));
        this.#move(b, -0.5 * excess);
        this.#move(a, (0.5 * excess * toC) / (toA + toC));
        this.#move(c, (0.5 * excess * toA) / (toA + toC));
      }
      for (const { a, b, rise } of steps) {
        const change = this.#at(b) - this.#at(a);
        const excess = change - Math.min(rise, Math.max(-rise, change));
        this.#move(a, excess / 2);
        this.#move(b, -excess / 2);
      }
      for (const { upper, lower, gap } of this.#gaps) {
        const missing = gap - (this.#at(upper) - this.#at(lower));
        if (missing <= 0) continue;
        this.#move(upper, missing / 2);
        this.#move(lower, -missing / 2);
      }
      for (let i = 0; i < this.y.length; i++) this.y[i] = Math.max(this.#at(i), this.floor[i] ?? -Infinity);
    }
  }

  /** The worst breach of each rule: slope as a fraction, and metres of missing clearance. */
  worst(): { grade: number; clearance: number } {
    let grade = 0;
    let clearance = 0;
    for (const { a, b, rise } of this.#steps) {
      grade = Math.max(grade, (Math.abs(this.#at(b) - this.#at(a)) - rise) / this.#distance(a, b));
    }
    for (const { upper, lower, gap } of this.#gaps) {
      clearance = Math.max(clearance, gap - (this.#at(upper) - this.#at(lower)));
    }
    return { grade, clearance };
  }

  #at(i: number): number {
    return this.y[i] ?? 0;
  }

  #move(i: number, by: number): void {
    this.y[i] = this.#at(i) + by;
  }
}

/** The end of one line at a junction: its last sample and the one before. */
interface Arm {
  next: number;
  dx: number;
  dz: number;
  radius: number;
}

export function solveProfiles(
  map: MapData,
  ground: (x: number, z: number) => number,
  minimum: number,
  /** Whether a place is over the river, or on the part of its bank that is carved away. */
  overRiver: (x: number, z: number) => boolean,
): { profiles: Profile[]; worst: { grade: number; clearance: number } } {
  const lines = toLines(map);
  const meetings = findMeetings(lines);
  const river = water(map.river);
  const solver = new Solver();
  const nodes = new Map<string, number>();
  const arms = new Map<string, Arm[]>();
  for (const { id, x, z } of map.roads.nodes) {
    const index = solver.add(x, z, ground(x, z));
    solver.floor[index] = minimum;
    nodes.set(id, index);
  }

  const placed = lines.map((line) => {
    const breaks = meetings.flatMap(({ upper, lower, onUpper, onLower }) => [
      ...(upper === line ? [onUpper] : []),
      ...(lower === line ? [onLower] : []),
    ]);
    const samples: { index: number; segment: number; t: number; along: number }[] = [];
    let along = 0;
    segments(line.points).forEach(([p, q], segment) => {
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const steps = Math.max(1, Math.round(length / SPACING));
      const crossings = breaks.filter((b) => b.segment === segment && b.t > 0 && b.t < 1).map(({ t }) => t);
      // Samples very close together would turn a rounding error into a steep slope.
      const stops = Array.from({ length: steps }, (_, i) => i / steps)
        .filter((stop) => stop === 0 || crossings.every((t) => Math.abs(t - stop) * length > SPACING / 2))
        .concat(crossings);
      if (segment === line.points.length - 2) stops.push(1);
      for (const t of stops.sort((a, b) => a - b)) {
        const x = p[0] + t * (q[0] - p[0]);
        const z = p[1] + t * (q[1] - p[1]);
        const node =
          segment === 0 && t === 0 ? line.from : segment === line.points.length - 2 && t === 1 ? line.to : undefined;
        const free = contains(river, [x, z]) || line.tunnel(segment);
        const index = nodes.get(node ?? '') ?? solver.add(x, z, free ? NaN : ground(x, z));
        if (Number.isNaN(solver.y[index])) solver.y[index] = ground(x, z);
        solver.floor[index] = contains(river, [x, z]) ? HIGH_WATER + RIVER_CLEARANCE : minimum;
        samples.push({ index, segment, t, along: along + t * length });
      }
      along += length;
    });
    samples.forEach(({ index }, i) => {
      const before = samples[i - 1];
      const after = samples[i + 1];
      if (after) solver.step(index, after.index, line.limits.grade);
      if (before && after) solver.bend(before.index, index, after.index, line.limits.radius);
    });
    for (const [node, end, next] of [
      [line.from, samples[0], samples[1]],
      [line.to, samples.at(-1), samples.at(-2)],
    ] as const) {
      if (node === undefined || !end || !next) continue;
      const dx = (solver.x[next.index] ?? 0) - (solver.x[end.index] ?? 0);
      const dz = (solver.z[next.index] ?? 0) - (solver.z[end.index] ?? 0);
      const length = Math.hypot(dx, dz);
      const arm = { next: next.index, dx: dx / length, dz: dz / length, radius: line.limits.radius };
      arms.set(node, [...(arms.get(node) ?? []), arm]);
    }
    return { line, samples };
  });

  // A road that carries straight on through a junction must not kink there.
  for (const [node, all] of arms) {
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const index = nodes.get(node);
        if (index !== undefined && a.dx * b.dx + a.dz * b.dz < -0.8) {
          solver.bend(a.next, index, b.next, Math.min(a.radius, b.radius) / 2);
        }
      }
    });
  }

  for (const { id, junction } of map.roads.nodes) {
    const ends = placed.flatMap(({ line, samples }) => {
      if (!line.road) return [];
      const { road } = line;
      return [...(line.from === id ? [samples] : []), ...(line.to === id ? [samples.toReversed()] : [])].flatMap((from) => {
        const [first, next] = from;
        if (!first || !next) return [];
        const angle = Math.atan2((solver.z[next.index] ?? 0) - (solver.z[first.index] ?? 0), (solver.x[next.index] ?? 0) - (solver.x[first.index] ?? 0));
        return [{ road, angle, samples: from, start: first.along }];
      });
    });
    const round = /roundabout/.test(junction);
    if (junction === 'grade-separated' || ends.length < 3) continue;
    const main = round ? [] : mainPair(ends);
    for (const end of ends) {
      if (main.includes(end)) continue;
      end.samples.forEach(({ index, along }, i) => {
        const before = end.samples[i - 1];
        if (before && Math.abs(along - end.start) <= (round ? APPROACH.roundabout : APPROACH.side)) solver.step(before.index, index, APPROACH.grade);
      });
    }
  }

  // Two roads that leave a junction side by side must not be at different heights there.
  for (const node of nodes.keys()) {
    const sides = placed.flatMap(({ line, samples }) => {
      const width = (line.road?.width ?? 0) / 2;
      const fast = line.road?.class === 'motorway';
      return [...(line.from === node ? [{ width, fast, samples }] : []), ...(line.to === node ? [{ width, fast, samples: samples.toReversed() }] : [])];
    });
    sides.forEach((a, i) => {
      for (const [j, b] of sides.entries()) {
        if (j === i) continue;
        const start = a.samples[0]?.along ?? 0;
        for (const { index, along } of a.samples.slice(1)) {
          if (Math.abs(along - start) > JUNCTION.reach) break;
          const away = (other: number): number => Math.hypot((solver.x[index] ?? 0) - (solver.x[other] ?? 0), (solver.z[index] ?? 0) - (solver.z[other] ?? 0));
          const near = b.samples.reduce((best, sample) => (away(sample.index) < away(best.index) ? sample : best));
          if (near === b.samples[0] || away(near.index) > a.width + b.width + JUNCTION.gap) continue;
          const slip = (a.fast || b.fast) && a.fast !== b.fast;
          solver.level(index, near.index, slip ? JUNCTION.alongside : JUNCTION.grade);
        }
      }
    });
  }

  const find = (line: Line, at: Break): { index: number; along: number } | undefined =>
    placed
      .find((p) => p.line === line)
      ?.samples.find(({ segment, t }) => segment === at.segment && Math.abs(t - at.t) < 1e-9);
  const spans: { line: Line; along: number; half: number }[] = [];
  for (const { upper, lower, onUpper, onLower, sine } of meetings) {
    const top = find(upper, onUpper);
    const bottom = find(lower, onLower);
    if (!top || !bottom) continue;
    const clearance = lower.kind === 'rail' ? RAIL_CLEARANCE : ROAD_CLEARANCE;
    const buried = lower.tunnel(onLower.segment);
    solver.gap(top.index, bottom.index, buried ? TUNNEL_COVER : clearance);
    if (!buried) spans.push({ line: upper, along: top.along, half: (lower.halfWidth + ABUTMENT) / Math.max(sine, 0.3) });
  }
  solver.run(12000);

  // The rules leave a sharp crest where a road climbs over another. Round it off, at the cost of a few centimetres.
  for (const { line, samples } of placed) {
    if (line.kind !== 'road') continue;
    for (let pass = 0; pass < (line.limits.radius > 300 ? 10 : 7); pass++) {
      const heights = samples.map(({ index }) => solver.y[index] ?? 0);
      samples.forEach(({ index }, i) => {
        const [before, after] = [samples[i - 1], samples[i + 1]];
        if (!before || !after) return;
        const share = (samples[i] ?? before).along - before.along;
        const straight = (heights[i - 1] ?? 0) + (((heights[i + 1] ?? 0) - (heights[i - 1] ?? 0)) * share) / (after.along - before.along);
        solver.y[index] = Math.max(solver.floor[index] ?? -Infinity, ((heights[i] ?? 0) + straight) / 2);
      });
    }
  }

  const profiles = placed.map(({ line, samples }): Profile => ({
    id: line.id,
    kind: line.kind,
    halfWidth: line.halfWidth,
    samples: samples.map(({ index, segment, along }): Profile['samples'][number] => {
      const x = solver.x[index] ?? 0;
      const z = solver.z[index] ?? 0;
      const bridge =
        overRiver(x, z) ||
        spans.some((span) => span.line === line && Math.abs(span.along - along) < span.half);
      const support = bridge ? 'bridge' : line.tunnel(segment) ? 'tunnel' : 'ground';
      return { x, z, y: solver.y[index] ?? 0, support };
    }),
  }));
  return { profiles, worst: solver.worst() };
}
