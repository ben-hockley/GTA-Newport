/**
 * Builds a prop's mesh from simple parts, in metres: the origin is on the ground under its middle, y
 * is up and the front faces -z. Each prop is one function, run once per level of detail.
 */
import { MathUtils, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three/webgpu';
import { type Cell, cellOf } from './atlas.ts';

/** What a surface is made of. The numbers are stored per vertex and read by `material.ts`. */
export const Surface = {
  /** Painted metal, with chips and scratches. */
  paint: 0,
  /** Galvanised or stainless steel. */
  metal: 1,
  timber: 2,
  /** Concrete, stone and brick. */
  stone: 3,
  plastic: 4,
  /** Black rubber and dark gaps. */
  rubber: 5,
  /** Part of the sign atlas. */
  sign: 6,
  /** Shines at night. */
  lamp: 7,
  /** A traffic light. `glow` says which one. */
  signal: 8,
  rust: 9,
  bark: 10,
  /** Part of the plant atlas, with holes. */
  leaf: 11,
  /** A picture of a whole tree that turns to the camera. */
  impostor: 12,
} as const;
export type SurfaceName = keyof typeof Surface;

export type Detail = 0 | 1 | 2;
export type P3 = readonly [x: number, y: number, z: number];
type P2 = readonly [x: number, y: number];

/** Vertices as `library.ts` packs them for the graphics card. */
export interface MeshData {
  position: number[];
  normal: number[];
  uv: number[];
  /** Linear red, green and blue, then ambient occlusion. */
  color: number[];
  /** Surface, how far the instance's tint applies, glow and flex. All 0 to 1 except the surface. */
  extra: number[];
  index: number[];
}

const empty = (): MeshData => ({ position: [], normal: [], uv: [], color: [], extra: [], index: [] });

const linear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

export function rgb(hex: string): P3 {
  const value = parseInt(hex.slice(1), 16);
  return [linear((value >> 16) / 255), linear(((value >> 8) & 255) / 255), linear((value & 255) / 255)];
}

const SEGMENTS = [1, 0.6, 0.34] as const;
const v = (p: P3): Vector3 => new Vector3(...p);

export interface Look {
  color?: string;
  surface?: SurfaceName;
  /** 1 lets each instance choose the colour. */
  tint?: number;
  /** Lamps: brightness. Signals: which light. */
  glow?: number;
  ao?: number;
}

export class Builder {
  readonly detail: Detail;
  readonly solid = empty();
  readonly glass = empty();
  readonly plant = empty();
  readonly #matrix = new Matrix4();
  readonly #stack: Matrix4[] = [];
  #target = this.solid;
  #rgb: P3 = [0.5, 0.5, 0.5];
  #extra: [number, number, number, number] = [0, 0, 0, 0];
  #ao = 1;

  constructor(detail: Detail) {
    this.detail = detail;
  }

  /** Sets how the next parts look. Everything left out goes back to its default. */
  look(color: string, surface: SurfaceName = 'paint', { tint = 0, glow = 0, ao = 1 }: Look = {}): this {
    this.#target = this.solid;
    this.#rgb = rgb(color);
    this.#extra = [Surface[surface], tint, glow, 0];
    this.#ao = ao;
    return this;
  }

  /** The next parts are see-through. */
  pane(color = '#a8b8b4'): this {
    this.look(color, 'plastic');
    this.#target = this.glass;
    return this;
  }

  /** The next parts belong to a plant. `flex` is how much the wind moves them. */
  grow(color: string, surface: 'bark' | 'leaf' | 'impostor', flex = 0, ao = 1): this {
    this.look(color, surface, { ao, tint: 1 });
    this.#target = this.plant;
    this.#extra[3] = flex;
    return this;
  }

  /** Parts made in `draw` are moved, then turned about y, x and z by these angles in degrees. */
  at(position: P3, draw: () => void, turn: P3 = [0, 0, 0]): this {
    this.#stack.push(this.#matrix.clone());
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn[1] * MathUtils.DEG2RAD);
    q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), turn[0] * MathUtils.DEG2RAD));
    q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), turn[2] * MathUtils.DEG2RAD));
    this.#matrix.multiply(new Matrix4().compose(v(position), q, new Vector3(1, 1, 1)));
    draw();
    this.#matrix.copy(this.#stack.pop() ?? new Matrix4());
    return this;
  }

  /** Small parts that only the closest level has. */
  fine(draw: () => void): this {
    if (this.detail === 0) draw();
    return this;
  }

  /** Parts that the furthest level leaves out. */
  medium(draw: () => void): this {
    if (this.detail < 2) draw();
    return this;
  }

  /** The number of sides of something round at this level. */
  sides(count: number, least = 3): number {
    return Math.max(least, Math.round(count * SEGMENTS[this.detail]));
  }

  vertex(position: Vector3, normal: Vector3, u: number, w: number, ao = this.#ao, flex = this.#extra[3]): number {
    const mesh = this.#target;
    const p = position.clone().applyMatrix4(this.#matrix);
    const n = normal.clone().transformDirection(this.#matrix);
    const id = mesh.position.length / 3;
    mesh.position.push(p.x, p.y, p.z);
    mesh.normal.push(n.x, n.y, n.z);
    mesh.uv.push(u, w);
    mesh.color.push(...this.#rgb, ao);
    mesh.extra.push(this.#extra[0], this.#extra[1], this.#extra[2], flex);
    return id;
  }

  triangle(a: number, b: number, c: number): void {
    this.#target.index.push(a, b, c);
  }

  /** A flat polygon, anticlockwise as seen from its front. Its texture runs from the first corner. */
  face(corners: readonly Vector3[], cell?: Cell, ao?: number): this {
    const [a, b, c, d] = corners;
    if (!a || !b || !c) return this;
    const right = b.clone().sub(a).normalize();
    const normal = right.clone().cross(c.clone().sub(a)).normalize();
    const up = normal.clone().cross(right);
    const ids = corners.map((corner, i) => {
      if (cell) {
        const [s, t] = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const)[i] ?? [0, 0];
        return this.vertex(corner, normal, cell.u0 + (cell.u1 - cell.u0) * s, cell.v0 + (cell.v1 - cell.v0) * t, ao);
      }
      const from = corner.clone().sub(a);
      // Upright faces measure from the ground, so that grain runs up posts.
      const side = Math.abs(normal.y) < 0.5;
      return this.vertex(corner, normal, side ? corner.dot(right) : from.dot(right), side ? corner.dot(up) : from.dot(up), ao);
    });
    const [i, j, k, l] = ids as [number, number, number, number?];
    this.triangle(i, j, k);
    if (d && l !== undefined) this.triangle(i, k, l);
    for (let n = 4; n < ids.length; n++) this.triangle(i, ids[n - 1] ?? i, ids[n] ?? i);
    return this;
  }

  /**
   * A box, by its middle and size. `bevel` cuts its edges in the closest level. `taper` narrows its
   * top, as a share of its width and depth.
   */
  box([cx, cy, cz]: P3, [w, h, d]: P3, bevel = 0, taper = 1): this {
    const c = v([cx, cy, cz]);
    const cut = this.detail === 0 ? Math.min(bevel, w / 2.1, h / 2.1, d / 2.1) : 0;
    const point = (x: number, y: number, z: number, axis: 0 | 1 | 2): Vector3 => {
      const inset = (on: 0 | 1 | 2): number => (on === axis ? 0 : cut);
      const narrow = y > 0 ? taper : 1;
      return new Vector3(
        x * (w / 2 - inset(0)) * narrow,
        y * (h / 2 - inset(1)),
        z * (d / 2 - inset(2)) * narrow,
      ).add(c);
    };
    const s = [-1, 1] as const;
    for (const k of s) {
      this.face([point(k, -1, k, 0), point(k, -1, -k, 0), point(k, 1, -k, 0), point(k, 1, k, 0)]);
      this.face([point(-k, -1, k, 2), point(k, -1, k, 2), point(k, 1, k, 2), point(-k, 1, k, 2)]);
      this.face([point(-1, k, k, 1), point(1, k, k, 1), point(1, k, -k, 1), point(-1, k, -k, 1)]);
    }
    if (cut === 0) return this;
    for (const a of s) {
      for (const b of s) {
        const strip = (p: Vector3, q: Vector3, r: Vector3, t: Vector3): void => {
          const out = q.clone().sub(p).cross(r.clone().sub(p));
          this.face(out.dot(p.clone().add(r).multiplyScalar(0.5).sub(c)) > 0 ? [p, q, r, t] : [t, r, q, p]);
        };
        strip(point(a, -1, b, 0), point(a, -1, b, 2), point(a, 1, b, 2), point(a, 1, b, 0));
        strip(point(a, b, -1, 0), point(a, b, -1, 1), point(a, b, 1, 1), point(a, b, 1, 0));
        strip(point(-1, a, b, 1), point(-1, a, b, 2), point(1, a, b, 2), point(1, a, b, 1));
        for (const e of s) {
          const [p, q, r] = [point(a, b, e, 0), point(a, b, e, 1), point(a, b, e, 2)];
          this.face(a * b * e > 0 ? [p, q, r] : [p, r, q]);
        }
      }
    }
    return this;
  }

  /** A closed shape between two rectangles, each listed anticlockwise from above starting front left. */
  solids(low: readonly P3[], high: readonly P3[]): this {
    const [a, b] = [low.map(v), high.map(v)];
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      const [q, r, s] = [a[j], b[j], b[i]];
      if (q && r && s) this.face([p, q, r, s]);
    });
    this.face(b);
    this.face([...a].reverse());
    return this;
  }

  /** Like `lathe`, but uneven, for sacks and heaps. `rough` is a share of the radius. */
  lump(profile: readonly P2[], sides: number, rough: number, seed: number, [x, y, z]: P3 = [0, 0, 0], squash = 1): this {
    const rings = profile.map(([r, h], row) =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        // The same bumps at every level of detail.
        const bump = 1 + rough * (Math.sin(angle * 3 + seed + row * 1.7) * 0.6 + Math.sin(angle * 5 - seed * 2 + row * 0.9) * 0.4);
        return new Vector3(x + Math.sin(angle) * r * bump, y + h, z + Math.cos(angle) * r * bump * squash);
      }),
    );
    const middle = rings.map((ring) => ring.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(sides));
    const ids = rings.map((ring, row) =>
      ring.map((p, i) => {
        const across = (ring[(i + 1) % sides] ?? p).clone().sub(ring[(i + sides - 1) % sides] ?? p);
        const up = (rings[row + 1]?.[i] ?? p).clone().sub(rings[row - 1]?.[i] ?? p);
        const normal = across.cross(up);
        if (normal.lengthSq() < 1e-10) normal.set(0, 1, 0);
        return this.vertex(p, normal.normalize(), (i / sides) * 2, p.y + (middle[row]?.x ?? 0));
      }),
    );
    for (let row = 1; row < ids.length; row++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const [a = 0, b = 0, c = 0, d = 0] = [ids[row - 1]?.[i], ids[row - 1]?.[j], ids[row]?.[j], ids[row]?.[i]];
        this.triangle(a, b, c);
        this.triangle(a, c, d);
      }
    }
    return this;
  }

  /** Spins a profile of (radius, height) points, listed from bottom to top, about y. */
  lathe(profile: readonly P2[], sides = 12, [x, y, z]: P3 = [0, 0, 0], turn = 0): this {
    const n = this.sides(sides);
    let along = 0;
    for (let row = 1; row < profile.length; row++) {
      const [r0, y0] = profile[row - 1] ?? [0, 0];
      const [r1, y1] = profile[row] ?? [0, 0];
      const length = Math.hypot(r1 - r0, y1 - y0);
      if (length === 0) continue;
      const slope = new Vector2(y1 - y0, r0 - r1).divideScalar(length);
      // Neighbouring rings share a normal where the outline bends gently.
      const blend = (other: number): Vector2 => {
        const [ra, ya] = profile[other - 1] ?? [NaN, 0];
        const [rb, yb] = profile[other] ?? [NaN, 0];
        const near = new Vector2(yb - ya, ra - rb).normalize();
        return Number.isNaN(near.x) || near.dot(slope) < 0.75 ? slope : near.add(slope).normalize();
      };
      const [low, high] = [blend(row - 1), blend(row + 1)];
      const rings = [[r0, y0, low, along], [r1, y1, high, along + length]] as const;
      const ids = rings.map(([r, h, normal, up]) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const angle = (i / n) * Math.PI * 2 + turn;
          const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
          return this.vertex(
            new Vector3(x + r * sin, y + h, z + r * cos),
            new Vector3(normal.x * sin, normal.y, normal.x * cos),
            (i / n) * Math.PI * 2 * Math.max(r0, r1),
            y + up,
          );
        }),
      );
      for (let i = 0; i < n; i++) {
        const [a = 0, b = 0, c = 0, d = 0] = [ids[0]?.[i], ids[0]?.[i + 1], ids[1]?.[i + 1], ids[1]?.[i]];
        if (r0 > 0) this.triangle(a, b, c);
        if (r1 > 0) this.triangle(a, c, d);
      }
      along += length;
    }
    return this;
  }

  /** An upright round post, closed at the top. */
  post(at: P3, radius: number, height: number, sides = 10, top = radius): this {
    return this.lathe([[radius, 0], [top, height], [0, height + top * 0.12]], sides, at);
  }

  /** A round bar along a path. `radius` can change from end to end. */
  bar(path: readonly P3[], radius: number, sides = 8, end = radius, caps = true, flex: readonly number[] = []): this {
    const n = this.sides(sides);
    const points = path.map(v);
    const side = new Vector3();
    const rows: number[][] = [];
    let along = 0;
    const direction = new Vector3();
    points.forEach((point, i) => {
      const before = points[i - 1] ?? point;
      const after = points[i + 1] ?? point;
      along += point.distanceTo(before);
      direction.copy(after).sub(before).normalize();
      if (i === 0) side.set(Math.abs(direction.y) > 0.9 ? 1 : 0, Math.abs(direction.y) > 0.9 ? 0 : 1, 0);
      side.addScaledVector(direction, -side.dot(direction)).normalize();
      const other = direction.clone().cross(side);
      const r = MathUtils.lerp(radius, end, i / Math.max(1, points.length - 1));
      rows.push(
        Array.from({ length: n + 1 }, (_, k) => {
          const angle = (k / n) * Math.PI * 2;
          const out = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle));
          return this.vertex(point.clone().addScaledVector(out, r), out, (k / n) * Math.PI * 2 * radius, along, undefined, flex[i]);
        }),
      );
      if (caps && (i === 0 || i === points.length - 1)) {
        const out = direction.clone().multiplyScalar(i === 0 ? -1 : 1);
        const ring = Array.from({ length: n }, (_, k) => {
          const angle = ((i === 0 ? -k : k) / n) * Math.PI * 2;
          const p = side.clone().multiplyScalar(Math.cos(angle) * r).addScaledVector(other, Math.sin(angle) * r);
          return this.vertex(point.clone().add(p), out, p.x, p.z, undefined, flex[i]);
        });
        for (let k = 2; k < n; k++) this.triangle(ring[0] ?? 0, ring[k - 1] ?? 0, ring[k] ?? 0);
      }
    });
    for (let i = 1; i < rows.length; i++) {
      for (let k = 0; k < n; k++) {
        const [a = 0, b = 0] = [rows[i - 1]?.[k], rows[i - 1]?.[k + 1]];
        const [c = 0, d = 0] = [rows[i]?.[k + 1], rows[i]?.[k]];
        this.triangle(a, b, c);
        this.triangle(a, c, d);
      }
    }
    return this;
  }

  /** An outline in x and y, anticlockwise as seen from +z, given a depth along z. */
  extrude(outline: readonly P2[], depth: number, z = 0): this {
    const points = outline.map(([x, y]) => new Vector2(x, y));
    const triangles = ShapeUtils.triangulateShape(points, []);
    for (const s of [1, -1]) {
      const normal = new Vector3(0, 0, s);
      const ids = points.map((p) => this.vertex(new Vector3(p.x, p.y, z + (s * depth) / 2), normal, p.x * s, p.y));
      for (const [a = 0, b = 0, c = 0] of triangles) {
        const [i = 0, j = 0, k = 0] = [ids[a], ids[b], ids[c]];
        if (s > 0) this.triangle(i, j, k);
        else this.triangle(i, k, j);
      }
    }
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length] ?? p;
      this.face([
        new Vector3(p.x, p.y, z + depth / 2),
        new Vector3(p.x, p.y, z - depth / 2),
        new Vector3(q.x, q.y, z - depth / 2),
        new Vector3(q.x, q.y, z + depth / 2),
      ]);
    });
    return this;
  }

  /**
   * A picture from the sign atlas on an upright rectangle that faces -z, by its middle. `back`
   * shows it from behind as well.
   */
  sign(name: Parameters<typeof cellOf>[0], [x, y, z]: P3, width: number, height: number, back = false): this {
    this.look('#ffffff', 'sign');
    const cell = cellOf(name);
    const [w, h] = [width / 2, height / 2];
    this.face([[w, -h], [-w, -h], [-w, h], [w, h]].map(([a = 0, b = 0]) => new Vector3(x + a, y + b, z)), cell);
    if (back) this.face([[-w, -h], [w, -h], [w, h], [-w, h]].map(([a = 0, b = 0]) => new Vector3(x + a, y + b, z + 0.004)), cell);
    return this;
  }

  /** Like `sign`, but lit from behind at night. */
  poster(name: Parameters<typeof cellOf>[0], at: P3, width: number, height: number, glow: number): this {
    const first = this.solid.extra.length;
    this.sign(name, at, width, height);
    for (let i = first + 2; i < this.solid.extra.length; i += 4) this.solid.extra[i] = glow;
    return this;
  }

  /** A traffic sign with a grey back, facing -z. `width` and `height` are of its whole picture. */
  plaque(name: Parameters<typeof cellOf>[0], shape: keyof typeof PLAQUES, [x, y, z]: P3, width: number, height: number): this {
    const outline = PLAQUES[shape](this.sides(24, 8)).map(([a, b]): P2 => [a * width, b * height]);
    const { u0, v0, u1, v1 } = cellOf(name);
    const triangles = ShapeUtils.triangulateShape(outline.map(([a, b]) => new Vector2(a, b)), []);
    for (const front of [true, false]) {
      if (front) this.look('#ffffff', 'sign');
      else this.look('#8a8f90', 'metal');
      const s = front ? -1 : 1;
      const normal = new Vector3(0, 0, s);
      // `a` runs to the right as the driver sees it, which is -x.
      const ids = outline.map(([a, b]) =>
        this.vertex(new Vector3(x - a, y + b, z + (front ? 0 : 0.012)), normal, ...(front ? [u0 + (u1 - u0) * (a / width + 0.5), v0 + (v1 - v0) * (b / height + 0.5)] as const : [a, b] as const)),
      );
      for (const [i = 0, j = 0, k = 0] of triangles) {
        const [p = 0, q = 0, r = 0] = [ids[i], ids[j], ids[k]];
        if (front) this.triangle(p, q, r);
        else this.triangle(p, r, q);
      }
    }
    return this;
  }
}

