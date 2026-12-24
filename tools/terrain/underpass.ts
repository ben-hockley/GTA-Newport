/**
 * Subways for people on foot. The terrain has no holes, so it has a trench where one runs, also under the road above.
 * The models in `tools/blender/landmarks/underpass.py` line it and cover its edges.
 */
import type { GridShape } from '../../src/world/terrain/format.ts';

export interface Underpass {
  id: string;
  /** Both ends. They lie on the grid's lines, and so does the way between them. */
  from: [x: number, z: number];
  to: [x: number, z: number];
  /** Heights of the floor by metres from `from`. The trench runs from the first to the last. */
  floor: [along: number, y: number][];
}

/** How far the ground stays below the floor, with room for paving. */
const BELOW = 0.5;
/** Half the width in which the ground is lowered. The banks take one more step of the grid on each side. */
const HALF = 2;

/** Height of the floor, or undefined beyond its ends. */
export function floorAt({ floor }: Pick<Underpass, 'floor'>, along: number): number | undefined {
  for (let i = 1; i < floor.length; i++) {
    const [[a, ya] = [0, 0], [b, yb] = [0, 0]] = [floor[i - 1], floor[i]];
    if (along >= a && along <= b) return ya + ((yb - ya) * (along - a)) / (b - a);
  }
  return undefined;
}

/** Changes `heights`. Call it last, because roads fill the ground beneath them. */
export function digUnderpass(heights: Float32Array, { minX, minZ, step, columns, rows }: GridShape, underpass: Underpass): void {
  const [[x0, z0], [x1, z1]] = [underpass.from, underpass.to];
  const length = Math.hypot(x1 - x0, z1 - z0);
  const [tx, tz] = [(x1 - x0) / length, (z1 - z0) / length];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [dx, dz] = [minX + column * step - x0, minZ + row * step - z0];
      if (Math.abs(dx * tz - dz * tx) > HALF + 1e-6) continue;
      const floor = floorAt(underpass, dx * tx + dz * tz);
      const i = row * columns + column;
      if (floor !== undefined) heights[i] = Math.min(heights[i] ?? 0, floor - BELOW);
    }
  }
}
