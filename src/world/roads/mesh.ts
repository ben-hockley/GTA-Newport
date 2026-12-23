/** Collects triangles by material. */
import { ShapeUtils, Vector2 } from 'three/webgpu';

export type Layer =
  | 'asphalt'
  | 'asphalt-worn'
  | 'asphalt-footway'
  | 'paving-slabs'
  | 'paving-granite'
  | 'concrete-ground'
  | 'tactile-paving'
  | 'grass'
  | 'concrete-cast'
  | 'painted-metal'
  | 'grass-rough';

export type Vertex = readonly [x: number, y: number, z: number];

/** Flat arrays, ready for the graphics card. */
export interface Shape {
  positions: number[];
  normals: number[];
  /** Metres. */
  uvs: number[];
  /** 0 to 1: dirt that gathers in gutters and corners. */
  grime: number[];
  index: number[];
}

/** A triangle that should face up but does not, which means that the surface folds over itself. */
export interface Fold {
  piece: string;
  x: number;
  z: number;
  area: number;
  layer: Layer;
}

const FLAT = 1e-5;
const key = (x: number, y: number, z: number): string => `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;

export class MeshBuilder {
  readonly layers = new Map<Layer, Shape>();
  readonly folds: Fold[] = [];
  /** For each triangle of a layer, the number of the piece it belongs to. */
  readonly owners = new Map<Layer, number[]>();
  readonly pieces: string[] = [];

  begin(piece: string): void {
    this.pieces.push(piece);
  }

  shape(layer: Layer): Shape {
    let shape = this.layers.get(layer);
    if (!shape) {
      shape = { positions: [], normals: [], uvs: [], grime: [], index: [] };
      this.layers.set(layer, shape);
      this.owners.set(layer, []);
    }
    return shape;
  }

  vertex(layer: Layer, [x, y, z]: Vertex, u = x, v = -z, grime = 0): number {
    const { positions, uvs, grime: dirt } = this.shape(layer);
    positions.push(x, y, z);
    uvs.push(u, v);
    dirt.push(grime);
    return dirt.length - 1;
  }

  /** Corners run anticlockwise as seen from in front. */
  triangle(layer: Layer, a: number, b: number, c: number): void {
    this.shape(layer).index.push(a, b, c);
    this.owners.get(layer)?.push(this.pieces.length - 1);
  }

  /** Twice the area of a triangle as seen from above. Negative if it is upside down. */
  #facing({ positions: p }: Shape, a: number, b: number, c: number): number {
    const at = (vertex: number, axis: number): number => p[vertex * 3 + axis] ?? 0;
    return (at(b, 2) - at(a, 2)) * (at(c, 0) - at(a, 0)) - (at(b, 0) - at(a, 0)) * (at(c, 2) - at(a, 2));
  }

  /** A triangle that has to face up. Leaves out empty ones and reports ones that are upside down. */
  up(layer: Layer, a: number, b: number, c: number): void {
    const shape = this.shape(layer);
    const area = this.#facing(shape, a, b, c) / 2;
    if (Math.abs(area) < FLAT) return;
    if (area < 0) {
      const [x = 0, , z = 0] = shape.positions.slice(a * 3, a * 3 + 3);
      this.folds.push({ piece: this.pieces.at(-1) ?? '', x, z, area, layer });
    }
    this.triangle(layer, a, b, c);
  }

  /**
   * Fills the space between two lines that run side by side, `near` and `far`, both clockwise around
   * whatever `near` surrounds. They may have different numbers of points.
   */
  band(layer: Layer, near: readonly number[], far: readonly number[]): void {
    const shape = this.shape(layer);
    const { positions: p } = shape;
    const gap = (a = 0, b = 0): number =>
      Math.hypot((p[a * 3] ?? 0) - (p[b * 3] ?? 0), (p[a * 3 + 2] ?? 0) - (p[b * 3 + 2] ?? 0));
    let triangles: [number, number, number][] = [];
    let i = 0;
    let j = 0;
    while (i < near.length - 1 || j < far.length - 1) {
      const [a = 0, b = 0] = [near[i], far[j]];
      const onNear = j === far.length - 1 || (i < near.length - 1 && gap(near[i + 1], b) <= gap(a, far[j + 1]));
      triangles.push(onNear ? [a, near[++i] ?? 0, b] : [a, far[++j] ?? 0, b]);
    }
    if (triangles.some(([a, b, c]) => this.#facing(shape, a, b, c) < -FLAT)) {
      // Around a sharp corner the two lines are too different to be paired up.
      const ring = [...near, ...far.toReversed()].filter((vertex, k, all) => gap(vertex, all[(k + 1) % all.length]) > 1e-4);
      const outline = ring.map((vertex) => new Vector2(p[vertex * 3], p[vertex * 3 + 2]));
      triangles = ShapeUtils.triangulateShape(outline, []).map(([a = 0, b = 0, c = 0]) => {
        const [u = 0, v = 0, w = 0] = [ring[a], ring[b], ring[c]];
        return this.#facing(shape, u, v, w) < 0 ? [u, w, v] : [u, v, w];
      });
    }
    for (const [a, b, c] of triangles) this.up(layer, a, b, c);
  }

  /** A vertical face between two lines with the same number of points. It faces right of their direction. */
  wall(layer: Layer, bottom: readonly Vertex[], top: readonly Vertex[], grime = 0): void {
    let u = 0;
    let before: [number, number] | undefined;
    bottom.forEach((low, i) => {
      const high = top[i] ?? low;
      const last = bottom[i - 1];
      if (last) u += Math.hypot(low[0] - last[0], low[2] - last[2]);
      const pair: [number, number] = [
        this.vertex(layer, low, u, 0, grime),
        this.vertex(layer, high, u, high[1] - low[1], grime / 2),
      ];
      const lastHigh = top[i - 1];
      if (before && (high[1] - low[1] > 1e-4 || (last && lastHigh && lastHigh[1] - last[1] > 1e-4))) {
        this.triangle(layer, before[0], pair[0], before[1]);
        this.triangle(layer, pair[0], pair[1], before[1]);
      }
      before = pair;
    });
  }

  /** Works out normals. Vertices in the same place share one, unless they face very different ways. */
  finish(): void {
    interface Corner {
      n: [number, number, number];
    }
    const corners = new Map<string, Corner[]>();
    const places = new Map<Layer, Corner[]>();
    for (const [layer, { positions: p, index }] of this.layers) {
      const own = Array.from({ length: p.length / 3 }, (): Corner => ({ n: [0, 0, 0] }));
      for (let i = 0; i < index.length; i += 3) {
        const [a = 0, b = 0, c = 0] = [index[i], index[i + 1], index[i + 2]];
        const edge = (from: number, to: number, axis: number): number => (p[to * 3 + axis] ?? 0) - (p[from * 3 + axis] ?? 0);
        const [ux, uy, uz] = [edge(a, b, 0), edge(a, b, 1), edge(a, b, 2)];
        const [vx, vy, vz] = [edge(a, c, 0), edge(a, c, 1), edge(a, c, 2)];
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
        for (const corner of [a, b, c]) {
          const sum = own[corner]?.n;
          if (sum) for (const axis of [0, 1, 2] as const) sum[axis] += n[axis];
        }
      }
      places.set(layer, own);
    }
    for (const [layer, own] of places) {
      const p = this.shape(layer).positions;
      own.forEach((corner, i) => {
        const size = Math.hypot(...corner.n);
        if (size === 0) return;
        const spot = key(p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0);
        const list = corners.get(spot);
        if (list) list.push(corner);
        else corners.set(spot, [corner]);
      });
    }
    for (const [layer, own] of places) {
      const { positions: p, normals } = this.shape(layer);
      own.forEach(({ n }, i) => {
        const size = Math.hypot(...n);
        // Left over from a triangle that turned out to be empty.
        if (size < 1e-9) {
          normals.push(0, 1, 0);
          return;
        }
        const sum: [number, number, number] = [0, 0, 0];
        for (const { n: m } of corners.get(key(p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0)) ?? []) {
          const other = Math.hypot(...m);
          if ((n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) / (size * other) < 0.8) continue;
          for (const axis of [0, 1, 2] as const) sum[axis] += m[axis];
        }
        const length = Math.hypot(...sum) || 1;
        normals.push(sum[0] / length, sum[1] / length, sum[2] / length);
      });
    }
  }
}
