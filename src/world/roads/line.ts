/** A line through the world that knows its height, such as the middle of a road. */
import type { Point } from '../../../tools/map/types.ts';

export type Support = 'ground' | 'bridge' | 'tunnel';

/** One line of `data/terrain/profiles.json`: x, z, height and what carries it. */
export type ProfileSample = readonly (number | string)[];

export interface Spot {
  x: number;
  y: number;
  z: number;
  /** Unit vector along the line. */
  tx: number;
  tz: number;
}

export class Line {
  readonly length: number;
  /** Metres along the line of each of its points. */
  readonly stops: readonly number[];
  readonly #x: number[];
  readonly #y: number[];
  readonly #z: number[];
  /** Direction and slope at each point. */
  readonly #tx: number[] = [];
  readonly #tz: number[] = [];
  readonly #grade: number[] = [];
  readonly #support: Support[];

  constructor(samples: readonly ProfileSample[]) {
    this.#x = samples.map(([x]) => Number(x));
    this.#z = samples.map(([, z]) => Number(z));
    this.#y = samples.map(([, , y]) => Number(y));
    this.#support = samples.map((sample) => sample[3] as Support);
    const stops = [0];
    for (let i = 1; i < samples.length; i++) stops.push((stops[i - 1] ?? 0) + this.#gap(i - 1, i));
    this.stops = stops;
    this.length = stops.at(-1) ?? 0;
    const last = samples.length - 1;
    for (let i = 0; i <= last; i++) {
      const [before, after] = [Math.max(0, i - 1), Math.min(last, i + 1)];
      const [inX, inZ] = this.#way(before, i === 0 ? 1 : i);
      const [outX, outZ] = this.#way(i === last ? last - 1 : i, after);
      const size = Math.hypot(inX + outX, inZ + outZ) || 1;
      this.#tx.push((inX + outX) / size);
      this.#tz.push((inZ + outZ) / size);
      const rise = (this.#y[after] ?? 0) - (this.#y[before] ?? 0);
      this.#grade.push(rise / Math.max(0.01, (stops[after] ?? 0) - (stops[before] ?? 0)));
    }
  }

  #gap(a: number, b: number): number {
    return Math.hypot((this.#x[b] ?? 0) - (this.#x[a] ?? 0), (this.#z[b] ?? 0) - (this.#z[a] ?? 0));
  }

  #way(a: number, b: number): Point {
    const length = this.#gap(a, b) || 1;
    return [((this.#x[b] ?? 0) - (this.#x[a] ?? 0)) / length, ((this.#z[b] ?? 0) - (this.#z[a] ?? 0)) / length];
  }

  #segment(along: number): number {
    let low = 0;
    let high = this.stops.length - 2;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.stops[middle] ?? 0) <= along) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** Past either end the line goes straight on, and level. */
  at(along: number): Spot {
    const s = Math.min(this.length, Math.max(0, along));
    const i = this.#segment(s);
    const from = this.stops[i] ?? 0;
    const span = Math.max(1e-6, (this.stops[i + 1] ?? 0) - from);
    const t = (s - from) / span;
    const mix = (values: readonly number[]): number => (values[i] ?? 0) * (1 - t) + (values[i + 1] ?? 0) * t;
    const [tx, tz] = [mix(this.#tx), mix(this.#tz)];
    const size = Math.hypot(tx, tz) || 1;
    // A cubic through the samples, so that the slope does not jump from one to the next.
    const [y0, y1] = [this.#y[i] ?? 0, this.#y[i + 1] ?? 0];
    const [g0, g1] = [(this.#grade[i] ?? 0) * span, (this.#grade[i + 1] ?? 0) * span];
    const y = y0 + t * (g0 + t * (3 * (y1 - y0) - 2 * g0 - g1 + t * (2 * (y0 - y1) + g0 + g1)));
    const past = along - s;
    return { x: mix(this.#x) + (tx / size) * past, y, z: mix(this.#z) + (tz / size) * past, tx: tx / size, tz: tz / size };
  }

  /** What carries the stretch around a place. Anything but ground wins. */
  supportAt(along: number): Support {
    const i = this.#segment(Math.min(this.length, Math.max(0, along)));
    const [a = 'ground', b = 'ground'] = [this.#support[i], this.#support[i + 1]];
    return a === 'ground' ? b : a;
  }

  /** The nearest place on the line between two distances along it: how far along, and how far to its left. */
  project(x: number, z: number, from = 0, to = this.length): { along: number; left: number } {
    let best = Infinity;
    let along = 0;
    let left = 0;
    const last = this.#segment(to);
    for (let i = this.#segment(from); i <= last; i++) {
      const [ax, az] = [this.#x[i] ?? 0, this.#z[i] ?? 0];
      const [dx, dz] = [(this.#x[i + 1] ?? 0) - ax, (this.#z[i + 1] ?? 0) - az];
      const squared = dx * dx + dz * dz || 1;
      const t = ((x - ax) * dx + (z - az) * dz) / squared;
      // The first and last pieces go on for ever.
      const inside = Math.max(i === 0 ? -Infinity : 0, Math.min(i === this.stops.length - 2 ? Infinity : 1, t));
      const away = Math.hypot(x - ax - dx * inside, z - az - dz * inside);
      if (away >= best) continue;
      best = away;
      const length = Math.sqrt(squared);
      along = (this.stops[i] ?? 0) + inside * length;
      left = Math.sign((x - ax) * dz - (z - az) * dx) * away;
    }
    return { along, left };
  }
}
