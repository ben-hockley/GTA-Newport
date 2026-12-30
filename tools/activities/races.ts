/**
 * node tools/activities/races.ts
 *
 * Lays the line of every race over the lanes of the traffic, into `data/activities/races.json`. Run it again when roads
 * move, and then the tests, which drive every race.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Roads, Route } from '../../src/ai/police/roads.ts';
import { Network } from '../../src/ai/traffic/network.ts';
import { ROOT } from '../assets/manifest.ts';
import type { LaneFile } from '../roads/types.ts';

interface Plan {
  readonly id: string;
  readonly name: string;
  /** Shown before the start. */
  readonly about: string;
  readonly kind: 'race' | 'trial';
  /** 0 goes from one place to another. */
  readonly laps: number;
  /** Roads in the order in which the race passes them. Its line runs from the middle of the first to that of the last. */
  readonly roads?: readonly string[];
  /** Roads on which it keeps to the inner lane. */
  readonly inner?: readonly string[];
  /** Or an oval round a middle: `half` is half of a straight, `radius` that of the bends, and `bend` the height of the banks in them. */
  readonly oval?: { readonly x: number; readonly z: number; readonly y: number; readonly bend: number; readonly half: number; readonly radius: number; readonly along: 'x' | 'z' };
  /** What the others drive, the best driver first. */
  readonly rivals: readonly string[];
  /** Seconds for gold, silver and bronze. Time trials only. */
  readonly medals?: readonly [number, number, number];
  /** Pounds for the first three places or medals. */
  readonly prizes: readonly [number, number, number];
}

const PLANS = JSON.parse(readFileSync(path.join(ROOT, 'data/activities/race-plans.json'), 'utf8')) as readonly Plan[];
/** Metres between the middles of two lanes. */
const LANE = 3.6;
type Point = readonly [x: number, y: number, z: number];

const lanes = JSON.parse(readFileSync(path.join(ROOT, 'data/generated/nav/lanes.json'), 'utf8')) as LaneFile;
const map = JSON.parse(readFileSync(path.join(ROOT, 'data/map/roads.json'), 'utf8')) as { roads: { id: string; centralReserve?: number }[] };
const roads = new Roads(new Network(lanes, new Set(map.roads.filter(({ centralReserve = 0 }) => centralReserve > 0).map(({ id }) => id))));

interface Goal { readonly x: number; readonly y: number; readonly z: number; readonly fx: number; readonly fz: number }

/** The middle of a road, on a lane in each of its directions. */
function middlesOf(id: string): Goal[] {
  const ways = new Map<string, Goal>();
  for (const { id: lane, use, points } of lanes.lanes) {
    // Such as "m4-1/f0", where f is forwards.
    const way = /^(.*)\/([a-z]+)\d*/.exec(lane);
    const [a, b] = [points[Math.floor(points.length / 2) - 1], points[Math.floor(points.length / 2)]];
    if (way?.[1] !== id || use !== 'car' || !a || !b || ways.has(way[2] ?? '')) continue;
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    ways.set(way[2] ?? '', { x: b[0], y: b[1], z: b[2], fx: (b[0] - a[0]) / long, fz: (b[2] - a[2]) / long });
  }
  if (ways.size === 0) throw new Error(`There is no road ${id}`);
  return [...ways.values()];
}

const lengthOf = (line: readonly Point[]): number => line.reduce((sum, [x, , z], i) => sum + Math.hypot(x - (line[i - 1]?.[0] ?? x), z - (line[i - 1]?.[2] ?? z)), 0);

/** The shortest way over the roads, whichever way round each of them is driven. */
function overRoads(ids: readonly string[], closed: boolean): Point[] {
  const ways = middlesOf(ids[0] ?? '').map((first) => {
    const line: Point[] = [];
    let at = first;
    for (const goals of [...ids.slice(1).map(middlesOf), ...(closed ? [[first]] : [])]) {
      let [best, least] = [undefined as { goal: Goal; line: Point[] } | undefined, Infinity];
      for (const goal of goals) {
        const route = new Route();
        if (!roads.plan(at, at.fx, at.fz, goal, route)) continue;
        const points = route.points.slice(0, route.count).map(({ x, y, z }): Point => [x, y, z]);
        // The lane beside is as near to the goal as the right one.
        const [a, b] = [points.at(-2), points.at(-1)];
        const against = a && b && (b[0] - a[0]) * goal.fx + (b[2] - a[2]) * goal.fz < 0;
        const long = lengthOf(points) + (against ? 1000 : 0);
        if (long < least) [best, least] = [{ goal, line: points }, long];
      }
      if (!best) return undefined;
      line.push(...best.line);
      const [a, b] = [line.at(-2), line.at(-1)];
      if (!a || !b) return undefined;
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      at = { x: b[0], y: b[1], z: b[2], fx: (b[0] - a[0]) / long, fz: (b[2] - a[2]) / long };
    }
    const [begin] = line;
    if (closed && begin) line.push(begin);
    return line;
  });
  const [line] = ways.filter((way) => way !== undefined).sort((a, b) => lengthOf(a) - lengthOf(b));
  if (!line) throw new Error(`No way over ${ids.join(', ')}`);
  return line;
}

