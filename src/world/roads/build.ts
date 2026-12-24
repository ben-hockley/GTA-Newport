/** Turns the layout into triangles: carriageways, kerbs, pavements, islands, bridge decks and tunnels. */
import type { Point, Road } from '../../../tools/map/types.ts';
import {
  type Arm,
  clamp,
  type Drop,
  FOOTWAY_FALL,
  type Junction,
  KERB_WIDTH,
  kerbAt,
  kerbHeight,
  type Layout,
  RANK,
  type Way,
  wayHeight,
} from './layout.ts';
import type { Spot } from './line.ts';
import { type Layer, MeshBuilder, type Vertex } from './mesh.ts';
import { stations, sweep, sweepAt } from './strips.ts';
import { buildTunnel } from './tunnel.ts';

/** How far the outer edge goes down into the ground. */
const SKIRT = 0.55;
/** How far a kerbstone's face leans back for each metre of its height. */
const LEAN = 0.35;
/** Width of the dirty strip along a kerb. */
const GUTTER_WIDTH = 0.55;
const DECK_DEPTH = 1.1;
const PARAPET = { height: 1.15, width: 0.3 };
const BARRIER = { height: 0.85, foot: 0.3, top: 0.1 };
const ISLAND_HEIGHT = 0.12;

/** Everything the surface of one road is made of. */
export function layersOf(road: Road): { road: Layer; footway: Layer } {
  if (road.class === 'pedestrian') return { road: 'paving-granite', footway: 'paving-granite' };
  const main = RANK[road.class] >= RANK.secondary;
  return {
    road: main ? 'asphalt' : 'asphalt-worn',
    footway: road.pavement.left + road.pavement.right > 4.9 ? 'paving-slabs' : 'asphalt-footway',
  };
}

/** Distances from the middle of the road, left to right, at which its cross-section changes. */
export function crossSection(road: Road, half: number): number[] {
  const reserve = (road.centralReserve ?? 0) / 2;
  const inner = reserve > 0 ? [reserve + (half - reserve) / 2, reserve] : [half * 0.6, half * 0.25];
  const left = [half, half - GUTTER_WIDTH, ...inner];
  return [...left, ...left.toReversed().map((d) => -d)];
}


/** The kerb and footway behind a line of gutter points, drawn clockwise around the road. */
interface Side {
  /** The foot of the kerb. */
  gutter: Vertex[];
  /** Kerb height at each of those points. */
  kerb: number[];
  /** The back of the pavement, as a line of its own. Its heights are worked out here. */
  back: Point[];
  footway: Layer;
  /** Whether each stretch of the back edge has ground to go down into. */
  skirt: number;
}

const flat = (a: Vertex | Point, b: Vertex | Point): number =>
  Math.hypot(a[0] - b[0], (a.length === 3 ? a[2] : a[1]) - (b.length === 3 ? b[2] : b[1]));

/** The nearest place on a line of points, as a position and the piece it is on. */
function nearest(line: readonly Vertex[], x: number, z: number): { away: number; segment: number; t: number } {
  let best = { away: Infinity, segment: 0, t: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    if (!a || !b) continue;
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const away = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
    if (away < best.away) best = { away, segment: i, t };
  }
  return best;
}

