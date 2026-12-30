/** Builds meshes out of boxes, tubes and profiles that follow the line. Plain arrays, so that it can be tested. */
import type { MaterialName } from '../../engine/materials.ts';
import { hex } from '../buildings/colour.ts';
import type { Path, RailPlace } from './line.ts';

export type P3 = readonly [x: number, y: number, z: number];
/** A point of a profile: metres to the right, and up. */
export type P2 = readonly [right: number, up: number];

/** How something painted looks. It is drawn with the railway's own material: see `kit.ts`. */
export interface Paint {
  readonly colour: string;
  readonly rough?: number;
  readonly metal?: number;
  /** Shines by itself: 1 is a bright window at night. */
  readonly glow?: number;
  /** What switches the glow: see `GLOWS`. */
  readonly lit?: keyof typeof GLOWS;
  /** 0 is clean, 1 filthy. */
  readonly dirt?: number;
}

/** `night` follows the sky, `day` shines always, and the others belong to a train: its white and red lamps. */
export const GLOWS = { day: 0, night: 1, head: 2, tail: 3, door: 4 } as const;

export interface Layer {
  position: number[];
  normal: number[];
  uv: number[];
  index: number[];
  /** Kit only. Square root of the colour, and roughness. */
  tint: number[];
  /** Kit only. Metalness, glow / 4, what lights it / 8, dirt. */
  look: number[];
}

/** Where something stands and which way it looks. Its own x is to the right, y up and z backwards. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly tx: number;
  readonly tz: number;
}

/** As in the model's own metres. */
export const STILL: Frame = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };

const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);

export class Builder {
  readonly layers = new Map<string, Layer>();
  frame: Frame = STILL;
  #layer: Layer | undefined;
  #tint: readonly number[] | undefined;
  #look: readonly number[] = [0, 0, 0, 0];

  /** What comes next is painted like this. */
  paint({ colour, rough = 0.7, metal = 0, glow = 0, lit = 'night', dirt = 0.3 }: Paint): this {
    this.#layer = this.#of('kit');
    this.#tint = [...hex(colour).map((c) => byte(Math.sqrt(c))), byte(rough)];
    this.#look = [byte(metal), byte(glow / 4), byte(GLOWS[lit] / 8), byte(dirt)];
    return this;
  }

  /** What comes next is made of a material of the library. */
  use(material: MaterialName | 'bed' | 'glass'): this {
    this.#layer = this.#of(material);
    this.#tint = undefined;
    return this;
  }