function round({ x, y, bend, z, half, radius, along }: NonNullable<Plan['oval']>): Point[] {
  const line: Point[] = [];
  for (let i = 0; i <= 64; i++) {
    // Down one straight, round the bend and back up the other, turning left as cyclists do.
    const turn = (i / 64) * 2 * Math.PI;
    const [a, b] = [-Math.sin(turn) * radius, Math.cos(turn) * radius];
    const end = i % 32 === 0 ? 0 : -Math.sign(Math.sin(turn));
    // The boards are higher in the bends.
    const high = y + (bend - y) * Math.min(1, 3 * Math.abs(Math.sin(turn)));
    const push = (shift: number): void => { line.push(along === 'x' ? [x + a + shift * half, high, z + b] : [x + b, high, z - a - shift * half]); };
    if (end === 0) for (const shift of i === 32 ? [-1, 1] : i === 0 ? [0, -1] : [1, 0]) push(shift);
    else push(end);
  }
  return line;
}

/** From the outer lane of these roads to the one beside it, over some 40 m. */
function toInner(line: readonly Point[], ids: readonly string[]): Point[] {
  const outer = lanes.lanes.filter(({ id, use }) => use === 'car' && ids.some((road) => id === `${road}/f0` || id === `${road}/b0`)).flatMap(({ points }) => points);
  const on = line.map(([x, , z]) => (outer.some(([ox, , oz]) => Math.hypot(ox - x, oz - z) < 22) ? 1 : 0) as number);
  const reach = 8;
  return line.map(([x, y, z], i) => {
    const near = on.slice(Math.max(0, i - reach), i + reach + 1);
    const aside = (LANE * near.reduce((sum, each) => sum + each, 0)) / near.length;
    const [a, b] = [line[Math.max(0, i - 1)] ?? [x, y, z], line[Math.min(line.length - 1, i + 1)] ?? [x, y, z]];
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [x - ((b[2] - a[2]) / long) * aside, y, z + ((b[0] - a[0]) / long) * aside];
  });
}

/** Leaves out points that lie nearly on the line between those that stay (Douglas and Peucker). */
function simplify(line: readonly Point[]): Point[] {
  const [first, last] = [line[0], line.at(-1)];
  if (!first || !last || line.length < 3) return [...line];
  const way = [last[0] - first[0], last[1] - first[1], last[2] - first[2]] as const;
  const square = way[0] ** 2 + way[1] ** 2 + way[2] ** 2 || 1;
  let [far, at] = [0.12, 0];
  line.forEach((point, i) => {
    const [dx, dy, dz] = [point[0] - first[0], point[1] - first[1], point[2] - first[2]];
    const share = Math.min(1, Math.max(0, (dx * way[0] + dy * way[1] + dz * way[2]) / square));
    const off = Math.hypot(dx - way[0] * share, dy - way[1] * share, dz - way[2] * share);
    if (off > far) [far, at] = [off, i];
  });
  if (at === 0) return [first, last];
  return [...simplify(line.slice(0, at + 1)).slice(0, -1), ...simplify(line.slice(at))];
}

const lines = PLANS.map(({ roads: ids, oval, inner = [], ...race }) => {
  const line = ids ? toInner(overRoads(ids, race.laps > 0), inner) : oval ? round(oval) : [];
  const metres = line.reduce((sum, point, i) => sum + Math.hypot(point[0] - (line[i - 1] ?? point)[0], point[2] - (line[i - 1] ?? point)[2]), 0);
  let turns = 0;
  for (let i = 2; i < line.length; i++) {
    const [a, b, c] = [line[i - 2], line[i - 1], line[i]];
    if (a && b && c && (b[0] - a[0]) * (c[0] - b[0]) + (b[2] - a[2]) * (c[2] - b[2]) < 0) turns++;
  }
  const short = simplify(line).map((point) => point.map((value) => Math.round(value * 100) / 100));
  console.log(`${race.id}: ${metres.toFixed(0)} m, ${String(short.length)} points, ${String(turns)} sharp turns, heights ${Math.min(...line.map(([, y]) => y)).toFixed(0)} to ${Math.max(...line.map(([, y]) => y)).toFixed(0)}`);
  return JSON.stringify({ ...race, line: short });
});
writeFileSync(path.join(ROOT, 'data/activities/races.json'), `[\n${lines.join(',\n')}\n]\n`);