function buildSide(mesh: MeshBuilder, { gutter, kerb, back, footway, skirt }: Side): void {
  const last = gutter.length - 1;
  /** Unit vectors away from the road. */
  const away = gutter.map((_, i): Point => {
    const [a, b] = [gutter[Math.max(0, i - 1)], gutter[Math.min(last, i + 1)]];
    if (!a || !b) return [0, 0];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const size = Math.hypot(dx, dz) || 1;
    return [dz / size, -dx / size];
  });
  const width = back.length > 1 ? Math.max(...back.map(([x, z]) => nearest(gutter, x, z).away)) : 0;
  const raised = Math.max(...kerb) > 0.03;
  const top = gutter.map(([x, y, z], i): Vertex => {
    const [nx, nz] = away[i] ?? [0, 0];
    const lean = (kerb[i] ?? 0) * LEAN;
    return [x + nx * lean, y + (kerb[i] ?? 0), z + nz * lean];
  });
  if (raised) mesh.wall('concrete-ground', gutter.map(([x, y, z]): Vertex => [x, y - 0.03, z]), top, 0.3);
  const stone = gutter.map(([x, y, z], i): Vertex => {
    const [nx, nz] = away[i] ?? [0, 0];
    // Narrower where a pavement tapers to nothing.
    const room = width > 0.3 ? Math.min(KERB_WIDTH, edgeRoom(back, x, z) * 0.6) : KERB_WIDTH;
    return [x + nx * room, y + (kerb[i] ?? 0) + 0.004, z + nz * room];
  });
  let u = 0;
  const layer: Layer = raised ? 'concrete-ground' : footway === 'paving-granite' ? footway : 'concrete-ground';
  const [near, far]: [number[], number[]] = [[], []];
  gutter.forEach((_, i) => {
    const [a, b] = [top[i], stone[i]];
    const before = top[i - 1];
    if (!a || !b) return;
    if (before) u += flat(before, a);
    near.push(mesh.vertex(layer, a, u, 0, 0.25));
    far.push(mesh.vertex(layer, b, u, KERB_WIDTH, 0.1));
  });
  mesh.band(layer, near, far);
  if (width <= 0.3) {
    buildSkirt(mesh, layer, stone, skirt);
    return;
  }

  // The footway, from the back of the kerbstone to the building line.
  let along = 0;
  const lengths = stone.map((point, i) => {
    const before = stone[i - 1];
    if (before) along += flat(before, point);
    return along;
  });
  const inner = stone.map((point, i) => mesh.vertex(footway, point, lengths[i] ?? 0, 0, 0.35));
  const edge: Vertex[] = [];
  const outer = back.map(([x, z]) => {
    const { away: depth, segment, t } = nearest(stone, x, z);
    const height = ((stone[segment]?.[1] ?? 0) * (1 - t) + (stone[segment + 1]?.[1] ?? 0) * t) + depth * FOOTWAY_FALL;
    // Behind a dropped kerb the footway climbs back to its usual height.
    const dip = Math.max(...kerb) - ((kerb[segment] ?? 0) * (1 - t) + (kerb[segment + 1] ?? 0) * t);
    const point: Vertex = [x, height + dip * clamp(depth / 1.6, 0, 1), z];
    edge.push(point);
    const s = (lengths[segment] ?? 0) * (1 - t) + (lengths[segment + 1] ?? 0) * t;
    return mesh.vertex(footway, point, s, depth, 0.5);
  });
  mesh.band(footway, inner, outer);
  buildSkirt(mesh, 'concrete-ground', edge, skirt);
}

/** The outer edge of a road or pavement, down into the ground. */
function buildSkirt(mesh: MeshBuilder, layer: Layer, edge: readonly Vertex[], depth: number): void {
  const line = edge.toReversed();
  mesh.wall(layer, line.map(([x, y, z]): Vertex => [x, y - depth, z]), line, 0.6);
}

function edgeRoom(back: readonly Point[], x: number, z: number): number {
  return nearest(back.map(([px, pz]): Vertex => [px, 0, pz]), x, z).away;
}

/** Runs of cross-sections that are carried the same way. Each shares its last one with the next. */
function spans(way: Way, along: readonly number[]): { support: string; along: number[] }[] {
  const runs: { support: string; along: number[] }[] = [];
  along.forEach((s, i) => {
    const next = along[i + 1];
    if (next === undefined) return;
    const support = way.line.supportAt((s + next) / 2);
    const run = runs.at(-1);
    if (run?.support === support) run.along.push(next);
    else runs.push({ support, along: [s, next] });
  });
  return runs;
}

