/**
 * The ground between the streets: yards, alleys and squares. The terrain there is grass that lies a
 * little below the pavements, so a paved sheet covers it and meets their edges.
 */
import { contains } from '../../../../tools/map/geometry.ts';
import { NEAR } from '../../terrain/format.ts';
import type { Paving, Point, Zone } from './types.ts';

/** Heights that the roads and the terrain already have. */
export interface Heights {
  terrain(x: number, z: number): number;
  /** Undefined away from roads and pavements. */
  road(x: number, z: number, ceiling: number): number | undefined;
}

/** The sheet uses the terrain's own grid, so that no hump of grass comes through it. */
const STEP = NEAR.step;
/** Above the terrain, away from any pavement. */
const LIFT = 0.1;
/** Under the edge of a pavement, where the sheet ends. */
const TUCK = 0.04;
/** How far the sheet takes to come down from a pavement to its usual height, in steps of the grid. */
const FADE = 4;
/** Parts that each side of a triangle is cut into where pavements may leave a gap: 0.5 m each. */
const PARTS = 4;
const AROUND = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const;
/** Each layer of zones lies this much above the one below it. */
const LAYER = 0.012;

interface Corner {
  x: number;
  y: number;
  z: number;
}

export interface Piece {
  paving: Paving;
  /** x, y and z of three corners, facing up. */
  triangles: number[];
}

export class Ground {
  readonly #heights: Heights;
  readonly #vertices = new Map<number, { covered: boolean; y: number }>();

  constructor(heights: Heights) {
    this.#heights = heights;
  }

  #key = (i: number, j: number): number => i * 8192 + j;

