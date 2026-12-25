/** Heights of the ground for models that are draped over it. */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { NEAR, unpack } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';

export interface Grid {
  /** World metres of the first height, and how far apart they are. */
  x: number;
  z: number;
  step: number;
  columns: number;
  lines: number;
}

/** The files that hold heights, and the places in each. */
export const SLOPES: Record<string, Record<string, Grid>> = {
  // As fine as the terrain, so that the grass lies on it without a gap.
  'tools/blender/landmarks/north/course.json': {
    home: { x: 1050, z: -796, step: 2, columns: 31, lines: 68 },
    short: { x: 1098, z: -790, step: 2, columns: 24, lines: 72 },
    long: { x: 1200, z: -664, step: 2, columns: 61, lines: 62 },
    lawn: { x: 966, z: -566, step: 2, columns: 39, lines: 31 },
  },
  'tools/blender/landmarks/north/barracks.json': {
    barracks: { x: 440, z: -682, step: 2, columns: 28, lines: 26 },
  },
};

/** The text of such a file: rows from north to south, in centimetres. */
export function slopesOf(grids: Record<string, Grid>): string {
  const field = new HeightField(NEAR, unpack(new Uint8Array(inflateRawSync(readFileSync('data/terrain/heights.bin')))).near);
  const entries = Object.entries(grids).map(([name, { x, z, step, columns, lines }]) => {
    const rows = Array.from({ length: lines }, (_, j) => Array.from({ length: columns }, (__, i) => Math.round(field.heightAt(x + i * step, z + j * step) * 100)));
    return `"${name}": { "x": ${String(x)}, "z": ${String(z)}, "step": ${String(step)}, "rows": [\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n] }`;
  });
  return `{\n${entries.join(',\n')}\n}\n`;
}
