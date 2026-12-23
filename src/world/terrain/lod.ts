import { Frustum, Matrix4, Sphere, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { CHUNK_COLUMNS, CHUNK_ROWS, CHUNK_SIZE } from './format.ts';
import type { HeightField } from './heights.ts';

/** Squares along a chunk's side at full detail. Each level has half as many as the one before. */
export const CHUNK_CELLS = 64;
export const LEVELS = 5;
/** How far a simpler level may be from the true ground, per metre of distance: about a pixel. */
const TOLERANCE = 0.002;
/** Chunks this close are drawn even behind the camera, because their shadows may be in view. */
const ALWAYS_DRAWN = 200;

/** Numbers per chunk in a `ChunkList`: the first sample's column and row, and the skirt's depth. */
export const STRIDE = 3;

/** The chunks to draw at one level of detail. */
export interface ChunkList {
  readonly data: Float32Array;
  count: number;
}

/** The largest height difference between the full grid and one that uses every `step`th sample. */
function errorOf(field: HeightField, firstColumn: number, firstRow: number, step: number): number {
  let worst = 0;
  for (let row = 0; row < CHUNK_CELLS; row += step) {
    for (let column = 0; column < CHUNK_CELLS; column += step) {
      const x = firstColumn + column;
      const z = firstRow + row;
      const nw = field.sample(x, z);
      const ne = field.sample(x + step, z);
      const sw = field.sample(x, z + step);
      const se = field.sample(x + step, z + step);
      for (let j = 0; j <= step; j++) {
        for (let i = 0; i <= step; i++) {
          const u = i / step;
          const v = j / step;
          const flat =
            u + v <= 1 ? nw + u * (ne - nw) + v * (sw - nw) : se + (1 - u) * (sw - se) + (1 - v) * (ne - se);
          worst = Math.max(worst, Math.abs(field.sample(x + i, z + j) - flat));
        }
      }
    }
  }
  return worst;
}

/** Decides which chunks are drawn, and how finely. */
export class ChunkSelector {
  readonly lists: readonly ChunkList[];
  readonly #spheres: Sphere[] = [];
  /** `LEVELS` values per chunk. */
  readonly #errors: Float32Array;
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #eye = new Vector3();

  constructor(field: HeightField) {
    const count = CHUNK_COLUMNS * CHUNK_ROWS;
    this.lists = Array.from({ length: LEVELS }, () => ({ data: new Float32Array(count * STRIDE), count: 0 }));
    this.#errors = new Float32Array(count * LEVELS);
    const { minX, minZ } = field.shape;
    for (let chunk = 0; chunk < count; chunk++) {
      const column = chunk % CHUNK_COLUMNS;
      const row = Math.floor(chunk / CHUNK_COLUMNS);
      let low = Infinity;
      let high = -Infinity;
      for (let j = 0; j <= CHUNK_CELLS; j++) {
        for (let i = 0; i <= CHUNK_CELLS; i++) {
          const height = field.sample(column * CHUNK_CELLS + i, row * CHUNK_CELLS + j);
          low = Math.min(low, height);
          high = Math.max(high, height);
        }
      }
      const centre = new Vector3(
        minX + (column + 0.5) * CHUNK_SIZE,
        (low + high) / 2,
        minZ + (row + 0.5) * CHUNK_SIZE,
      );
      this.#spheres.push(new Sphere(centre, Math.hypot(CHUNK_SIZE / 2, CHUNK_SIZE / 2, (high - low) / 2)));
      for (let level = 1; level < LEVELS; level++) {
        this.#errors[chunk * LEVELS + level] = errorOf(field, column * CHUNK_CELLS, row * CHUNK_CELLS, 2 ** level);
      }
    }
  }

  /** Fills `lists` for a camera whose matrices are up to date. */
  select(camera: PerspectiveCamera): void {
    this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.#frustum.setFromProjectionMatrix(this.#matrix, camera.coordinateSystem);
    this.#eye.setFromMatrixPosition(camera.matrixWorld);
    // A narrow view magnifies errors. 1.7 matches the usual 60 degrees.
    const tolerance = (TOLERANCE * 1.7) / camera.projectionMatrix.elements[5];
    for (const list of this.lists) list.count = 0;

    for (let chunk = 0; chunk < this.#spheres.length; chunk++) {
      const sphere = this.#spheres[chunk];
      if (!sphere) continue;
      const distance = Math.max(0, sphere.center.distanceTo(this.#eye) - sphere.radius);
      if (distance > ALWAYS_DRAWN && !this.#frustum.intersectsSphere(sphere)) continue;
      let level = LEVELS - 1;
      while (level > 0 && (this.#errors[chunk * LEVELS + level] ?? 0) > distance * tolerance) level--;
      const list = this.lists[level];
      if (!list) continue;
      const at = list.count * STRIDE;
      list.data[at] = (chunk % CHUNK_COLUMNS) * CHUNK_CELLS;
      list.data[at + 1] = Math.floor(chunk / CHUNK_COLUMNS) * CHUNK_CELLS;
      // Deep enough for the worst gap to a neighbour, which may be a chunk further away.
      list.data[at + 2] = 0.1 + 2 * tolerance * (distance + 3 * sphere.radius);
      list.count++;
    }
  }
}