  #of(name: string): Layer {
    let layer = this.layers.get(name);
    if (!layer) this.layers.set(name, layer = { position: [], normal: [], uv: [], index: [], tint: [], look: [] });
    return layer;
  }

  #place([x, y, z]: P3): [number, number, number] {
    const { frame: f } = this;
    return [f.x - f.tz * x - f.tx * z, f.y + y, f.z + f.tx * x - f.tz * z];
  }

  #turn([x, y, z]: P3): [number, number, number] {
    const { frame: f } = this;
    return [-f.tz * x - f.tx * z, y, f.tx * x - f.tz * z];
  }

  #vertex(at: readonly number[], normal: readonly number[], u: number, v: number): number {
    const layer = this.#layer ?? this.#of('kit');
    layer.position.push(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0);
    layer.normal.push(normal[0] ?? 0, normal[1] ?? 0, normal[2] ?? 0);
    layer.uv.push(u, v);
    if (this.#tint) {
      layer.tint.push(...this.#tint);
      layer.look.push(...this.#look);
    }
    return layer.position.length / 3 - 1;
  }

  /** Four corners, anticlockwise from the front. Without `uv` it is plain, or repeats every metre. */
  quad(a: P3, b: P3, c: P3, d: P3, uv?: readonly [P2, P2, P2, P2], normals?: readonly [P3, P3, P3, P3]): this {
    const [e, f] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]] as [P3, P3];
    const g: P3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    // Any two of its sides may be one point.
    let n: P3 = cross(e, f);
    if (Math.hypot(...n) < 1e-9) n = cross(e, g);
    if (Math.hypot(...n) < 1e-9) n = cross(g, f);
    const size = Math.hypot(...n) || 1;
    const normal: P3 = [n[0] / size, n[1] / size, n[2] / size];
    const plain = this.#tint !== undefined;
    const [w, h] = [Math.hypot(...e), Math.hypot(...f)];
    const own = uv ?? (plain ? FLAT : [[0, 0], [w, 0], [w, h], [0, h]] as const);
    const corners = [a, b, c, d].map((p, i) => {
      const [u, v] = own[i] ?? [0, 0];
      return this.#vertex(this.#place(p), this.#turn(normals?.[i] ?? normal), u, v);
    }) as [number, number, number, number];
    (this.#layer ?? this.#of('kit')).index.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
    return this;
  }

  /** From corner to corner. `skip` leaves out sides that nobody sees: any of `lrudfb` for left, right, up, down, front, back. */
  box([x0, y0, z0]: P3, [x1, y1, z1]: P3, skip = ''): this {
    const wall = (a: number, b: number): [P2, P2, P2, P2] | undefined => (this.#tint ? undefined : [[a, y0], [b, y0], [b, y1], [a, y1]]);
    const flat: [P2, P2, P2, P2] | undefined = this.#tint ? undefined : [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]];
    if (!skip.includes('b')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], wall(x0, x1));
    if (!skip.includes('f')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], wall(-x1, -x0));
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], wall(-z1, -z0));
    if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], wall(z0, z1));
    if (!skip.includes('u')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], flat);
    if (!skip.includes('d')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], flat);
    return this;
  }

  /** A bar between two points. With four sides it is square. */
  bar(from: P3, to: P3, width: number, sides = 4, height = width): this {
    const way: P3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const size = Math.hypot(...way) || 1;
    const along: P3 = [way[0] / size, way[1] / size, way[2] / size];
    const up: P3 = Math.abs(along[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0];
    const r = unit(cross(along, up));
    const u = cross(r, along);
    const around = Array.from({ length: sides }, (_, i) => {
      const angle = ((i + 0.5) / sides) * Math.PI * 2;
      const reach = sides === 4 ? Math.SQRT1_2 : 0.5;
      return [Math.cos(angle) * reach * width, Math.sin(angle) * reach * height, Math.cos(angle), Math.sin(angle)] as const;
    });
    const at = (base: P3, [a, b]: readonly number[]): P3 => [base[0] + r[0] * (a ?? 0) + u[0] * (b ?? 0), base[1] + r[1] * (a ?? 0) + u[1] * (b ?? 0), base[2] + r[2] * (a ?? 0) + u[2] * (b ?? 0)];
    around.forEach((p, i) => {
      const q = around[(i + 1) % sides] ?? p;
      const round = (n: readonly number[]): P3 => at([0, 0, 0], [n[2] ?? 0, n[3] ?? 0]);
      this.quad(at(from, p), at(from, q), at(to, q), at(to, p), undefined, sides > 4 ? [round(p), round(q), round(q), round(p)] : undefined);
    });
    for (const [end, turn] of [[to, 1], [from, -1]] as const) {
      const ring = around.map((p) => at(end, p));
      if (turn < 0) ring.reverse();
      for (let i = 1; i + 1 < ring.length; i += 2) {
        const [a = end, b = end, c = end, d = ring[0] ?? end] = [ring[0], ring[i], ring[i + 1], ring[i + 2]];
        this.quad(a, b, c, d);
      }
    }
    return this;
  }

  /** A round thing whose axis runs along its own x, such as a wheel. */
  disc([x, y, z]: P3, radius: number, thick: number, sides = 12): this {
    const ring = Array.from({ length: sides }, (_, i) => {
      const angle = (i / sides) * Math.PI * 2;
      return [y + Math.cos(angle) * radius, z + Math.sin(angle) * radius, Math.cos(angle), Math.sin(angle)] as const;
    });
    const [low, high] = [x - thick / 2, x + thick / 2];
    ring.forEach(([py, pz, ny, nz], i) => {
      const [qy, qz, my, mz] = ring[(i + 1) % sides] ?? [0, 0, 0, 0];
      this.quad([low, py, pz], [high, py, pz], [high, qy, qz], [low, qy, qz], undefined, [[0, ny, nz], [0, ny, nz], [0, my, mz], [0, my, mz]]);
      if (i % 2 === 0) {
        const [ry, rz] = ring[(i + 2) % sides] ?? [0, 0];
        this.quad([high, y, z], [high, ry, rz], [high, qy, qz], [high, py, pz]);
        this.quad([low, y, z], [low, py, pz], [low, qy, qz], [low, ry, rz]);
      }
    });
    return this;
  }

  /**
   * Pulls a profile along the line. Seen by someone who looks along it, the points run anticlockwise around what is
   * solid: the top from right to left. `u` runs along the line, and `v` along the profile from `v0`.
   */
  sweep(places: readonly RailPlace[], profile: (i: number) => readonly P2[], { round = false, v0 = 0, u0 = 0 } = {}): this {
    const layer = this.#layer ?? this.#of('kit');
    const plain = this.#tint !== undefined;
    let along = u0;
    let before: number[] | undefined;
    const { frame } = this;
    places.forEach((place, i) => {
      const last = places[i - 1];
      if (last) along += Math.hypot(place.x - last.x, place.z - last.z);
      this.frame = place;
      const points = profile(i);
      const normals = points.slice(1).map((q, k): P2 => {
        const p = points[k] ?? q;
        const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
        const size = Math.hypot(dx, dy) || 1;
        return [dy / size, -dx / size];
      });
      let v = v0;
      const ring: number[] = [];
      for (let k = 0; k + 1 < points.length; k++) {
        const [p = [0, 0], q = [0, 0], n = [0, 1]] = [points[k], points[k + 1], normals[k]] as [P2?, P2?, P2?];
        const blend = (other: P2 | undefined): P3 => {
          if (!round || !other) return [n[0], n[1], 0];
          const size = Math.hypot(n[0] + other[0], n[1] + other[1]) || 1;
          return [(n[0] + other[0]) / size, (n[1] + other[1]) / size, 0];
        };
        const next = v + Math.hypot(q[0] - p[0], q[1] - p[1]);
        ring.push(
          this.#vertex(this.#place([p[0], p[1], 0]), this.#turn(blend(normals[k - 1])), plain ? 0 : along, plain ? 0 : v),
          this.#vertex(this.#place([q[0], q[1], 0]), this.#turn(blend(normals[k + 1])), plain ? 0 : along, plain ? 0 : next),
        );
        v = next;
      }
      if (before) {
        for (let k = 0; k + 1 < ring.length; k += 2) {
          const [a = 0, b = 0, c = 0, d = 0] = [before[k], before[k + 1], ring[k + 1], ring[k]];
          layer.index.push(a, c, b, a, d, c);
        }
      }
      before = ring;
    });
    this.frame = frame;
    return this;
  }

  /** Closes one end of a swept thing. The profile must bulge outwards everywhere. */
  cap(place: RailPlace, profile: readonly P2[], front: boolean): this {
    const { frame } = this;
    this.frame = place;
    const points = front ? [...profile].reverse() : [...profile];
    const [a = [0, 0]] = points;
    const at = (p: P2): P3 => [p[0], p[1], 0];
    const uv = (p: P2): P2 => (this.#tint ? [0, 0] : [front ? -p[0] : p[0], p[1]]);
    for (let i = 1; i + 1 < points.length; i += 2) {
      const [b = a, c = a, d = a] = [points[i], points[i + 1], points[i + 2]];
      this.quad(at(a), at(b), at(c), at(d), [uv(a), uv(b), uv(c), uv(d)]);
    }
    this.frame = frame;
    return this;
  }

  /** Takes over what another one built, moved to `frame`. */
  add(other: Builder, frame: Frame): this {
    const before = this.frame;
    this.frame = frame;
    for (const [name, from] of other.layers) {
      const layer = this.#of(name);
      const first = layer.position.length / 3;
      for (let i = 0; i < from.position.length; i += 3) {
        layer.position.push(...this.#place([from.position[i] ?? 0, from.position[i + 1] ?? 0, from.position[i + 2] ?? 0]));
        layer.normal.push(...this.#turn([from.normal[i] ?? 0, from.normal[i + 1] ?? 0, from.normal[i + 2] ?? 0]));
      }
      for (const key of ['uv', 'tint', 'look'] as const) for (const value of from[key]) layer[key].push(value);
      for (const corner of from.index) layer.index.push(corner + first);
    }
    this.frame = before;
    return this;
  }
}

const FLAT = [[0, 0], [0, 0], [0, 0], [0, 0]] as const;

function cross(a: P3, b: P3): P3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function unit(a: P3): P3 {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
}

/** Places along the middle from one distance to another, no more than `step` apart. */
export function places(path: Path, from: number, to: number, step: number): RailPlace[] {
  const count = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: count + 1 }, (_, i) => path.at(from + ((to - from) * i) / count, { x: 0, y: 0, z: 0, tx: 0, tz: 0 }));
}