function buildWay(mesh: MeshBuilder, way: Way): void {
  const { road, line, half } = way;
  const along = stations(way);
  if (along.length < 2) return;
  const across = crossSection(road, half);
  const layers = layersOf(road);
  const point = (s: number, left: number, up = 0): Vertex => {
    const { x, z, tx, tz } = line.at(s);
    return [x + tz * left, wayHeight(way, s, left) + up, z - tx * left];
  };
  const rows = along.map((s) =>
    across.map((d, i) => {
      const edge = i === 0 || i === across.length - 1;
      return mesh.vertex(layers.road, point(s, d), ...paved(layers.road, s, d, point(s, d)), edge ? 1 : 0);
    }),
  );
  rows.forEach((row, k) => {
    const next = rows[k + 1];
    if (!next) return;
    for (let i = 0; i < row.length - 1; i++) {
      const [a = 0, b = 0, c = 0, d = 0] = [row[i], row[i + 1], next[i], next[i + 1]];
      mesh.up(layers.road, a, b, c);
      mesh.up(layers.road, c, b, d);
    }
  });

  for (const run of spans(way, along)) {
    const skirt = run.support === 'bridge' ? 0.25 : SKIRT;
    for (const side of [1, -1] as const) {
      const pavement = side === 1 ? road.pavement.left : road.pavement.right;
      const usual = kerbHeight(road, pavement);
      // With the road on the right, so that it lies in front of the kerb.
      const order = side === 1 ? run.along : run.along.toReversed();
      buildSide(mesh, {
        gutter: order.map((s) => point(s, side * half)),
        kerb: order.map((s) => kerbAt(way, s, usual)),
        back: pavement > 0 ? order.map((s): Point => { const [x, , z] = point(s, side * (half + pavement)); return [x, z]; }) : [],
        footway: layers.footway,
        skirt,
      });
    }
    if (run.support === 'bridge') buildDeck(mesh, way, run.along);
  }
  buildTactile(mesh, way);
}

/** The bumpy slabs that tell people who cannot see it that a kerb is lowered. */
function buildTactile(mesh: MeshBuilder, way: Way): void {
  const { road, half } = way;
  const crossings = [...way.drops, ...way.arms.flatMap((arm) => (arm.crossing ? [turned(arm, arm.crossing)] : []))];
  for (const { from, to } of crossings) {
    if (from < way.start || to > way.end) continue;
    for (const side of [1, -1] as const) {
      const pavement = side === 1 ? road.pavement.left : road.pavement.right;
      if (pavement < 1.6) continue;
      const usual = kerbHeight(road, pavement);
      const rows = [0, 0.8].map((depth) =>
        [from + 0.1, (from + to) / 2, to - 0.1].map((s) => {
          const { x, z, tx, tz } = way.line.at(s);
          const left = side * (half + KERB_WIDTH + depth + 0.01);
          const kerb = kerbAt(way, s, usual);
          const y = wayHeight(way, s, side * half) + kerb + depth * FOOTWAY_FALL + (usual - kerb) * (depth / 1.6);
          return mesh.vertex('tactile-paving', [x + tz * left, y + 0.012, z - tx * left], s, depth);
        }),
      );
      for (let i = 0; i < 2; i++) {
        const [a = 0, b = 0, c = 0, d = 0] = [rows[0]?.[i], rows[0]?.[i + 1], rows[1]?.[i], rows[1]?.[i + 1]];
        if (side === 1) {
          mesh.up('tactile-paving', a, b, c);
          mesh.up('tactile-paving', b, d, c);
        } else {
          mesh.up('tactile-paving', a, c, b);
          mesh.up('tactile-paving', b, c, d);
        }
      }
    }
  }
}

/** Paving follows the road; asphalt has no direction, so it follows the map and joins up everywhere. */
function paved(layer: Layer, s: number, d: number, [x, , z]: Vertex): [number, number] {
  return layer === 'paving-granite' ? [s, d] : [x, -z];
}


/** A plain concrete bridge: underside, edges and parapets. Landmark bridges get their towers and arches elsewhere. */
function buildDeck(mesh: MeshBuilder, way: Way, along: readonly number[]): void {
  const { road, half } = way;
  const [left, right] = [half + road.pavement.left + KERB_WIDTH, half + road.pavement.right + KERB_WIDTH];
  const top = 0.1;
  const { height, width } = PARAPET;
  // Under the road, and up the outsides.
  sweep(mesh, 'concrete-cast', way, along, [
    [left + width, height + top],
    [left + width, -0.35],
    [left - 0.6, -DECK_DEPTH],
    [-right + 0.6, -DECK_DEPTH],
    [-right - width, -0.35],
    [-right - width, height + top],
  ].reverse() as [number, number][], { closed: false, grime: 0.5 });
  for (const [side, edge] of [[1, left], [-1, right]] as const) {
    const outline: [number, number][] = [[side * edge, -0.1], [side * edge, height + top], [side * (edge + width), height + top]];
    sweep(mesh, 'concrete-cast', way, along, side === 1 ? outline.toReversed().map((p) => p) : outline, { closed: false });
  }
}

