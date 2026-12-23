import {
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Matrix4,
  Sphere,
  Vector3,
  type PerspectiveCamera,
} from 'three/webgpu';
import { NEAR } from './format.ts';
import type { HeightField } from './heights.ts';

/** Slices around the map, like those of a cake. */
export const SECTORS = 32;
/** Parts of a slice from the inside to the outside, each with its own bounds. */
const RINGS = 6;

/**
 * The hills beyond the map, with a hole where the near ground is. The triangles are sorted by
 * direction and listed twice, so that any run of slices, even one that passes the first slice again,
 * is one draw call.
 */
export class Backdrop {
  readonly geometry = new BufferGeometry();
  /** `RINGS` for each slice. An empty part has a negative radius, and is never in view. */
  readonly #bounds: readonly Sphere[];
  /** Where each slice starts in the index, for both rounds, and the end. */
  readonly #starts: readonly number[];
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();

  constructor({ values, shape }: HeightField) {
    const { columns, rows, step, minX, minZ } = shape;
    const positions = new Float32Array(columns * rows * 3);
    const slices: number[][] = Array.from({ length: SECTORS }, () => []);
    const corners: Vector3[][] = Array.from({ length: SECTORS * RINGS }, () => []);
    const west = (NEAR.minX - minX) / step;
    const north = (NEAR.minZ - minZ) / step;
    const east = west + ((NEAR.columns - 1) * NEAR.step) / step;
    const south = north + ((NEAR.rows - 1) * NEAR.step) / step;
    const middleX = (columns - 1) / 2;
    const middleZ = (rows - 1) / 2;
    const reach = Math.hypot(middleX, middleZ);
    const point = (i: number): Vector3 => new Vector3().fromArray(positions, i * 3);

    for (let row = 0, i = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++, i++) {
        positions.set([minX + column * step, values[i] ?? 0, minZ + row * step], i * 3);
      }
    }
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        if (column >= west && column < east && row >= north && row < south) continue;
        const i = row * columns + column;
        const x = column + 0.5 - middleX;
        const z = row + 0.5 - middleZ;
        const sector = Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * SECTORS) % SECTORS;
        const ring = Math.min(RINGS - 1, Math.floor((Math.hypot(x, z) / reach) * RINGS));
        slices[sector]?.push(i, i + columns, i + 1, i + 1, i + columns, i + columns + 1);
        corners[sector * RINGS + ring]?.push(point(i), point(i + 1), point(i + columns), point(i + columns + 1));
      }
    }

    this.#bounds = corners.map((points) =>
      points.length > 0 ? new Sphere().setFromPoints(points) : new Sphere().makeEmpty(),
    );
    const starts = [0];
    for (const slice of [...slices, ...slices]) starts.push((starts.at(-1) ?? 0) + slice.length);
    this.#starts = starts;
    const once = slices.flat();
    const index = new Uint32Array(once.length * 2);
    index.set(once);
    this.geometry.setAttribute('position', new BufferAttribute(positions, 3));
    this.geometry.setIndex(new BufferAttribute(index.subarray(0, once.length), 1));
    this.geometry.computeVertexNormals();
    index.copyWithin(once.length, 0, once.length);
    this.geometry.setIndex(new BufferAttribute(index, 1));
  }

  /** Draws only the slices in front of a camera whose matrices are up to date. */
  update(camera: PerspectiveCamera): void {
    this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.#frustum.setFromProjectionMatrix(this.#matrix, camera.coordinateSystem);
    // The longest run out of view, found by going round twice. The rest is drawn.
    let gap = 0;
    let gapEnd = 0;
    let run = 0;
    for (let i = 0; i < SECTORS * 2; i++) {
      run = this.#inView(i % SECTORS) ? 0 : run + 1;
      if (run > gap) {
        gap = run;
        gapEnd = i + 1;
      }
    }
    const shown = SECTORS - Math.min(gap, SECTORS);
    const first = gapEnd % SECTORS;
    const start = this.#starts[first] ?? 0;
    this.geometry.setDrawRange(start, (this.#starts[first + shown] ?? start) - start);
  }

  #inView(sector: number): boolean {
    for (let ring = 0; ring < RINGS; ring++) {
      const sphere = this.#bounds[sector * RINGS + ring];
      if (sphere && !sphere.isEmpty() && this.#frustum.intersectsSphere(sphere)) return true;
    }
    return false;
  }
}
