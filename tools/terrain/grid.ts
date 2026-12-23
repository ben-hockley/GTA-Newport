import type { GridShape } from '../../src/world/terrain/format.ts';

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 up to `from`, 1 past `to`, and smooth in between. */
export function smoothstep(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Fills a grid by calling `value` at every sample. */
export function fill(shape: GridShape, value: (x: number, z: number, i: number) => number): Float32Array {
  const { minX, minZ, step, columns, rows } = shape;
  const out = new Float32Array(columns * rows);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i++) {
      out[i] = value(minX + column * step, minZ + row * step, i);
    }
  }
  return out;
}

function blurLines(
  from: Float32Array,
  to: Float32Array,
  lines: number,
  length: number,
  lineStep: number,
  step: number,
  radius: number,
): void {
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep;
    const at = (i: number): number => from[start + clamp(i, 0, length - 1) * step] ?? 0;
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      to[start + i * step] = sum / (2 * radius + 1);
      sum += at(i + radius + 1) - at(i - radius);
    }
  }
}

/** Close to a Gaussian blur, made from three box blurs. `sigma` is in metres. */
export function blur(values: Float32Array, { columns, rows, step }: GridShape, sigma: number): Float32Array {
  const radius = Math.max(1, Math.round((Math.sqrt(4 * (sigma / step) ** 2 + 1) - 1) / 2));
  const current = values.slice();
  const other = new Float32Array(values.length);
  for (let pass = 0; pass < 3; pass++) {
    blurLines(current, other, rows, columns, columns, 1, radius);
    blurLines(other, current, columns, rows, 1, columns, radius);
  }
  return current;
}

/** Replaces every `NaN` with a smooth guess from the values around it, near ones first. */
export function fillGaps(values: Float32Array, columns: number, rows: number): void {
  if (!values.some(Number.isNaN)) return;
  if (columns <= 1 && rows <= 1) {
    values.fill(0);
    return;
  }
  const halfColumns = Math.ceil(columns / 2);
  const halfRows = Math.ceil(rows / 2);
  const half = new Float32Array(halfColumns * halfRows);
  for (let row = 0; row < halfRows; row++) {
    for (let column = 0; column < halfColumns; column++) {
      let sum = 0;
      let count = 0;
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const x = column * 2 + dx;
        const z = row * 2 + dz;
        const value = x < columns && z < rows ? (values[z * columns + x] ?? NaN) : NaN;
        if (Number.isNaN(value)) continue;
        sum += value;
        count++;
      }
      half[row * halfColumns + column] = count > 0 ? sum / count : NaN;
    }
  }
  fillGaps(half, halfColumns, halfRows);
  const coarse = (column: number, row: number): number =>
    half[clamp(row, 0, halfRows - 1) * halfColumns + clamp(column, 0, halfColumns - 1)] ?? 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column;
      if (!Number.isNaN(values[i])) continue;
      const x = (column - 0.5) / 2;
      const z = (row - 0.5) / 2;
      const c = Math.floor(x);
      const r = Math.floor(z);
      values[i] = mix(
        mix(coarse(c, r), coarse(c + 1, r), x - c),
        mix(coarse(c, r + 1), coarse(c + 1, r + 1), x - c),
        z - r,
      );
    }
  }
}
