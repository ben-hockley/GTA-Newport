import type { GridShape } from './format.ts';

/** Looks up heights exactly as they are drawn and as physics sees them. */
export class HeightField {
  readonly shape: GridShape;
  readonly values: Float32Array;

  constructor(shape: GridShape, values: Float32Array) {
    this.shape = shape;
    this.values = values;
  }

  /** The height at a sample. Outside the grid, the nearest one counts. */
  sample(column: number, row: number): number {
    const { columns, rows } = this.shape;
    const x = Math.min(Math.max(column, 0), columns - 1);
    const z = Math.min(Math.max(row, 0), rows - 1);
    return this.values[z * columns + x] ?? 0;
  }

  /** The height of the ground, in metres. Each square is two triangles that meet along the line from its north-east to its south-west corner. */
  heightAt(x: number, z: number): number {
    const { minX, minZ, step, columns, rows } = this.shape;
    const across = (x - minX) / step;
    const down = (z - minZ) / step;
    const column = Math.min(Math.max(Math.floor(across), 0), columns - 2);
    const row = Math.min(Math.max(Math.floor(down), 0), rows - 2);
    const u = Math.min(Math.max(across - column, 0), 1);
    const v = Math.min(Math.max(down - row, 0), 1);
    const ne = this.sample(column + 1, row);
    const sw = this.sample(column, row + 1);
    if (u + v <= 1) {
      const nw = this.sample(column, row);
      return nw + u * (ne - nw) + v * (sw - nw);
    }
    const se = this.sample(column + 1, row + 1);
    return se + (1 - u) * (sw - se) + (1 - v) * (ne - se);
  }
}
