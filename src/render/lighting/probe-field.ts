/** The baked probes around the camera, joined into one block and blended for the time of day. */
import type { Vec3 } from '../../engine/contracts.ts';
import { FLOATS, HEIGHTS, type ProbeChunk, SPACING, SUNS } from './probe-bake.ts';

/** Probes along a side of the block: three chunks of 128 m. */
export const WINDOW = 48;
const LAYERS = HEIGHTS.length;

/** Which two baked suns lie on either side of an hour, and how far between them it is. */
export function sunsAt(hours: number, baked: readonly number[]): { from: number; to: number; share: number } {
  const last = baked.length - 1;
  const next = baked.findIndex((hour) => hour >= hours);
  if (next === 0 || last < 1) return { from: 0, to: 0, share: 0 };
  if (next < 0) return { from: last, to: last, share: 0 };
  const [a = 0, b = 1] = [baked[next - 1], baked[next]];
  return { from: next - 1, to: next, share: (hours - a) / (b - a) };
}

export class ProbeField {
  /** By row, then height, then column, which is how a 3D texture with y upwards lies in memory. */
  readonly sky = new Float32Array(WINDOW * WINDOW * LAYERS * 4);
  readonly sun = new Float32Array(WINDOW * WINDOW * LAYERS * 4);
  readonly ground = new Float32Array(WINDOW * WINDOW);
  /** World position of the block's north-west corner. */
  readonly corner = { x: NaN, z: NaN };
  readonly #chunks = new Map<string, ProbeChunk>();
  #changed = true;
  #hour = NaN;

  get empty(): boolean {
    return this.#chunks.size === 0;
  }

  add(chunk: ProbeChunk): void {
    this.#chunks.set(chunk.id, chunk);
    this.#changed = true;
  }

  remove(id: string): void {
    if (this.#chunks.delete(id)) this.#changed = true;
  }

  clear(): void {
    this.#chunks.clear();
    this.#changed = true;
  }

  /** `baked` holds the hours of the baked suns. Returns whether the arrays changed. */
  update(eye: Readonly<Vec3>, hours: number, baked: readonly number[]): boolean {
    // Moves in big steps, and only once the camera is well away from the middle.
    const middle = (WINDOW * SPACING) / 2;
    const off = Math.max(Math.abs(eye.x - this.corner.x - middle), Math.abs(eye.z - this.corner.z - middle));
    if (!(off < middle * 0.3)) {
      this.corner.x = Math.round((eye.x - middle) / 32) * 32;
      this.corner.z = Math.round((eye.z - middle) / 32) * 32;
      this.#changed = true;
    }
    if (!this.#changed && Math.abs(hours - this.#hour) < 0.04) return false;
    this.#changed = false;
    this.#hour = hours;
    this.#fill(hours, baked);
    return true;
  }

  #fill(hours: number, baked: readonly number[]): void {
    const { sky, sun, ground } = this;
    sun.fill(0);
    ground.fill(0);
    for (let i = 0; i < sky.length; i++) sky[i] = i % 4 === 0 ? 1 : 0;
    const { from, to, share } = sunsAt(hours, baked);
    const [fromAt, toAt] = [4 + Math.min(from, SUNS - 1) * 4, 4 + Math.min(to, SUNS - 1) * 4];
    const [left, top] = [this.corner.x / SPACING, this.corner.z / SPACING];
    for (const chunk of this.#chunks.values()) {
      for (let r = 0; r < chunk.side; r++) {
        const row = chunk.row + r - top;
        if (row < 0 || row >= WINDOW) continue;
        for (let c = 0; c < chunk.side; c++) {
          const column = chunk.column + c - left;
          if (column < 0 || column >= WINDOW) continue;
          ground[row * WINDOW + column] = chunk.ground[r * chunk.side + c] ?? 0;
          for (let layer = 0; layer < LAYERS; layer++) {
            const source = ((layer * chunk.side + r) * chunk.side + c) * FLOATS;
            const target = ((row * LAYERS + layer) * WINDOW + column) * 4;
            for (let i = 0; i < 4; i++) {
              sky[target + i] = chunk.light[source + i] ?? 0;
              sun[target + i] = (chunk.light[source + fromAt + i] ?? 0) * (1 - share) + (chunk.light[source + toAt + i] ?? 0) * share;
            }
          }
        }
      }
    }
  }
}
