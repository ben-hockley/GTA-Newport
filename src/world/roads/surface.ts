/** Answers how high the roads are at a place, from the triangles themselves. */
import { bounds } from '../../../tools/map/geometry.ts';
import type { Layer, MeshBuilder } from './mesh.ts';

const CELL = 4;
const COLUMNS = 1024;

export interface Hit {
  y: number;
  layer: Layer;
  /** The road, or `@` and the junction, it belongs to. */
  piece: string;
}

const cellOf = (x: number, z: number): number =>
  Math.floor((x - bounds.minX + 100) / CELL) + Math.floor((z - bounds.minZ + 100) / CELL) * COLUMNS;

export class Surface {
  readonly #mesh: MeshBuilder;
  readonly #layers: readonly Layer[];
  /** Triangles by cell: the layer's number times 2^24, plus the triangle's. */
  readonly #cells = new Map<number, number[]>();

  constructor(mesh: MeshBuilder, layers: readonly Layer[]) {
    this.#mesh = mesh;
    this.#layers = layers;
    layers.forEach((layer, number) => {
      const { positions: p, normals, index } = mesh.shape(layer);
      for (let i = 0; i < index.length; i += 3) {
        const [a = 0, b = 0, c = 0] = [index[i], index[i + 1], index[i + 2]];
        // Walls and undersides have no place on a map.
        if ((normals[a * 3 + 1] ?? 0) < 0.3 && (normals[b * 3 + 1] ?? 0) < 0.3) continue;
        const xs = [p[a * 3] ?? 0, p[b * 3] ?? 0, p[c * 3] ?? 0];
        const zs = [p[a * 3 + 2] ?? 0, p[b * 3 + 2] ?? 0, p[c * 3 + 2] ?? 0];
        const first = cellOf(Math.min(...xs), Math.min(...zs));
        const last = cellOf(Math.max(...xs), Math.max(...zs));
        const width = (last - first) % COLUMNS;
        for (let row = first; row <= last; row += COLUMNS) {
          for (let cell = row; cell <= row + width; cell++) {
            const list = this.#cells.get(cell);
            if (list) list.push(number * 2 ** 24 + i / 3);
            else this.#cells.set(cell, [number * 2 ** 24 + i / 3]);
          }
        }
      }
    });
  }

  /** Every surface at a place, one above the other or side by side at a joint. */
  visit(x: number, z: number, hit: (y: number, layer: Layer, piece: string) => void): void {
    for (const entry of this.#cells.get(cellOf(x, z)) ?? []) {
      const layer = this.#layers[Math.floor(entry / 2 ** 24)];
      if (!layer) continue;
      const triangle = entry % 2 ** 24;
      const { positions: p, index } = this.#mesh.shape(layer);
      const [a = 0, b = 0, c = 0] = [index[triangle * 3], index[triangle * 3 + 1], index[triangle * 3 + 2]];
      const [ax, az] = [p[a * 3] ?? 0, p[a * 3 + 2] ?? 0];
      const [ux, uz] = [(p[b * 3] ?? 0) - ax, (p[b * 3 + 2] ?? 0) - az];
      const [vx, vz] = [(p[c * 3] ?? 0) - ax, (p[c * 3 + 2] ?? 0) - az];
      const size = ux * vz - uz * vx;
      if (Math.abs(size) < 1e-9) continue;
      const s = ((x - ax) * vz - (z - az) * vx) / size;
      const t = (ux * (z - az) - uz * (x - ax)) / size;
      const edge = 1e-4;
      if (s < -edge || t < -edge || s + t > 1 + edge) continue;
      const y0 = p[a * 3 + 1] ?? 0;
      hit(
        y0 + s * ((p[b * 3 + 1] ?? 0) - y0) + t * ((p[c * 3 + 1] ?? 0) - y0),
        layer,
        this.#mesh.pieces[this.#mesh.owners.get(layer)?.[triangle] ?? 0] ?? '',
      );
    }
  }

  at(x: number, z: number): Hit[] {
    const hits: Hit[] = [];
    this.visit(x, z, (y, layer, piece) => hits.push({ y, layer, piece }));
    return hits;
  }

  /** The highest surface that is no higher than `ceiling`. */
  heightAt(x: number, z: number, ceiling = Infinity): number | undefined {
    let best: number | undefined;
    this.visit(x, z, (y) => {
      if (y <= ceiling && (best === undefined || y > best)) best = y;
    });
    return best;
  }
}

/** What people and vehicles can stand on. */
export const GROUND_LAYERS: readonly Layer[] = [
  'asphalt', 'asphalt-worn', 'asphalt-footway', 'paving-slabs', 'paving-granite', 'concrete-ground', 'tactile-paving', 'grass', 'grass-rough',
];