/** The road surface and pavements of one junction. */
function buildJunction(mesh: MeshBuilder, junction: Junction): void {
  const { arms, node } = junction;
  if (arms.length < 2) return;
  const main = arms.toSorted((a, b) => RANK[b.way.road.class] - RANK[a.way.road.class])[0];
  if (!main) return;
  const layer = layersOf(main.way.road).road;
  const rim: { point: Vertex; grime: number }[] = [];
  const add = ([x, z]: Point, grime: number): void => {
    const last = rim.at(-1)?.point;
    if (last && Math.hypot(last[0] - x, last[2] - z) < 0.01) return;
    rim.push({ point: [x, junction.height(x, z), z], grime });
  };
  arms.forEach((arm, index) => {
    const next = arms[(index + 1) % arms.length];
    if (!next) return;
    const section = crossSection(arm.way.road, arm.way.half);
    // Anticlockwise side first, so that the rim runs clockwise.
    for (const d of [...section].sort((a, b) => a - b)) add(arm.at(arm.cut, d), Math.abs(d) === arm.way.half ? 1 : 0);
    const { inner, outer } = junction.edge(index);
    for (const p of inner) add(p, 1);

    const gutter = inner.map(([x, z]): Vertex => [x, junction.height(x, z), z]);
    const own = lengthsOf(inner);
    const total = own.at(-1) ?? 1;
    const kerb = inner.map(([x, z], i) => {
      const t = (own[i] ?? 0) / total;
      const [a, b] = [arm.project(x, z), next.project(x, z)];
      return arm.kerb(a.s, 'cw') * (1 - t) + next.kerb(b.s, 'ccw') * t;
    });
    const footways = [arm, next].map(({ way }) => layersOf(way.road).footway);
    const wide = arm.pavement.cw >= next.pavement.ccw ? footways[0] : footways[1];
    buildSide(mesh, {
      gutter,
      kerb,
      back: outer === inner ? [] : outer,
      footway: wide ?? 'asphalt-footway',
      skirt: SKIRT,
    });
  });
  const first = rim[0]?.point;
  const end = rim.at(-1)?.point;
  if (first && end && Math.hypot(first[0] - end[0], first[2] - end[2]) < 0.01) rim.pop();

  const furthest = Math.max(...rim.map(({ point }) => Math.hypot(point[0] - node.x, point[2] - node.z)));
  const rings = clamp(Math.ceil(furthest / 3.5), 3, 14);
  const middle = mesh.vertex(layer, [node.x, junction.height(node.x, node.z), node.z]);
  // The last ring lies close to the kerb, to keep the dirt in the gutter.
  const shares = [...Array.from({ length: rings - 1 }, (_, i) => (i + 1) / rings), -1, 1];
  const circles = shares.map((share) =>
    rim.map(({ point: [x, y, z], grime }) => {
      if (share === 1) return mesh.vertex(layer, [x, y, z], x, -z, grime);
      const away = Math.hypot(x - node.x, z - node.z);
      const t = share > 0 ? share * (1 - GUTTER_WIDTH / away) : 1 - GUTTER_WIDTH / away;
      const [px, pz] = [node.x + (x - node.x) * t, node.z + (z - node.z) * t];
      return mesh.vertex(layer, [px, junction.height(px, pz), pz]);
    }),
  );
  rim.forEach((_, i) => {
    const j = (i + 1) % rim.length;
    let inside = [middle, middle];
    for (const circle of circles) {
      const [a = 0, b = 0] = [circle[i], circle[j]];
      const [c = 0, d = 0] = inside;
      mesh.up(layer, c, b, a);
      if (c !== d) mesh.up(layer, c, d, b);
      inside = [a, b];
    }
  });
}

function lengthsOf(line: readonly Point[]): number[] {
  let sum = 0;
  return line.map((point, i) => {
    const before = line[i - 1];
    if (before) sum += flat(before, point);
    return sum;
  });
}

