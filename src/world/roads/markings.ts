/**
 * Paints the roads the way the Traffic Signs Manual, chapter 5, does: lines, stop and give-way lines,
 * crossings, arrows, words, bus lanes, box junctions and yellow lines.
 */
import { contains } from '../../../tools/map/geometry.ts';
import type { Point, Road } from '../../../tools/map/types.ts';
import type { Place } from '../../../tools/roads/types.ts';
import { stations } from './strips.ts';
import { BAY, laneAt, type LaneStrip, lanesOf, type ParkingStrip } from './lanes.ts';
import { type Arm, type Drop, gapBetween, type Junction, type Layout, type Way, wayHeight } from './layout.ts';
import { strokes } from './letters.ts';
import { lay, type On, PAINT, Paint, type Style, unit } from './paint.ts';
import { seeded } from './random.ts';
import type { Surface } from './surface.ts';

const WHITE = [0.56, 0.55, 0.51] as const;
const YELLOW = [0.52, 0.33, 0.035] as const;
const STUD = [0.42, 0.42, 0.4] as const;
/** From the kerb's face to the first yellow line. */
const KERB_LINE = 0.25;
/** Marks of a zigzag, and the length of each with its gap. */
const ZIGZAGS = 7;
const ZIGZAG = 2.15;
/** From a zebra to its give-way line, or a pelican to its stop line. */
const HOLD = { zebra: 1.1, pelican: 1.9 } as const;

type Range = readonly [from: number, to: number];

/** What is left of a stretch once others are taken out of it. */
export function without(from: number, to: number, out: readonly Range[]): Range[] {
  const left: Range[] = [];
  let at = from;
  for (const [a, b] of out.toSorted((p, q) => p[0] - q[0])) {
    if (a > at) left.push([at, Math.min(a, to)]);
    at = Math.max(at, b);
  }
  if (to > at) left.push([at, to]);
  return left.filter(([a, b]) => b - a > 0.05);
}

const fast = (road: Road): boolean => road.speedLimitMph > 40;
const twoWay = (road: Road): boolean => !road.oneWay && road.centralReserve === undefined;
const hasYellow = (road: Road): boolean => road.speedLimitMph <= 40 && road.class !== 'pedestrian' && road.class !== 'service' && (road.pavement.left > 0 || road.pavement.right > 0);

/** The stretch of a drop with zigzags, stop lines and nothing else. */
const controlled = ({ from, to, kind }: Drop): Range => {
  const reach = kind ? HOLD[kind] + ZIGZAGS * ZIGZAG + 0.4 : 0.5;
  return [from - reach, to + reach];
};

export class Painter {
  readonly paint: Paint;
  readonly #layout: Layout;
  readonly #parking: readonly ParkingStrip[];
  readonly #surface: Surface;

  constructor(paint: Paint, layout: Layout, parking: readonly ParkingStrip[], surface: Surface) {
    this.paint = paint;
    this.#layout = layout;
    this.#parking = parking;
    this.#surface = surface;
  }