/** Outlines of signs within a square from -0.5 to 0.5, anticlockwise as the driver sees them. */
const PLAQUES = {
  circle: (sides: number) => circle(0.5, sides),
  octagon: () => circle(0.54, 8, Math.PI / 8),
  // These cut through the red border of the picture.
  triangle: (): P2[] => [[-0.49, -0.42], [0.49, -0.42], [0.045, 0.47], [-0.045, 0.47]],
  'give-way': (): P2[] => [[-0.03, -0.46], [0.03, -0.46], [0.49, 0.36], [0.46, 0.44], [-0.46, 0.44], [-0.49, 0.36]],
  board: () => rounded(1, 1, 0.05, 2),
} satisfies Record<string, (sides: number) => P2[]>;

/** A circle as an outline for `extrude`. */
export function circle(radius: number, sides: number, turn = 0): P2[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2 + turn;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
}

/** A rectangle with round corners as an outline for `extrude`. */
export function rounded(width: number, height: number, radius: number, sides = 3, y = 0): P2[] {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
  return corners.flatMap(([sx, sy], corner) =>
    Array.from({ length: sides + 1 }, (_, i): P2 => {
      const angle = ((corner + i / sides) * Math.PI) / 2;
      return [sx * (width / 2 - radius) + Math.cos(angle) * radius, y + sy * (height / 2 - radius) + Math.sin(angle) * radius];
    }),
  );
}
