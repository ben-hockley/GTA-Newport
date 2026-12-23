import type { Bank, MapData, Point, River, Road, RoadNode, Roads } from './types.ts';

/** From issue #58. */
export const bounds = { minX: -1150, maxX: 1350, minZ: -800, maxZ: 1550 };

export function inBounds([x, z]: Point): boolean {
  return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
}

/** Consecutive pairs. With `closed`, the last point also pairs with the first. */
export function segments(points: readonly Point[], closed = false): [Point, Point][] {
  const pairs: [Point, Point][] = [];
  points.forEach((a, i) => {
    const b = points[i + 1] ?? (closed ? points[0] : undefined);
    if (b) pairs.push([a, b]);
  });
  return pairs;
}

export function length(points: readonly Point[]): number {
  return segments(points).reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
}

/** Positive when the corners run clockwise on the map (x right, z down). */
export function signedArea(polygon: readonly Point[]): number {
  return segments(polygon, true).reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0) / 2;
}

export function contains(polygon: readonly Point[], [x, z]: Point): boolean {
  let inside = false;
  for (const [a, b] of segments(polygon, true)) {
    if (a[1] > z !== b[1] > z && x < a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) {
      inside = !inside;
    }
  }
  return inside;
}

function side(a: Point, b: Point, p: Point): number {
  return Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
}

/** True when two segments properly cross. Touching at an end does not count. */
export function cross([a, b]: [Point, Point], [c, d]: [Point, Point]): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function distanceToSegment(p: Point, [a, b]: [Point, Point]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1);
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}

export function distanceToLine(p: Point, line: readonly Point[]): number {
  return Math.min(...segments(line).map((segment) => distanceToSegment(p, segment)));
}

/** The river's centre and width at a given z. */
export function riverAt(river: River, z: number): { x: number; width: number } {
  const line = river.centreline;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    if (a && b && z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      return { x: a.x + t * (b.x - a.x), width: a.width + t * (b.width - a.width) };
    }
  }
  throw new Error(`The river does not reach z ${String(z)}`);
}

/**
 * The two banks, north to south. Each point is moved half the width square to the river's course,
 * except at the ends, which are cut along the edge of the map.
 */
export function banks(river: River): { west: Point[]; east: Point[] } {
  const line = river.centreline;
  const west: Point[] = [];
  const east: Point[] = [];
  line.forEach((point, i) => {
    const before = line[i - 1] ?? point;
    const after = line[i + 1] ?? point;
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    if (before === point || after === point) {
      const halfWidth = ((point.width / 2) * Math.hypot(dx, dz)) / dz;
      west.push([point.x - halfWidth, point.z]);
      east.push([point.x + halfWidth, point.z]);
      return;
    }
    const scale = point.width / 2 / Math.hypot(dx, dz);
    west.push([point.x - dz * scale, point.z + dx * scale]);
    east.push([point.x + dz * scale, point.z - dx * scale]);
  });
  return { west, east };
}

export function water(river: River): Point[] {
  const { west, east } = banks(river);
  return [...west, ...east.reverse()];
}

export function bankOf(river: River, [x, z]: Point): Bank {
  return x < riverAt(river, z).x ? 'west' : 'east';
}

/** Turns a district's border into points. See `data/map/README.md` for the kinds of corner. */
export function borderPoints(border: readonly string[], map: MapData): Point[] {
  const { districts, river, roads } = map;
  const points: Point[] = [];
  const add = (...more: Point[]): void => {
    for (const point of more) {
      const last = points.at(-1);
      if (last?.[0] !== point[0] || last[1] !== point[1]) points.push(point);
    }
  };
  const riverZ = (corner: string | undefined): number | undefined =>
    corner?.startsWith('river@') ? Number(corner.slice('river@'.length)) : undefined;

  border.forEach((corner, i) => {
    if (corner.startsWith('node:')) {
      const node = roads.nodes.find(({ id }) => `node:${id}` === corner);
      if (!node) throw new Error(`No road node for the corner ${corner}`);
      add([node.x, node.z]);
    } else if (corner.startsWith('road:')) {
      const backwards = corner.startsWith('road:-');
      const id = corner.slice(backwards ? 'road:-'.length : 'road:'.length);
      const road = roads.roads.find((r) => r.id === id);
      const line = road && roadPoints(road, roads);
      if (!line) throw new Error(`No road for the corner ${corner}`);
      add(...(backwards ? line.reverse() : line));
    } else {
      const z = riverZ(corner);
      if (z === undefined) {
        const vertex = districts.vertices[corner];
        if (!vertex) throw new Error(`No vertex called ${corner}`);
        add(vertex);
        return;
      }
      add([riverAt(river, z).x, z]);
      const next = riverZ(border[i + 1] ?? border[0]);
      if (next === undefined) return;
      const between = river.centreline
        .filter((p) => p.z > Math.min(z, next) && p.z < Math.max(z, next))
        .map((p): Point => [p.x, p.z]);
      add(...(next > z ? between : between.reverse()));
    }
  });
  const first = points[0];
  const last = points.at(-1);
  if (first && last && first[0] === last[0] && first[1] === last[1]) points.pop();
  return points;
}