  /** Height of the road at a corner of the grid, if there is one, above the terrain. */
  #edge(i: number, j: number): number | undefined {
    const [x, z] = [NEAR.minX + i * STEP, NEAR.minZ + j * STEP];
    const terrain = this.#heights.terrain(x, z);
    const road = this.#heights.road(x, z, terrain + 1.5);
    return road === undefined ? undefined : road - terrain;
  }

  #vertex(i: number, j: number): { covered: boolean; y: number } {
    const key = this.#key(i, j);
    let vertex = this.#vertices.get(key);
    if (vertex) return vertex;
    const terrain = this.#heights.terrain(NEAR.minX + i * STEP, NEAR.minZ + j * STEP);
    const own = this.#edge(i, j);
    if (own !== undefined) vertex = { covered: true, y: terrain + own - TUCK };
    else {
      let [sum, weights, nearest] = [0, 0, Infinity];
      for (let di = -FADE; di <= FADE; di++) {
        for (let dj = -FADE; dj <= FADE; dj++) {
          const away = Math.hypot(di, dj);
          if (away > FADE) continue;
          const edge = this.#edge(i + di, j + dj);
          if (edge === undefined) continue;
          const weight = 1 / away ** 3;
          sum += edge * weight;
          weights += weight;
          nearest = Math.min(nearest, away);
        }
      }
      const share = weights > 0 ? Math.min(1, Math.max(0, (FADE - nearest) / (FADE - 1))) : 0;
      vertex = { covered: false, y: terrain + LIFT + (weights > 0 ? Math.max(0, sum / weights - LIFT) * share : 0) };
    }
    this.#vertices.set(key, vertex);
    return vertex;
  }

  /** Height of whatever people walk on at a place: road, pavement or the sheet. */
  heightAt(x: number, z: number): number {
    const terrain = this.#heights.terrain(x, z);
    return this.#heights.road(x, z, terrain + 1.5) ?? this.sheetAt(x, z);
  }

  /** Height of the sheet, which also runs a little way under the pavements. */
  sheetAt(x: number, z: number): number {
    const [across, down] = [(x - NEAR.minX) / STEP, (z - NEAR.minZ) / STEP];
    const [i, j] = [Math.floor(across), Math.floor(down)];
    const [u, v] = [across - i, down - j];
    const [ne, sw] = [this.#vertex(i + 1, j).y, this.#vertex(i, j + 1).y];
    if (u + v <= 1) {
      const nw = this.#vertex(i, j).y;
      return nw + u * (ne - nw) + v * (sw - nw);
    }
    const se = this.#vertex(i + 1, j + 1).y;
    return se + (1 - u) * (sw - se) + (1 - v) * (ne - se);
  }

  /** The two triangles of a square of the grid. Where roads cover all their corners, only the parts beside a gap. */
  #square(i: number, j: number): Corner[][] {
    const corner = (di: number, dj: number): Corner & { covered: boolean } => {
      const { y, covered } = this.#vertex(i + di, j + dj);
      return { x: NEAR.minX + (i + di) * STEP, y, z: NEAR.minZ + (j + dj) * STEP, covered };
    };
    const [nw, ne, sw, se] = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
    return ([[nw, sw, ne], [ne, sw, se]] as const).flatMap(([a, b, c]) => (a.covered && b.covered && c.covered ? this.#gaps(a, b, c) : [[a, b, c]]));
  }

  /**
   * The small parts of a triangle that touch a place without a road. Pavements can meet round a gap that is
   * narrower than the grid. They slope up to the road's own edge.
   */
  #gaps(a: Corner, b: Corner, c: Corner): Corner[][] {
    const row = (u: number): { corner: Corner; open: boolean }[] => Array.from({ length: PARTS - u + 1 }, (_, v) => {
      const mix = (axis: 'x' | 'y' | 'z'): number => a[axis] + ((b[axis] - a[axis]) * u + (c[axis] - a[axis]) * v) / PARTS;
      const [x, z] = [mix('x'), mix('z')];
      const road = this.#heights.road(x, z, this.#heights.terrain(x, z) + 1.5);
      return { corner: { x, y: road === undefined ? mix('y') : road - TUCK, z }, open: road === undefined };
    });
    const rows = Array.from({ length: PARTS + 1 }, (_, u) => row(u));
    if (!rows.some((points) => points.some(({ open }) => open))) return [];
    // Inside the triangle, the gap is as high as the road beside it. On its sides it has to meet its neighbours.
    for (let u = 1; u < PARTS; u++) {
      for (let v = 1; u + v < PARTS; v++) {
        const point = rows[u]?.[v];
        if (!point?.open) continue;
        const beside = AROUND.flatMap(([du, dv]) => rows[u + du]?.[v + dv] ?? []).filter(({ open }) => !open);
        if (beside.length > 0) point.corner.y = beside.reduce((sum, { corner }) => sum + corner.y, 0) / beside.length;
      }
    }
    const parts: Corner[][] = [];
    const add = (...at: (readonly [u: number, v: number])[]): void => {
      const points = at.flatMap(([u, v]) => rows[u]?.[v] ?? []);
      if (points.length === 3 && points.some(({ open }) => open)) parts.push(points.map(({ corner }) => corner));
    };
    for (let u = 0; u < PARTS; u++) {
      for (let v = 0; u + v < PARTS; v++) {
        add([u, v], [u + 1, v], [u, v + 1]);
        add([u, v + 1], [u + 1, v], [u + 1, v + 1]);
      }
    }
    return parts;
  }

  /** The asphalt inside an outline. Squares count if their middle is inside. */
  sheet(outline: readonly Point[]): Piece {
    const triangles: number[] = [];
    this.#each(outline, (i, j) => {
      if (!contains(outline, [NEAR.minX + (i + 0.5) * STEP, NEAR.minZ + (j + 0.5) * STEP])) return;
      for (const corners of this.#square(i, j)) for (const { x, y, z } of corners) triangles.push(x, y, z);
    });
    return { paving: 'asphalt-worn', triangles };
  }

  /** A piece of other paving, cut exactly along its convex outline. */
  zone({ corners, paving }: Zone, layer: number): Piece {
    const triangles: number[] = [];
    const lift = LAYER * (layer + 1);
    const clockwise = corners.reduce((sum, [x, z], i) => {
      const [nx, nz] = corners[(i + 1) % corners.length] ?? [x, z];
      return sum + x * nz - nx * z;
    }, 0) > 0;
    this.#each(corners, (i, j) => {
      for (const triangle of this.#square(i, j)) {
        let shape = triangle;
        corners.forEach(([ax, az], k) => {
          const [bx, bz] = corners[(k + 1) % corners.length] ?? [ax, az];
          shape = clip(shape, (c) => ((bx - ax) * (c.z - az) - (bz - az) * (c.x - ax)) * (clockwise ? 1 : -1));
        });
        const [first] = shape;
        for (let k = 2; k < shape.length; k++) {
          for (const c of [first, shape[k - 1], shape[k]]) if (c) triangles.push(c.x, c.y + lift, c.z);
        }
      }
    });
    return { paving, triangles };
  }

  #each(outline: readonly Point[], visit: (i: number, j: number) => void): void {
    const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
    const cell = (value: number, min: number): number => Math.floor((value - min) / STEP);
    for (let i = cell(Math.min(...xs), NEAR.minX); i <= cell(Math.max(...xs), NEAR.minX); i++) {
      for (let j = cell(Math.min(...zs), NEAR.minZ); j <= cell(Math.max(...zs), NEAR.minZ); j++) visit(i, j);
    }
  }
}

/** How high each zone lies: over every earlier one that it may touch, so that the later zone shows. */
export function layersOf(zones: readonly Pick<Zone, 'corners'>[]): number[] {
  const boxes = zones.map(({ corners }) => {
    const [xs, zs] = [corners.map(([x]) => x), corners.map(([, z]) => z)];
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
  });
  const layers: number[] = [];
  boxes.forEach(([x0, x1, z0, z1], i) => {
    layers.push(boxes.slice(0, i).reduce((top, [ax0, ax1, az0, az1], k) => (x0 < ax1 && ax0 < x1 && z0 < az1 && az0 < z1 ? Math.max(top, (layers[k] ?? 0) + 1) : top), 0));
  });
  return layers;
}

/** The part of a flat shape where `inside` is not negative. */
function clip(shape: readonly Corner[], inside: (corner: Corner) => number): Corner[] {
  const kept: Corner[] = [];
  shape.forEach((b, i) => {
    const a = shape.at(i - 1) ?? b;
    const [da, db] = [inside(a), inside(b)];
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      kept.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    }
    if (db >= 0) kept.push(b);
  });
  return kept;
}