/** Height of the road at a place on an arm, whichever side of the junction's edge it is. */
export function armHeight(junction: Junction, arm: Arm, s: number, e: number): number {
  if (s >= arm.cut) return wayHeight(arm.way, arm.along(s), arm.left(e));
  const [x, z] = arm.at(s, e);
  return junction.height(x, z);
}

/**
 * A raised island. `outline` runs clockwise. `inside` has one point for each of its points, and is what
 * the top narrows to: the middle of a round island, or the centreline of a long one. An `open` island
 * carries on in another one across the side after each of those points, so it has no kerb there.
 */
export function island(
  mesh: MeshBuilder,
  outline: readonly Vertex[],
  inside: readonly Vertex[],
  top: Layer,
  raise: { kerb: number; middle: number },
  open: readonly number[] = [],
): void {
  const count = outline.length;
  if (open.length === 0) {
    islandSide(mesh, outline, inside, top, raise, { first: 0, last: count, ends: false });
    return;
  }
  open.forEach((gap, i) => {
    const next = open[i + 1] ?? (open[0] ?? 0) + count;
    if (next > gap + 1) islandSide(mesh, outline, inside, top, raise, { first: gap + 1, last: next, ends: true });
  });
}

/** Part of an island's edge, and the top between it and the middle. With `ends`, it stops square at both. */
function islandSide(
  mesh: MeshBuilder,
  outline: readonly Vertex[],
  inside: readonly Vertex[],
  top: Layer,
  raise: { kerb: number; middle: number },
  { first, last, ends }: { first: number; last: number; ends: boolean },
): void {
  const count = outline.length;
  const ring = (i: number): Vertex => outline[(i + count) % count] ?? [0, 0, 0];
  const closed = Array.from({ length: last - first + 1 }, (_, k) => ring(first + k));
  const kerbs: [number[], number[], number[]] = [[], [], []];
  const tops: number[] = [];
  const edge: Vertex[] = [];
  let u = 0;
  closed.forEach((point, k) => {
    const i = first + k;
    const [a, b] = [ends && i === first ? point : ring(i - 1), ends && i === last ? point : ring(i + 1)];
    const size = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    // Clockwise, so the inside is on the right.
    const [nx, nz] = [-(b[2] - a[2]) / size, (b[0] - a[0]) / size];
    if (k > 0) u += flat(ring(i - 1), point);
    edge.push([point[0] + nx * raise.kerb * LEAN, point[1] + raise.kerb, point[2] + nz * raise.kerb * LEAN]);
    const stone: Vertex = [point[0] + nx * KERB_WIDTH, point[1] + raise.kerb + 0.004, point[2] + nz * KERB_WIDTH];
    kerbs[0].push(mesh.vertex('concrete-ground', stone, u, KERB_WIDTH, 0.1));
    kerbs[1].push(mesh.vertex('concrete-ground', edge[k] ?? point, u, 0, 0.25));
    kerbs[2].push(mesh.vertex(top, stone, stone[0], -stone[2], 0.3));
    const [x, y, z] = inside[i % count] ?? stone;
    tops.push(mesh.vertex(top, [x, y + raise.middle, z], x, -z, 0));
  });
  // The road is outside it, so walk anticlockwise to have the road on the right.
  mesh.wall('concrete-ground', closed.map(([x, y, z]): Vertex => [x, y - 0.06, z]).reverse(), edge.reverse(), 0.35);
  mesh.band('concrete-ground', kerbs[0], kerbs[1]);
  for (let i = 0; i < closed.length - 1; i++) {
    const [a = 0, b = 0, c = 0, d = 0] = [tops[i], tops[i + 1], kerbs[2][i], kerbs[2][i + 1]];
    mesh.up(top, a, d, c);
    mesh.up(top, a, b, d);
  }
}