/** The radius each class of road turns with where there is room, in metres. */
const BEND_RADIUS: Readonly<Record<Road['class'], number>> = {
  motorway: 400,
  trunk: 180,
  primary: 120,
  secondary: 60,
  residential: 40,
  service: 25,
  pedestrian: 20,
};
/** How far a rounded bend may cut inside its corner. */
const MOST_CUT = 7;
/** Straight road that a bend leaves before a junction, if the road is long enough. */
const JUNCTION_STRAIGHT = 35;
/** Largest turn, in radians, and largest length of each piece of a bend. */
const BEND_STEP = { turn: 0.06, length: 6 };

/** Replaces each corner with an arc that touches both of its sides. The ends stay where they are. */
export function roundCorners(corners: readonly Point[], radius: number): Point[] {
  const rounded: Point[] = [];
  corners.forEach((corner, i) => {
    const before = corners[i - 1];
    const after = corners[i + 1];
    if (!before || !after) {
      rounded.push(corner);
      return;
    }
    const lengthIn = Math.hypot(corner[0] - before[0], corner[1] - before[1]);
    const lengthOut = Math.hypot(after[0] - corner[0], after[1] - corner[1]);
    const [ux, uz] = [(corner[0] - before[0]) / lengthIn, (corner[1] - before[1]) / lengthIn];
    const [vx, vz] = [(after[0] - corner[0]) / lengthOut, (after[1] - corner[1]) / lengthOut];
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    if (Math.abs(turn) < 1e-3) {
      rounded.push(corner);
      return;
    }
    // Two bends share the side between them. A bend may take more of a side that ends at a junction.
    const room = (side: number, end: boolean): number =>
      end ? Math.max(side / 2, side - JUNCTION_STRAIGHT) : side / 2;
    const half = Math.abs(turn) / 2;
    const r = Math.min(
      radius,
      MOST_CUT / (1 / Math.cos(half) - 1),
      Math.min(room(lengthIn, i === 1), room(lengthOut, i === corners.length - 2)) / Math.tan(half),
    );
    const tangent = r * Math.tan(half);
    const [startX, startZ] = [corner[0] - ux * tangent, corner[1] - uz * tangent];
    const steps = Math.max(2, Math.ceil(Math.abs(turn) / Math.min(BEND_STEP.turn, BEND_STEP.length / r)));
    const side = Math.sign(turn);
    for (let step = 0; step <= steps; step++) {
      const angle = (Math.abs(turn) * step) / steps;
      const [along, aside] = [r * Math.sin(angle), side * r * (1 - Math.cos(angle))];
      const x = startX + ux * along - uz * aside;
      const z = startZ + uz * along + ux * aside;
      rounded.push([Number(x.toFixed(3)), Number(z.toFixed(3))]);
    }
  });
  return rounded.filter((point, i) => {
    const last = rounded[i - 1];
    return !last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.01;
  });
}

/**
 * The line along the middle of a road, from its first node to its last, with its bends rounded. The
 * ground, the roads, the street furniture and the map all follow this line. Undefined if a node is
 * missing.
 */
export function roadPoints(road: Road, { nodes }: Roads): Point[] | undefined {
  const from = nodes.find((node) => node.id === road.from);
  const to = nodes.find((node) => node.id === road.to);
  if (!from || !to) return undefined;
  return roundCorners([[from.x, from.z], ...(road.via ?? []), [to.x, to.z]], BEND_RADIUS[road.class]);
}

/** Outer radius of the road round a roundabout, and that of the island in the middle. Both are 0 at other junctions. */
export function roundaboutSize({ junction }: RoadNode, arms: readonly Road[]): { radius: number; island: number } {
  const wide = arms.some(({ lanes }) => lanes.forward + lanes.backward > 2);
  if (junction === 'roundabout') return wide ? { radius: 22, island: 12.5 } : { radius: 17, island: 10.5 };
  if (junction === 'mini-roundabout') return { radius: 9.5, island: 2 };
  return { radius: 0, island: 0 };
}
