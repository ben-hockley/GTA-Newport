/**
 * How far each place on a car has been pushed in: a grid of points round the car, each with a distance in metres. The
 * graphics card moves every vertex by what lies between the eight points around it, so one grid does for every part and
 * every level of detail. All zeros is the car as it was built.
 */
import type { Vec3 } from '../../engine/contracts.ts';

/** Points across, up and along. */
export const GRID = { x: 8, y: 6, z: 16 } as const;
export const POINTS = GRID.x * GRID.y * GRID.z;
/** East, up, south, and how creased the metal is there, from 0 to 1. */
export const CHANNELS = 4;

/** Two neighbours may come this much closer than they were, as a share, before the metal would go through itself. */
const SQUEEZE = 0.68;
/** Or go this much further apart, or past each other. */
const [STRETCH, SHEAR] = [0.3, 0.6];
const PASSES = 6;
/** Metres that an end, a side and the roof may be pushed in. The people inside need some room. */
const [END, SIDE, ROOF] = [0.62, 0.17, 0.2];

export interface CarBox {
  readonly width: number;
  readonly height: number;
  readonly length: number;
  /** Where the bonnet ends and the boot begins. */
  readonly cabin: { readonly front: number; readonly rear: number };
}

/** What it was hit by, as a box in the space of the car, and which way that pushed, as a unit vector. */
export interface Blow {
  readonly low: Readonly<Vec3>;
  readonly high: Readonly<Vec3>;
  readonly way: Readonly<Vec3>;
  /** Metres. */
  readonly depth: number;
  /** Metres around the box that go with it. */
  readonly reach: number;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** From -1 to 1, always the same for a point, a direction and a car. */
function rough(point: number, salt: number): number {
  let h = Math.imul(point + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 31 - 1;
}

export class Crush {
  readonly values = new Float32Array(POINTS * CHANNELS);
  /** Goes up with every change. */
  version = 0;
  /** Nothing has been pushed in. */
  whole = true;
  readonly box: CarBox;
  readonly #seed: number;
  /** Metres between two points. */
  readonly #step: readonly [number, number, number];
  readonly #limits = new Float32Array(POINTS);

  constructor(box: CarBox, seed = 0) {
    this.box = box;
    this.#seed = seed;
    this.#step = [box.width / (GRID.x - 1), box.height / (GRID.y - 1), box.length / (GRID.z - 1)];
    this.#eachPoint((i, _, y, z) => {
      const { cabin, length, height } = box;
      const end = z < cabin.front ? (cabin.front - z) / (cabin.front + length / 2) : z > cabin.rear ? (z - cabin.rear) / Math.max(0.05, length / 2 - cabin.rear) : 0;
      const middle = y > height * 0.7 ? ROOF : SIDE;
      this.#limits[i] = middle + (END - middle) * clamp(end * 1.15, 0, 1) ** 0.8;
    });
  }