  run(): void {
    for (const way of this.#layout.ways) if (way.road.class !== 'pedestrian') this.#way(way);
    for (const junction of this.#layout.junctions) this.#junction(junction);
  }

  /** Coordinates along a road and to the left of its line. */
  onWay(way: Way): On {
    return (along, left): Place => {
      const { x, z, tx, tz } = way.line.at(along);
      return lay(this.#surface, x + tz * left, z - tx * left, wayHeight(way, along, left));
    };
  }

  /** Coordinates from a junction outwards, and clockwise of the road's middle. */
  onArm(arm: Arm): On {
    const on = this.onWay(arm.way);
    return (s, e) => on(arm.along(s), arm.left(e));
  }

  onMap(junction: Junction): On {
    return (x, z) => lay(this.#surface, x, z, junction.height(x, z));
  }

  /** As a driver sees it: to the right of a line, and ahead of a place. */
  #ahead(way: Way, forward: boolean, along: number, left: number): On {
    const on = this.onWay(way);
    return forward ? (right, up) => on(along + up, left - right) : (right, up) => on(along - up, left + right);
  }

  #style(way: Way, colour: Style['colour'] = WHITE, extra = 0): Style {
    // Busy roads are repainted more often, but also wear faster.
    const luck = seeded(`paint ${way.road.id}`)();
    return { colour, kind: PAINT, wear: Math.min(1, 0.2 + luck * 0.5 + extra) };
  }

  /** A solid or broken line along a road. */
  #line(way: Way, cuts: readonly number[], [from, to]: Range, left: (along: number) => number, width: number, style: Style, [mark, gap]: readonly [number, number] = [Infinity, 0]): void {
    const on = this.onWay(way);
    for (let start = from; start < to - 0.2; start += mark + gap) {
      const end = Math.min(to, start + mark);
      const inside = cuts.filter((s) => s > start + 0.05 && s < end - 0.05);
      // Where the line itself swings from side to side it needs more points than the road.
      const points: Point[] = [];
      for (const s of [start, ...inside, end]) {
        const last = points.at(-1);
        if (last && Math.abs(left(s) - left(last[0])) + Math.abs(left((s + last[0]) / 2) - left(last[0])) > 0.02) {
          for (let extra = last[0] + 2; extra < s - 1; extra += 2) points.push([extra, left(extra)]);
        }
        points.push([s, left(s)]);
      }
      this.paint.ribbon(points, width, on, style);
      if (mark === Infinity) return;
    }
  }

  #way(way: Way): void {
    const { road, half, line } = way;
    const cuts = stations(way);
    const strips = lanesOf(road);
    const [a, b] = way.arms;
    const reach = (arm: Arm): number => (arm.node.junction === 'end' ? 0 : arm.control === 'none' ? arm.cut : arm.stop);
    const [from, to] = [reach(a), line.length - reach(b)];
    if (to - from < 4) return;
    const style = this.#style(way);
    const zones = way.drops.map(controlled);
    const ahead = strips.filter(({ forward }) => forward);
    const back = strips.filter(({ forward }) => !forward);
    const [inner, facing] = [ahead.at(-1), back.at(-1)];
    const at = (strip: LaneStrip, along: number): { left: number; width: number } => laneAt(way, strip, along, this.#parking);
    const parked = this.#parking.filter((strip) => strip.way === way);

    // The middle of a two-way road.
    if (twoWay(road) && inner && facing && road.width >= 5.4) {
      const middle = (along: number): number => {
        const [p, q] = [at(inner, along), at(facing, along)];
        return (p.left - p.width / 2 + q.left + q.width / 2) / 2;
      };
      const quiet = road.class === 'residential' || road.class === 'service';
      const near = fast(road) ? 60 : quiet ? 14 : 32;
      const [warnA, warnB] = [a, b].map((arm) => (arm.control === 'none' ? 0 : near));
      const first = from + (a.splitter ? a.splitter.to - a.stop + 1.6 : 0);
      const last = to - (b.splitter ? b.splitter.to - b.stop + 1.6 : 0);
      const edges = [Math.min(first + (warnA ?? 0), last), Math.max(last - (warnB ?? 0), first)] as const;
      const usual = fast(road) ? ([3, 6] as const) : ([2, 4] as const);
      const warning = fast(road) ? ([6, 3] as const) : ([4, 2] as const);
      for (const range of without(first, edges[0], zones)) this.#line(way, cuts, range, middle, 0.1, style, warning);
      if (edges[1] > edges[0]) {
        for (const range of without(edges[1], last, zones)) this.#line(way, cuts, range, middle, 0.1, style, warning);
        if (!quiet) for (const range of without(edges[0], edges[1], zones)) this.#line(way, cuts, range, middle, 0.1, style, usual);
      }
      for (const drop of way.drops) this.#zigzag(way, drop, middle, style);
    }

    // Between lanes that go the same way.
    for (const lanes of [ahead, back]) {
      lanes.slice(0, -1).forEach((strip) => {
        const edge = (along: number): number => {
          const { left, width } = at(strip, along);
          return strip.forward ? left - width / 2 : left + width / 2;
        };
        if (strip.bus) {
          // Broken at both ends, where other traffic may cross it.
          for (const range of without(from + 12, to - 12, zones)) this.#line(way, cuts, range, edge, 0.25, style);
          for (const range of [[from, from + 11.5], [to - 11.5, to]] as const) this.#line(way, cuts, range, edge, 0.1, style, [1, 1]);
        } else {
          const pattern = road.class === 'motorway' || fast(road) ? ([2, 7] as const) : ([1, 5] as const);
          for (const range of without(from + (a.control === 'none' ? 0 : 3), to - (b.control === 'none' ? 0 : 3), zones)) this.#line(way, cuts, range, edge, 0.1, style, pattern);
        }
      });
    }

    this.#edges(way, cuts, strips, style);
    this.#yellow(way, cuts, zones, parked);

    for (const { side, from: start, to: end } of parked) {
      const pale = { ...style, wear: Math.min(1, style.wear + 0.15) };
      const out = side * (half - BAY.width);
      this.#line(way, cuts, [start, end], () => out, 0.08, pale, [1, 0.6]);
      for (const s of [start, end]) this.paint.ribbon([[s, side * (half - 0.05)], [s, out]], 0.08, this.onWay(way), pale);
    }
    way.drops.forEach((drop) => { this.#crossing(way, drop, style); });
    for (const arm of way.arms) this.#end(arm, strips, style);
    this.#words(way, strips, [from, to], zones);
  }

  /** Solid lines at the edges of fast roads. */
  #edges(way: Way, cuts: readonly number[], strips: readonly LaneStrip[], style: Style): void {
    const { road, half, line } = way;
    if (road.class !== 'motorway' && road.class !== 'trunk' && !fast(road)) return;
    const [a, b] = way.arms.map((arm) => (arm.node.junction === 'end' ? 0 : arm.cut));
    const range = [a ?? 0, line.length - (b ?? 0)] as const;
    for (const left of edgeLines(road, strips, half)) this.#line(way, cuts, range, () => left, 0.15, style);
  }

  #yellow(way: Way, cuts: readonly number[], zones: readonly Range[], parked: readonly ParkingStrip[]): void {
    const { road, half, arms } = way;
    if (!hasYellow(road)) return;
    const [from, to] = [Math.max(arms[0].cut, arms[0].stop), way.line.length - Math.max(arms[1].cut, arms[1].stop)];
    const style = this.#style(way, YELLOW, 0.05);
    // Side streets only near the corners.
    const reach = road.class === 'residential' ? 11 : Infinity;
    const ranges = to - from < reach * 2 ? [[from, to] as const] : [[from, from + reach] as const, [to - reach, to] as const];
    for (const side of [1, -1] as const) {
      if ((side === 1 ? road.pavement.left : road.pavement.right) === 0) continue;
      const bays = parked.filter((strip) => strip.side === side).map((strip): Range => [strip.from - 1, strip.to + 1]);
      for (const [start, end] of ranges) {
        for (const range of without(start, end, [...zones, ...bays])) {
          for (const away of [KERB_LINE, KERB_LINE + 0.17]) this.#line(way, cuts, range, () => side * (half - away), 0.075, style);
        }
      }
    }
  }

  #zigzag(way: Way, drop: Drop, left: (along: number) => number, style: Style): void {
    if (!drop.kind) return;
    const on = this.onWay(way);
    const hold = HOLD[drop.kind] + 0.35;
    for (const [start, away] of [[drop.from - hold, -1], [drop.to + hold, 1]] as const) {
      for (let i = 0; i < ZIGZAGS; i++) {
        const [s, t] = [start + away * i * ZIGZAG, start + away * (i * ZIGZAG + 2)];
        const lean = i % 2 ? 0.12 : -0.12;
        this.paint.ribbon([[s, left(s) - lean], [t, left(t) + lean]], 0.1, on, style);
      }
    }
  }