/** The strip between the two directions of a dual carriageway, with a rounded nose at each end. */
function buildReserve(mesh: MeshBuilder, layout: Layout, way: Way): void {
  const { road, arms } = way;
  const width = road.centralReserve ?? 0;
  if (width <= 0 || road.tunnel) return;
  const [a, b] = arms;
  // People walk through gaps in it.
  const gaps = [...way.drops, ...arms.flatMap((arm) => (arm.crossing ? [turned(arm, arm.crossing)] : []))].sort((p, q) => p.from - q.from);
  let from = a.node.junction === 'end' ? 0 : a.nose;
  const start = from;
  const end = way.line.length - (b.node.junction === 'end' ? 0 : b.nose);
  const [goesOn, cameFrom] = [b, a].map((arm) => layout.junction(arm.node.id).reserve?.includes(arm) ?? false);
  for (const gap of [...gaps, { from: end + 0.3, to: Infinity }]) {
    const to = Math.min(end, gap.from - 0.3);
    if (to - from > width * 1.3) {
      buildIsland(mesh, layout, way, from, to, width, { start: from === start && cameFrom === true, end: to === end && goesOn === true });
    }
    from = Math.max(from, gap.to + 0.3);
  }
}

/** A stretch of an arm, in metres along the road. */
function turned(arm: Arm, { from, to }: Drop): Drop {
  const [p, q] = [arm.along(from), arm.along(to)];
  return { from: Math.min(p, q), to: Math.max(p, q) };
}

/** A cross-section of a long island. `place` gives the surface of the road at a distance left of its middle. */
interface Section {
  spot: Omit<Spot, 'y'> & { s: number };
  height: (left: number) => number;
}

/** Whether an island carries on past each end, instead of ending in a rounded nose. */
interface Open {
  start: boolean;
  end: boolean;
}

function buildIsland(mesh: MeshBuilder, layout: Layout, way: Way, from: number, to: number, width: number, open: Open = { start: false, end: false }): void {
  const [a, b] = way.arms;
  // Shares the carriageway's cross-sections, so that it does not sink into the road between them.
  const [first, last] = [open.start ? from : from + width / 2, open.end ? to : to - width / 2];
  const inner = [first, ...stations(way), last].filter((s) => s >= first && s <= last);
  const section = (s: number): Section => ({
    spot: { ...way.line.at(s), s },
    height: (left) => {
      const arm = s < way.start ? a : s > way.end ? b : undefined;
      if (!arm) return wayHeight(way, s, left);
      return armHeight(layout.junction(arm.node.id), arm, arm === a ? s : way.line.length - s, arm.left(left));
    },
  });
  const along = [...new Set(inner)].sort((p, q) => p - q);
  buildStrip(mesh, way.road, along.map(section), width, open, (s) => section(s < 0 ? first + s : last + s));
}

/** The reserve of a motorway carries on past its slip roads. */
function buildThrough(mesh: MeshBuilder, junction: Junction): void {
  const [a, b] = junction.reserve ?? [];
  if (!a || !b) return;
  const { road } = a.way;
  const width = road.centralReserve ?? 0;
  const line = junction.across(a, b, 0, 0, 3);
  let along = a.along(a.cut);
  const sections = line.map(([x, z], i): Section => {
    // Exactly square to each road at its end.
    const [p, q] = i === 0 ? [a.at(a.cut + 1, 0), a.at(a.cut, 0)] : i === line.length - 1 ? [b.at(b.cut, 0), b.at(b.cut + 1, 0)] : [line[i - 1] ?? [x, z], line[i + 1] ?? [x, z]];
    const size = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [tx, tz] = [(q[0] - p[0]) / size, (q[1] - p[1]) / size];
    const [px, pz] = line[i - 1] ?? [x, z];
    along += Math.hypot(x - px, z - pz);
    return { spot: { x, z, tx, tz, s: along }, height: (left) => junction.height(x + tz * left, z - tx * left) };
  });
  buildStrip(mesh, road, sections, width, { start: true, end: true });
}