  #eachPoint(visit: (point: number, x: number, y: number, z: number) => void): void {
    const [dx, dy, dz] = this.#step;
    let i = 0;
    for (let z = 0; z < GRID.z; z++) {
      for (let y = 0; y < GRID.y; y++) {
        for (let x = 0; x < GRID.x; x++) visit(i++, x * dx - this.box.width / 2, y * dy, z * dz - this.box.length / 2);
      }
    }
  }

  /** Pushes the metal in. */
  hit({ low, high, way, depth, reach }: Blow): void {
    if (!(depth > 0)) return;
    const { values } = this;
    const salt = this.#seed + this.version;
    this.#eachPoint((i, x, y, z) => {
      // Metal behind what was hit gives way further in than metal beside it.
      const [ax, ay, az] = [x - clamp(x, low.x, high.x), y - clamp(y, low.y, high.y), z - clamp(z, low.z, high.z)];
      const behind = Math.max(0, ax * way.x + ay * way.y + az * way.z);
      const beside = Math.sqrt(Math.max(0, ax * ax + ay * ay + az * az - behind * behind));
      const away = Math.hypot(behind / 1.5, beside) / reach;
      if (away >= 1) return;
      const share = (1 - away * away) ** 2;
      const push = depth * share * (0.86 + 0.24 * rough(i, salt));
      // It does not only go in, but also folds.
      const fold = depth * share * 0.34;
      this.#add(i, 0, way.x * push + rough(i, salt + 1) * fold * 0.7);
      this.#add(i, 1, way.y * push + (rough(i, salt + 2) + (y > 0.35 ? 0.25 : 0)) * fold);
      this.#add(i, 2, way.z * push + rough(i, salt + 3) * fold * 0.7);
    });
    this.#settle();
    this.whole = values.every((value) => value === 0);
    this.version++;
  }

  /** From inside, as when the tank goes up: the roof and the sides bulge, and everything is out of shape. */
  burst(depth: number): void {
    const { width, height, length } = this.box;
    const salt = this.#seed + this.version + 40;
    this.#eachPoint((i, x, y, z) => {
      const [ox, oy, oz] = [(x / width) * 2, y / height, (z / length) * 2];
      this.#add(i, 0, (ox * 0.55 + rough(i, salt) * 0.75) * depth);
      this.#add(i, 1, (oy * 0.35 + rough(i, salt + 1) * 0.7 - (Math.abs(oz) < 0.55 && oy > 0.6 ? 0.5 : 0)) * depth);
      this.#add(i, 2, (oz * 0.2 + rough(i, salt + 2) * 0.6) * depth);
    });
    this.#settle();
    this.whole = false;
    this.version++;
  }

  /** Puts back what was in `values`, given in millimetres. Anything else than the right amount of numbers is no dents. */
  load(millimetres: readonly number[]): void {
    this.clear();
    if (millimetres.length !== this.values.length || !millimetres.every(Number.isFinite)) return;
    this.values.set(millimetres.map((value) => clamp(value / 1000, -1, 1)));
    this.whole = this.values.every((value) => value === 0);
    this.version++;
  }

  /** As it was built. */
  clear(): void {
    if (this.whole) return;
    this.values.fill(0);
    this.whole = true;
    this.version++;
  }

  /** How far this place on the car has moved. The same as what is drawn. */
  at<T extends Vec3>({ x, y, z }: Readonly<Vec3>, out: T): T {
    const { width, height, length } = this.box;
    const places = [clamp(x / width + 0.5, 0, 1) * (GRID.x - 1), clamp(y / height, 0, 1) * (GRID.y - 1), clamp(z / length + 0.5, 0, 1) * (GRID.z - 1)] as const;
    const [px, py, pz] = places;
    const [ix, iy, iz] = [Math.min(GRID.x - 2, Math.floor(px)), Math.min(GRID.y - 2, Math.floor(py)), Math.min(GRID.z - 2, Math.floor(pz))];
    out.x = out.y = out.z = 0;
    for (let corner = 0; corner < 8; corner++) {
      const [cx, cy, cz] = [corner & 1, (corner >> 1) & 1, corner >> 2];
      const share = (cx ? px - ix : 1 - px + ix) * (cy ? py - iy : 1 - py + iy) * (cz ? pz - iz : 1 - pz + iz);
      const i = (ix + cx + GRID.x * (iy + cy + GRID.y * (iz + cz))) * CHANNELS;
      out.x += share * (this.values[i] ?? 0);
      out.y += share * (this.values[i + 1] ?? 0);
      out.z += share * (this.values[i + 2] ?? 0);
    }
    return out;
  }

  #add(point: number, axis: number, amount: number): void {
    const i = point * CHANNELS + axis;
    this.values[i] = (this.values[i] ?? 0) + amount;
  }

  /** Lets neighbours pull each other along, and keeps every point within its limit. */
  #settle(): void {
    const { values } = this;
    const strides = [1, GRID.x, GRID.x * GRID.y] as const;
    const counts = [GRID.x, GRID.y, GRID.z] as const;
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 0; i < POINTS; i++) {
        for (let axis = 0; axis < 3; axis++) {
          const stride = strides[axis] ?? 1;
          if (Math.floor(i / stride) % (counts[axis] ?? 1) === (counts[axis] ?? 1) - 1) continue;
          const [a, b] = [i * CHANNELS, (i + stride) * CHANNELS];
          const step = this.#step[axis] ?? 1;
          for (let k = 0; k < 3; k++) {
            const apart = (values[b + k] ?? 0) - (values[a + k] ?? 0);
            const allowed = k === axis ? clamp(apart, -SQUEEZE * step, STRETCH * step) : clamp(apart, -SHEAR * step, SHEAR * step);
            const half = (apart - allowed) / 2;
            if (half === 0) continue;
            values[a + k] = (values[a + k] ?? 0) + half;
            values[b + k] = (values[b + k] ?? 0) - half;
          }
        }
      }
      for (let i = 0; i < POINTS; i++) {
        const at = i * CHANNELS;
        const far = Math.hypot(values[at] ?? 0, values[at + 1] ?? 0, values[at + 2] ?? 0);
        const most = this.#limits[i] ?? 0;
        if (far > most) for (let k = 0; k < 3; k++) values[at + k] = ((values[at + k] ?? 0) * most) / far;
      }
    }
    // Creased where neighbours have moved differently.
    for (let i = 0; i < POINTS; i++) {
      let most = 0;
      for (let axis = 0; axis < 3; axis++) {
        const stride = strides[axis] ?? 1;
        const place = Math.floor(i / stride) % (counts[axis] ?? 1);
        for (const other of [place > 0 ? i - stride : i, place < (counts[axis] ?? 1) - 1 ? i + stride : i]) {
          const [a, b] = [i * CHANNELS, other * CHANNELS];
          most = Math.max(most, Math.hypot((values[a] ?? 0) - (values[b] ?? 0), (values[a + 1] ?? 0) - (values[b + 1] ?? 0), (values[a + 2] ?? 0) - (values[b + 2] ?? 0)) / (this.#step[axis] ?? 1));
        }
      }
      values[i * CHANNELS + 3] = clamp(most * 1.6, 0, 1);
    }
  }
}