  /** A zebra or pelican halfway along a road. */
  #crossing(way: Way, drop: Drop, style: Style): void {
    const { half, road } = way;
    const on = this.onWay(way);
    const reserve = (road.centralReserve ?? 0) / 2;
    if (!drop.kind) return;
    for (const side of [1, -1]) this.#zigzag(way, drop, () => side * (half - 0.35), style);
    const hold = HOLD[drop.kind];
    // Traffic on the left comes along the line.
    const halves: Range[] = road.oneWay ? [[-half + 0.3, half - 0.3]] : [[reserve + 0.15, half - 0.3], [-half + 0.3, -reserve - 0.15]];
    halves.forEach(([low, high], i) => {
      const s = i === 0 ? drop.from - hold : drop.to + hold;
      if (drop.kind === 'pelican') this.paint.ribbon([[s, low], [s, high]], 0.25, on, style);
      else for (let e = low; e < high - 0.2; e += 0.75) this.paint.ribbon([[s, e], [s, Math.min(high, e + 0.5)]], 0.2, on, style);
    });
    if (drop.kind === 'zebra') this.#bars(on, drop.from, drop.to, half, style);
    this.#studs(on, drop, half, style);
  }

  /** The white bars of a zebra. The road shows between them. */
  #bars(on: On, from: number, to: number, half: number, style: Style): void {
    const count = Math.floor((half * 2) / 0.6) | 1;
    const width = (half * 2) / count;
    const middle = (from + to) / 2;
    for (let i = 1; i < count; i += 2) {
      const e = -half + (i + 0.5) * width;
      this.paint.ribbon([[from, e], [middle, e], [to, e]], width, on, { ...style, wear: style.wear * 0.7 });
    }
  }

  #studs(on: On, { from, to }: Drop, half: number, style: Style): void {
    const count = Math.round((half * 2 - 0.4) / 0.5);
    for (const s of [from - 0.12, to + 0.12]) {
      for (let i = 0; i <= count; i++) {
        const e = -half + 0.2 + ((half * 2 - 0.4) * i) / count;
        this.paint.ribbon([[s - 0.05, e], [s + 0.05, e]], 0.1, on, { ...style, colour: STUD, wear: 0 });
      }
    }
  }

  /** Where a road meets a junction: the line to wait at and what leads up to it. */
  #end(arm: Arm, strips: readonly LaneStrip[], style: Style): void {
    const { way, control, node } = arm;
    const { road, half } = way;
    if (node.junction === 'end' || control === 'none') return;
    const on = this.onArm(arm);
    if (arm.crossing && control === 'signals') this.#studs(on, arm.crossing, half, style);
    const arriving = strips.filter(({ forward }) => forward !== arm.outward);
    if (arriving.length === 0) return;
    const middle = road.oneWay ? -half + 0.3 : arm.splitter ? 0.75 : road.centralReserve === undefined ? 0.12 : road.centralReserve / 2 + 0.3;
    const outside = half - (road.pavement.left + road.pavement.right > 0 ? 0.2 : 0.35);
    const s = arm.stop;
    if (control === 'signals' || control === 'stop') this.paint.ribbon([[s, middle], [s, outside]], control === 'stop' ? 0.4 : 0.3, on, style);
    else {
      // Two rows of dashes, or one at a roundabout.
      const [mark, gap] = control === 'roundabout' ? [1, 0.6] : [0.6, 0.3];
      for (const row of control === 'roundabout' ? [0] : [0, 0.4]) {
        for (let e = middle; e < outside - 0.15; e += mark + gap) this.paint.ribbon([[s + row, e], [s + row, Math.min(outside, e + mark)]], 0.2, on, style);
      }
    }
    const lead = this.#leading(arm, arriving);
    if (control === 'give-way' && arriving.length === 1 && lead) {
      const [near, far, e] = [s + 2.4, s + 6.1, lead(s + 4)];
      this.paint.ribbon([[near, e], [near, e - 0.6], [far, e], [near, e + 0.6], [near, e]], 0.17, on, style);
    }
    if (control === 'stop' && lead) this.#word('STOP', way, !arm.outward, arm.along(s + 2), arm.left(lead(s + 2)), 2.1, 1.6, style);
    this.#arrows(arm, arriving, style);
  }

  /** The middle of the lane nearest the kerb, by distance from the junction. */
  #leading(arm: Arm, arriving: readonly LaneStrip[]): ((s: number) => number) | undefined {
    const [first] = arriving;
    return first && ((s) => arm.left(laneAt(arm.way, first, arm.along(s), this.#parking).left));
  }

  /** Which way each lane goes, where there are several. */
  #arrows(arm: Arm, arriving: readonly LaneStrip[], style: Style): void {
    const { way, node } = arm;
    const cars = arriving.filter(({ bus }) => !bus);
    const junction = this.#layout.junction(node.id);
    if (cars.length < 2 || way.end - way.start < 40) return;
    const turns = new Set(
      junction.arms
        .filter((other) => other !== arm && other.way.road.class !== 'pedestrian' && !(other.way.road.oneWay && !other.outward))
        .map((other) => {
          const off = gapBetween(arm, other) - Math.PI;
          return Math.abs(off) < 0.6 ? 'straight' : off < 0 ? 'left' : 'right';
        }),
    );
    cars.forEach((strip, i) => {
      const goes = [...turns].filter((turn) => (turn === 'left' ? i === 0 : turn === 'right' ? i === cars.length - 1 : i < cars.length - 1 || !turns.has('right') || cars.length === 2 && !turns.has('left')));
      const picked = goes.length > 0 ? goes : ['straight'];
      for (const away of [9, 30]) {
        const s = arm.stop + away;
        if (s + 5 > way.line.length / 2 || (arm.crossing && s < arm.crossing.to + 1)) continue;
        const { left } = laneAt(way, strip, arm.along(s), this.#parking);
        this.#arrow(this.#ahead(way, !arm.outward, arm.along(s + 4), left), picked, style);
      }
    });
  }

  #arrow(on: On, turns: readonly string[], style: Style): void {
    const { paint } = this;
    const straight = turns.includes('straight');
    paint.ribbon([[0, 0], [0, straight ? 2.8 : 1.9]], 0.16, on, style);
    if (straight) paint.polygon([[-0.38, 2.7], [0, 4], [0.38, 2.7]], on, style);
    for (const [name, side] of [['left', -1], ['right', 1]] as const) {
      if (!turns.includes(name)) continue;
      const base = straight ? 0.6 : 1.2;
      paint.ribbon([[0, base], [0, base + 0.7], [side * 0.12, base + 1.25], [side * 0.5, base + 1.6]], 0.16, on, style);
      paint.polygon([[side * 0.36, base + 0.95], [side * 1.05, base + 1.75], [side * 0.36, base + 2.35]], on, style);
    }
  }

  #word(word: string, way: Way, forward: boolean, along: number, left: number, width: number, height: number, style: Style): void {
    const on = this.#ahead(way, forward, along, left);
    for (const line of strokes(word, width, height)) this.paint.ribbon(line, 0.13, on, style);
  }

  #words(way: Way, strips: readonly LaneStrip[], [from, to]: Range, zones: readonly Range[]): void {
    const { road, line } = way;
    const style = this.#style(way, WHITE, 0.08);
    const clear = (a: number, b: number): boolean =>
      !zones.some(([p, q]) => p < Math.max(a, b) && q > Math.min(a, b)) && Math.min(a, b) > from + 3 && Math.max(a, b) < to - 3;
    for (const strip of strips) {
      const way1 = strip.forward ? 1 : -1;
      const start = strip.forward ? from : to;
      if (strip.bus) {
        for (let s = 14; s < to - from - 25; s += 95) {
          const along = start + way1 * s;
          if (!clear(along, along + way1 * 5)) continue;
          // Drivers read the nearest word first.
          this.#word('BUS', way, strip.forward, along, strip.left, 1.7, 1.6, style);
          this.#word('LANE', way, strip.forward, along + way1 * 2.8, strip.left, 2.1, 1.6, style);
        }
      } else if (strip.index === 0 && road.class !== 'motorway' && road.class !== 'service') {
        const height = fast(road) ? 2.8 : 1.6;
        const wide = Math.min(2.2, strip.width - 0.7);
        let last = -Infinity;
        for (let s = 30; s < to - from - 20; s += 10) {
          const along = start + way1 * s;
          const [here, bend] = [line.at(along + way1 * 25), line.at(along + way1 * 60)];
          const turn = Math.acos(Math.min(1, here.tx * bend.tx + here.tz * bend.tz));
          if (turn < (road.speedLimitMph > 20 ? 0.42 : 0.75) || s - last < 220 || !clear(along - way1 * 2, along + way1 * (height * 2 + 3))) continue;
          if (this.#parking.some((parked) => parked.way === way && parked.from < along + 20 && parked.to > along - 20)) continue;
          last = s;
          this.#word('ARAF', way, strip.forward, along, strip.left, wide, height, style);
          this.#word('SLOW', way, strip.forward, along + way1 * (height + 1.2), strip.left, wide, height, style);
        }
      }
    }
  }

  #junction(junction: Junction): void {
    const { node, arms, radius, island } = junction;
    const cars = arms.filter(({ way }) => way.road.class !== 'pedestrian');
    const [first] = cars;
    if (!first) return;
    const style = this.#style(first.way);
    const on = this.onMap(junction);
    if (node.junction === 'roundabout' && radius - island > 8) {
      const r = island + (radius - island) * 0.49;
      const count = Math.floor((r * Math.PI * 2) / 4);
      for (let i = 0; i < count; i++) this.#arc(on, node, r, (i / count) * Math.PI * 2, 1 / r, 0.1, style);
      return;
    }
    if (node.junction === 'mini-roundabout') {
      this.paint.disc(node.x, node.z, island * 0.95, on, { ...style, wear: 0.35 }, { rings: 2, sides: 24 });
      for (const turn of [0, 1, 2]) {
        const [from, r] = [(turn / 3) * Math.PI * 2 + first.angle + 0.5, island + 1.25];
        this.#arc(on, node, r, from, 0.75, 0.15, style);
        const spot = (angle: number, away: number): Point => [node.x + Math.cos(angle) * away, node.z + Math.sin(angle) * away];
        this.paint.polygon([spot(from + 0.72, r - 0.35), spot(from + 1.05, r), spot(from + 0.72, r + 0.35)], on, style);
      }
      return;
    }
    if (node.junction === 'signals') this.#box(junction, cars, first.angle, style);
    const main = node.junction === 'grade-separated' ? cars.filter(({ way }) => way.road.class === 'motorway') : junction.main;
    const [a, b] = main;
    if (a && b && radius === 0 && a.control === 'none' && b.control === 'none') this.#through(junction, a, b, style);
    if (node.junction === 'grade-separated') {
      for (const arm of cars) if (arm.way.road.class !== 'motorway') this.#wedge(junction, arm, main, style);
    }
    if (node.junction === 'priority') {
      arms.forEach((arm, i) => {
        const next = arms[(i + 1) % arms.length];
        if (!next || (main.includes(arm) && main.includes(next)) || !hasYellow(arm.way.road) || !hasYellow(next.way.road) || arm.pavement.cw === 0 || next.pavement.ccw === 0) return;
        const { inner } = junction.edge(i);
        const yellow = this.#style(arm.way, YELLOW, 0.05);
        for (const away of [KERB_LINE, KERB_LINE + 0.17]) this.paint.ribbon(moved(inner, away, [node.x, node.z]), 0.075, on, yellow);
      });
    }
  }

  #arc(on: On, { x, z }: { x: number; z: number }, r: number, from: number, sweep: number, width: number, style: Style): void {
    const steps = Math.max(2, Math.ceil((sweep * r) / 0.6));
    const points = Array.from({ length: steps + 1 }, (_, i): Point => {
      const angle = from + (sweep * i) / steps;
      return [x + Math.cos(angle) * r, z + Math.sin(angle) * r];
    });
    this.paint.ribbon(points, width, on, style);
  }

  /** Lines that carry on through a junction because their road does. */
  #through(junction: Junction, a: Arm, b: Arm, style: Style): void {
    const on = this.onMap(junction);
    const [p, q] = [a.way.road, b.way.road];
    const pattern: readonly [number, number] = p.class === 'motorway' || fast(p) ? [2, 7] : [1, 5];
    const [forwards, backwards] = [lanesOf(p), lanesOf(q)];
    const draw = (from: number, to: number, width: number, [mark, gap]: readonly [number, number]): void => {
      const path = junction.across(a, b, from, to, 0.5);
      let length = 0;
      let stretch: Point[] = [];
      path.forEach((point, i) => {
        const [x, z] = path[i - 1] ?? point;
        length += Math.hypot(point[0] - x, point[1] - z);
        if (length % (mark + gap) <= mark) stretch.push(point);
        else {
          if (stretch.length > 1) this.paint.ribbon(stretch, width, on, style);
          stretch = [];
        }
      });
      if (stretch.length > 1) this.paint.ribbon(stretch, width, on, style);
    };
    const quiet = (road: Road): boolean => road.class === 'residential' || road.class === 'service';
    if (twoWay(p) && twoWay(q) && !quiet(p) && !quiet(q)) draw(0, 0, 0.1, fast(p) ? [6, 3] : [4, 2]);
    // Lanes that arrive on one arm and leave on the other, and the other way round.
    for (const arriving of [true, false]) {
      const near = forwards.filter(({ forward }) => (forward !== a.outward) === arriving);
      const far = backwards.filter(({ forward }) => (forward === b.outward) === arriving);
      const edge = (arm: Arm, strip: LaneStrip): number => arm.left(strip.left + (strip.forward ? -1 : 1) * (strip.width / 2));
      for (let i = 0; i < Math.min(near.length, far.length) - 1; i++) {
        const [s, t] = [near[i], far[i]];
        if (s && t) draw(edge(a, s), edge(b, t), 0.1, pattern);
      }
    }
    if (p.class !== 'motorway' && !(fast(p) && fast(q))) return;
    const [mine, theirs] = [edgeLines(p, forwards, a.way.half), edgeLines(q, backwards, b.way.half)].map((lines, i) => lines.map((left) => (i === 0 ? a : b).left(left)).sort((x, y) => x - y));
    if (mine?.length !== theirs?.length) return;
    const between = (from: Arm, to: Arm): boolean => junction.arms.some((arm) => arm !== a && arm !== b && gapBetween(from, arm) < gapBetween(from, to));
    mine?.forEach((e, i) => {
      const other = theirs?.[theirs.length - 1 - i] ?? -e;
      const outer = i === 0 || i === mine.length - 1;
      // Clockwise of one arm is anticlockwise of the other. Slip roads leave through a broken line.
      const open = outer && (e > 0 ? between(a, b) : between(b, a));
      draw(e, other, open ? 0.25 : 0.15, open ? [1, 1] : [Infinity, 0]);
    });
  }

  /** The hatched wedge between a slip road and the motorway, up to where their kerbs part. */
  #wedge(junction: Junction, slip: Arm, main: readonly Arm[], style: Style): void {
    const between = (arm: Arm): number => Math.min(gapBetween(slip, arm), gapBetween(arm, slip));
    const beside = main.toSorted((a, b) => between(a) - between(b))[0];
    if (!beside) return;
    const side = gapBetween(slip, beside) < Math.PI ? 1 : -1;
    const { road, half } = beside.way;
    const outer = Math.max(...edgeLines(road, lanesOf(road), half).map(Math.abs));
    const on = this.onMap(junction);
    const kerbs = junction.arms.flatMap((_, i) => junction.edge(i).inner);
    const [mine, theirs]: [Point[], Point[]] = [[], []];
    let hatched = 0;
    for (let s = 0; s <= slip.cut; s += 0.5) {
      const spot = slip.at(s, side * (slip.way.half - 0.25));
      const place = beside.project(...spot);
      // From where the two lines part.
      if (-side * place.e < outer + 0.25) continue;
      const edge = beside.at(place.s, -side * outer);
      mine.push(spot);
      if (place.s <= beside.cut) theirs.push(edge);
      // To where grass begins between the roads.
      if (hatched === mine.length - 1 && contains(kerbs, [(spot[0] + edge[0]) / 2, (spot[1] + edge[1]) / 2])) hatched++;
    }
    for (const line of [mine, theirs]) this.paint.ribbon(line, 0.15, on, style);
    // Slanting back from the motorway, every 3 m.
    for (let i = 0; i + 4 < hatched; i += 6) {
      const [from, to] = [mine[i + 4], theirs[i]];
      if (!from || !to) continue;
      const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.4));
      this.paint.ribbon(Array.from({ length: steps + 1 }, (_, k): Point => [from[0] + ((to[0] - from[0]) * k) / steps, from[1] + ((to[1] - from[1]) * k) / steps]), 0.3, on, style);
    }
  }

  /** Yellow hatching that must be kept clear. */
  #box(junction: Junction, cars: readonly Arm[], straight: number, { wear }: Style): void {
    if (cars.length < 3 || !cars.some(({ way }) => way.road.class === 'primary' || way.road.class === 'trunk')) return;
    const { x, z } = junction.node;
    const border = junction.arms.flatMap((arm, i): Point[] => {
      const next = junction.arms[(i + 1) % junction.arms.length] ?? arm;
      const [low, from] = [arm.at(arm.mouth - 0.1, -arm.way.half + 0.5), arm.at(arm.mouth - 0.1, arm.way.half - 0.5)];
      const to = next.at(next.mouth - 0.1, -next.way.half + 0.5);
      const side = (p: Point): number => (to[0] - from[0]) * (p[1] - from[1]) - (to[1] - from[1]) * (p[0] - from[0]);
      // Round the corner of the kerb where that sticks out.
      const corner = moved(junction.edge(i).inner, 0.45, [x, z]).filter((p) => side(p) * side([x, z]) > 0);
      return [low, from, ...corner];
    });
    const style: Style = { colour: YELLOW, kind: PAINT, wear: Math.min(1, wear + 0.1) };
    const on = this.onMap(junction);
    const line = (from: Point, to: Point, width: number): void => {
      const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.4));
      this.paint.ribbon(Array.from({ length: steps + 1 }, (_, i): Point => [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]), width, on, style);
    };
    border.forEach((p, i) => { line(p, border[(i + 1) % border.length] ?? p, 0.2); });
    for (const angle of [straight + Math.PI / 4, straight - Math.PI / 4]) {
      const [tx, tz] = [Math.cos(angle), Math.sin(angle)];
      for (let off = -40; off <= 40; off += 2) {
        const hits: number[] = [];
        border.forEach(([ax, az], i) => {
          const [bx, bz] = border[(i + 1) % border.length] ?? [ax, az];
          const [p, q] = [(ax - x) * -tz + (az - z) * tx - off, (bx - x) * -tz + (bz - z) * tx - off];
          if (p < 0 === q < 0) return;
          const t = p / (p - q);
          hits.push((ax + (bx - ax) * t - x) * tx + (az + (bz - az) * t - z) * tz);
        });
        hits.sort((p, q) => p - q);
        for (let i = 0; i + 1 < hits.length; i += 2) {
          const [p, q] = [hits[i] ?? 0, hits[i + 1] ?? 0];
          const spot = (t: number): Point => [x - tz * off + tx * t, z + tx * off + tz * t];
          if (q - p > 0.4) line(spot(p), spot(q), 0.15);
        }
      }
    }
  }
}