/** A long island along some cross-sections. `beyond` gives those up to a nose's length past an end: before it if negative. */
function buildStrip(mesh: MeshBuilder, road: Road, sections: readonly Section[], width: number, open: Open, beyond?: (s: number) => Section): void {
  const place = ({ spot: { x, z, tx, tz }, height }: Section, left: number): Vertex => [x + tz * left, height(left), z - tx * left];
  const [first, last] = [sections[0], sections.at(-1)];
  if (!first || !last) return;
  const outline: Vertex[] = [];
  const inside: Vertex[] = [];
  const add = (section: Section, left: number, spine: Section): void => {
    outline.push(place(section, left));
    inside.push(place(spine, 0));
  };
  const ARC = 6;
  const nose = (spine: Section, side: 1 | -1): void => {
    for (let i = 1; i < ARC; i++) {
      const angle = (Math.PI * i) / ARC;
      add(beyond?.((side * Math.sin(angle) * width) / 2) ?? spine, (side * Math.cos(angle) * width) / 2, spine);
    }
  };
  const gaps: number[] = [];
  for (const section of sections) add(section, width / 2, section);
  if (open.end) gaps.push(outline.length - 1);
  else nose(last, 1);
  for (const section of sections.toReversed()) add(section, -width / 2, section);
  if (open.start) gaps.push(outline.length - 1);
  else nose(first, -1);
  const fast = road.class === 'motorway' || road.class === 'trunk';
  const top: Layer = road.class === 'motorway' || width < 1.5 ? 'concrete-ground' : fast ? 'grass' : 'paving-slabs';
  island(mesh, outline, inside, top, { kerb: ISLAND_HEIGHT, middle: ISLAND_HEIGHT + (fast ? 0.05 : 0.02) }, gaps);
  if (road.class !== 'motorway') return;
  const { height: up, foot, top: narrow } = BARRIER;
  sweepAt(mesh, 'concrete-cast', sections.map(({ spot, height }) => ({ ...spot, y: height(0) + ISLAND_HEIGHT })), [
    [foot, 0], [foot, 0.08], [narrow + 0.06, 0.4], [narrow, up], [-narrow, up], [-narrow - 0.06, 0.4], [-foot, 0.08], [-foot, 0],
  ], { closed: false, grime: 0.5 });
}

/** The middle of a roundabout: a grass mound inside a paved ring. */
function buildCentre(mesh: MeshBuilder, junction: Junction): void {
  const { node, island: radius } = junction;
  if (radius <= 0) return;
  const mini = node.junction === 'mini-roundabout';
  const count = mini ? 24 : 72;
  const circle = (r: number, up = 0): Vertex[] =>
    Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const [x, z] = [node.x + Math.cos(angle) * r, node.z + Math.sin(angle) * r];
      return [x, junction.height(x, z) + up, z];
    });
  // The white dome of a mini-roundabout is paint, so it belongs to the markings.
  if (mini) return;
  const apron = radius - 1.1;
  island(mesh, circle(radius), circle(apron), 'paving-slabs', { kerb: ISLAND_HEIGHT, middle: ISLAND_HEIGHT + 0.05 });
  const levels: [number, number][] = [[apron, 0.17], [apron - 0.02, 0.24], [apron * 0.75, 0.62], [apron * 0.45, 0.95], [apron * 0.2, 1.08]];
  let before: number[] | undefined;
  for (const [r, up] of levels) {
    const ring = circle(r, up).map((point) => mesh.vertex('grass', point));
    if (before) {
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        const [a = 0, b = 0, c = 0, d = 0] = [ring[i], ring[j], before[i], before[j]];
        mesh.up('grass', a, d, c);
        mesh.up('grass', a, b, d);
      }
    }
    before = ring;
  }
  const middle = mesh.vertex('grass', [node.x, junction.height(node.x, node.z) + 1.1, node.z]);
  before?.forEach((a, i) => {
    mesh.up('grass', middle, before[(i + 1) % count] ?? 0, a);
  });
}

/** `ground` gives the height of the terrain. Tunnels are left out without it, as they have to fit the hill. */
export function buildRoads(layout: Layout, ground?: (x: number, z: number) => number): MeshBuilder {
  const mesh = new MeshBuilder();
  for (const way of layout.ways) {
    if (way.road.tunnel && ground) buildTunnel(mesh, way, ground);
    mesh.begin(way.road.id);
    buildWay(mesh, way);
    mesh.begin(`${way.road.id}/reserve`);
    buildReserve(mesh, layout, way);
    for (const arm of way.arms) {
      if (!arm.splitter) continue;
      const { from, to } = turned(arm, arm.splitter);
      buildIsland(mesh, layout, way, from, to, 1.1);
    }
  }
  for (const junction of layout.junctions) {
    mesh.begin(`@${junction.node.id}`);
    buildJunction(mesh, junction);
    mesh.begin(`@${junction.node.id}/island`);
    buildCentre(mesh, junction);
    buildThrough(mesh, junction);
  }
  mesh.finish();
  return mesh;
}
