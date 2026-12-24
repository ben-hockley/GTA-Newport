/** Builds things that the building generator does not make, out of blocks. What is drawn and what is solid are the same blocks. */
import type { MaterialName } from '../../../engine/materials.ts';

/** A library material, its colour if not its own, or one of this folder's own. */
export type Finish = MaterialName | `${MaterialName} ${string}` | 'clear-glass' | 'light-tube' | 'lit-sign';

/** One solid block in world metres. */
export interface Block {
  x: number;
  y: number;
  z: number;
  /** Half its size. */
  hx: number;
  hy: number;
  hz: number;
  /** x, y, z and w of its turn. */
  turn: readonly [number, number, number, number];
}

export interface Batch {
  position: number[];
  normal: number[];
  uv: number[];
}

type Triple = readonly [number, number, number];
type Range = readonly [low: number, high: number];

const add = (a: Triple, b: Triple, k = 1): Triple => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: Triple, b: Triple): Triple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export interface BoxOptions {
  /** Something to look at only. */
  ghost?: boolean;
  /** Something to bump into only. */
  hidden?: boolean;
}

/** Collects blocks. Each has its place in a frame of its own: see `at`. */
export class Works {
  readonly batches = new Map<Finish, Batch>();
  readonly blocks: Block[] = [];

  /** A frame with its origin at a place. x runs along `heading`, z to the right of it and y up. */
  at(origin: Triple, heading: readonly [x: number, z: number]): Frame {
    return new Frame(this, origin, heading);
  }

  batch(finish: Finish): Batch {
    let batch = this.batches.get(finish);
    if (!batch) this.batches.set(finish, (batch = { position: [], normal: [], uv: [] }));
    return batch;
  }
}

export class Frame {
  readonly #works: Works;
  readonly #origin: Triple;
  readonly #along: Triple;
  readonly #aside: Triple;

  constructor(works: Works, origin: Triple, [hx, hz]: readonly [number, number]) {
    const size = Math.hypot(hx, hz) || 1;
    this.#works = works;
    this.#origin = origin;
    this.#along = [hx / size, 0, hz / size];
    this.#aside = [-hz / size, 0, hx / size];
  }

  world(x: number, y: number, z: number): Triple {
    return add(add(add(this.#origin, this.#along, x), [0, 1, 0], y), this.#aside, z);
  }

  heading(x: number, z: number): [number, number] {
    return [this.#along[0] * x + this.#aside[0] * z, this.#along[2] * x + this.#aside[2] * z];
  }

  box(finish: Finish, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, options: BoxOptions = {}): void {
    const middle = this.world((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.#block(finish, middle, [this.#along, [0, 1, 0], this.#aside], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], y0, options);
  }

  /**
   * A straight piece from one point to another, `width` across and `depth` thick. Its middle line lies
   * on the points, or its top with `top`. Good for ramps, rails and beams.
   */
  beam(finish: Finish, from: Triple, to: Triple, width: number, depth: number, { top = false, ...options }: BoxOptions & { top?: boolean } = {}): void {
    const [a, b] = [this.world(...from), this.world(...to)];
    const way = add(b, a, -1);
    const length = Math.hypot(...way);
    if (length < 1e-6) return;
    const along: Triple = [way[0] / length, way[1] / length, way[2] / length];
    const flat = Math.hypot(along[0], along[2]);
    const aside: Triple = flat < 1e-4 ? this.#aside : [-along[2] / flat, 0, along[0] / flat];
    const up = cross(aside, along);
    const middle = add(add(a, way, 0.5), up, top ? -depth / 2 : 0);
    this.#block(finish, middle, [along, up, aside], [length / 2, depth / 2, width / 2], 0, options);
  }

  #block(finish: Finish, [x, y, z]: Triple, axes: readonly [Triple, Triple, Triple], half: Triple, foot: number, { ghost = false, hidden = false }: BoxOptions): void {
    if (!ghost) this.#works.blocks.push({ x, y, z, hx: half[0], hy: half[1], hz: half[2], turn: quaternion(axes) });
    if (hidden) return;
    const { position, normal, uv } = this.#works.batch(finish);
    for (const [n, u, v] of [[0, 2, 1], [1, 0, 2], [2, 0, 1]] as const) {
      for (const side of [1, -1] as const) {
        const [hn, hu, hv] = [half[n], half[u], half[v]];
        const centre = add([x, y, z], axes[n], side * hn);
        const corner = (i: number, j: number): void => {
          position.push(...add(add(centre, axes[u], i * hu), axes[v], j * hv));
          normal.push(axes[n][0] * side, axes[n][1] * side, axes[n][2] * side);
          // On upright faces v is the height above the frame's floor, where the grime gathers. Tops and undersides have none.
          uv.push(i * hu + x + z, v === 1 ? foot + (j + 1) * hv : 20 + j * hv + z);
        };
        // Anticlockwise as seen from outside. The axes are right-handed, so x and z turn the other way round from the rest.
        const turned = (n === 2 ? 1 : -1) * side > 0;
        const [q, r] = turned ? [1, -1] : [-1, 1];
        corner(-1, -1);
        corner(q, r);
        corner(1, 1);
        corner(-1, -1);
        corner(1, 1);
        corner(r, q);
      }
    }
  }
}

function quaternion([a, b, c]: readonly [Triple, Triple, Triple]): [number, number, number, number] {
  // From the rotation matrix whose columns are the three axes.
  const trace = a[0] + b[1] + c[2];
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return [(b[2] - c[1]) / s, (c[0] - a[2]) / s, (a[1] - b[0]) / s, s / 4];
  }
  if (a[0] > b[1] && a[0] > c[2]) {
    const s = Math.sqrt(1 + a[0] - b[1] - c[2]) * 2;
    return [s / 4, (b[0] + a[1]) / s, (c[0] + a[2]) / s, (b[2] - c[1]) / s];
  }
  if (b[1] > c[2]) {
    const s = Math.sqrt(1 + b[1] - a[0] - c[2]) * 2;
    return [(b[0] + a[1]) / s, s / 4, (c[1] + b[2]) / s, (c[0] - a[2]) / s];
  }
  const s = Math.sqrt(1 + c[2] - a[0] - b[1]) * 2;
  return [(c[0] + a[2]) / s, (c[1] + b[2]) / s, s / 4, (a[1] - b[0]) / s];
}