/** Where the solid lines at the sides of a fast road go, in metres left of its middle. */
function edgeLines(road: Road, strips: readonly LaneStrip[], half: number): number[] {
  const lines: number[] = [];
  for (const forward of [true, false]) {
    const lanes = strips.filter((strip) => strip.forward === forward);
    const [first, last] = [lanes[0], lanes.at(-1)];
    if (!first || !last) continue;
    const side = forward ? 1 : -1;
    lines.push(side * Math.min(half - 0.25, Math.abs(first.left) + first.width / 2));
    if (road.centralReserve !== undefined) lines.push(side * Math.max(road.centralReserve / 2 + 0.3, Math.abs(last.left) - last.width / 2));
    else if (road.oneWay) lines.push(side * Math.max(-half + 0.25, last.left - last.width / 2));
  }
  return lines;
}

/** A line moved sideways, towards a place. */
function moved(points: readonly Point[], by: number, [x, z]: Point): Point[] {
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last) return [];
  // The middle of a junction is always on the same side of its edge.
  const side = Math.sign((last[0] - first[0]) * (z - first[1]) - (last[1] - first[1]) * (x - first[0]));
  return points.map(([u, v], i) => {
    const [pu, pv] = points[i - 1] ?? [u, v];
    const [nu, nv] = points[i + 1] ?? [u, v];
    const [tu, tv] = unit(nu - pu, nv - pv);
    return [u - tv * by * side, v + tu * by * side];
  });
}
