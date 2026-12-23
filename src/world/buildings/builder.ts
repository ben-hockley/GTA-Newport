import type { DecalName } from '../../engine/materials.ts';
import { decalCells } from './decals.ts';
import type { Kit, Part, PartMesh } from './kit.ts';
import { baseColour, DEFAULT_LOOK, type Look, type Slot, standIn, type Surface, type SurfaceName } from './looks.ts';
import { LIGHT_GROUPS, type LightGroup, type LitWindow, type Solid } from './plot.ts';

/** 0 is everything, 1 leaves out what cannot be seen from 35 m, 2 is plain walls, 3 a few boxes. */
export type Level = 0 | 1 | 2 | 3;
export const LEVELS = [0, 1, 2, 3] as const;

export type Point = readonly [x: number, y: number, z: number];

/** An upright or tilted plane to build on: x to the viewer's right, y up along it and z out of it. */
export interface Frame {
  origin: Point;
  right: Point;
  up: Point;
  out: Point;
}

const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const unit = ([x, y, z]: Point): Point => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};

/** A wall from `origin` towards `right`, which must be level. */
export function wallFrame(origin: Point, right: Point): Frame {
  const along = unit(right);
  return { origin, right: along, up: [0, 1, 0], out: cross(along, [0, 1, 0]) };
}

/** A slope from its lower edge upwards. */
export function slopeFrame(origin: Point, right: Point, up: Point): Frame {
  const [along, rise] = [unit(right), unit(up)];
  return { origin, right: along, up: rise, out: cross(along, rise) };
}

export function place({ origin: o, right: r, up: u, out: n }: Frame, x: number, y: number, z: number): Point {
  return [
    o[0] + r[0] * x + u[0] * y + n[0] * z,
    o[1] + r[1] * x + u[1] * y + n[1] * z,
    o[2] + r[2] * x + u[2] * y + n[2] * z,
  ];
}

const turned = ({ right: r, up: u, out: n }: Frame, x: number, y: number, z: number): Point => [
  r[0] * x + u[0] * y + n[0] * z,
  r[1] * x + u[1] * y + n[1] * z,
  r[2] * x + u[2] * y + n[2] * z,
];

/** Numbers for the triangles that share a material. */
export interface Batch {
  position: number[];
  normal: number[];
  uv: number[];
  /** Linear colour, as a share of the material's own. */
  tint: number[];
  /** Dirt from 0 to 1. `far` uses it for its `FarKind`. */
  grime: number[];
  /** `glass` only: four numbers for the room and four for the opening. See glass.ts. */
  room: number[];
  pane: number[];
  index: number[];
}

export type Batches = Map<SurfaceName, Batch>;

/** How a vertex of the `far` material is drawn: a whole number, plus a seed below 1. */
export const FarKind = { plain: 0, pane: 10, pattern: 20 } as const;

export interface Glass {
  kind: RoomKind;
  group: LightGroup;
  /** Of the curtains or blinds. Linear. */
  curtain: Surface['color'];
  seed: number;
  /** The room behind, in metres, and where in it the opening's lower left corner is. */
  room: readonly [width: number, height: number, depth: number];
  at: readonly [x: number, y: number];
}

/** What is behind a window. Kept in this order in the shader. */
export const ROOM_KINDS = ['bare', 'curtains', 'drawn', 'nets', 'blind', 'slats', 'shop', 'office', 'store'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

export interface QuadOptions {
  /** At each corner. */
  grime?: readonly [number, number, number, number] | undefined;
  /** At each corner: 1 is open to the sky, less where little light gets in. */
  shade?: readonly [number, number, number, number] | undefined;
}

export interface PartOptions {
  width?: number | undefined;
  height?: number | undefined;
  /** Uses another slot's look for one of the part's. */
  swap?: Partial<Record<Slot, Slot>> | undefined;
  flip?: boolean | undefined;
  grime?: number | undefined;
}

const NO_UV_SHIFT = 40;

/** Collects one building's triangles at one level of detail. */
export class Builder {
  readonly batches: Batches = new Map();
  readonly windows: LitWindow[] = [];
  readonly solids: Solid[] = [];
  /** The ids of its shop signs. */
  readonly signs = new Set<string>();
  readonly level: Level;
  readonly #kit: Kit;
  readonly #look: Look;
  /** Moves the pattern of the bricks, so that neighbours do not line up. */
  readonly #slide: number;

  constructor(level: Level, kit: Kit, look: Look, slide: number) {
    this.level = level;
    this.#kit = kit;
    this.#look = look;
    this.#slide = slide;
  }

  look(slot: Slot): Surface {
    return this.#look[slot] ?? DEFAULT_LOOK[slot];
  }

  /** Four corners in the frame, anticlockwise as seen from outside. */
  quad(frame: Frame, slot: Slot, corners: readonly [Point, Point, Point, Point], options: QuadOptions = {}): void {
    this.polygon(frame, slot, corners, options);
  }

  /** A flat convex shape. */
  polygon(
    frame: Frame,
    slot: Slot,
    corners: readonly Point[],
    { grime, shade }: { grime?: readonly number[] | undefined; shade?: readonly number[] | undefined } = {},
  ): void {
    const [a, b, c] = corners;
    if (!a || !b || !c) return;
    const n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const batch = this.#batch(this.look(slot));
    const first = batch.position.length / 3;
    corners.forEach((corner, i) => {
      this.#vertex(batch, frame, slot, corner, n, n, grime?.[i] ?? 0, shade?.[i] ?? 1);
    });
    for (let i = 2; i < corners.length; i++) batch.index.push(first, first + i - 1, first + i);
  }

  /** A block standing out from the wall, without its back. */
  box(frame: Frame, slot: Slot, [x0, x1]: Pair, [y0, y1]: Pair, [z0, z1]: Pair, grime = 0): void {
    const dirt = [grime, grime, grime, grime] as const;
    const low = { grime: dirt, shade: [0.6, 0.6, 0.6, 0.6] } as const;
    const all = { grime: dirt };
    this.quad(frame, slot, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], all);
    this.quad(frame, slot, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], all);
    if (this.level > 2) return;
    this.quad(frame, slot, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], low);
    this.quad(frame, slot, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], all);
    this.quad(frame, slot, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], all);
  }

  /** Puts a part from the kit at a place on the frame. Parts are left out from level 2 on. */
  part(frame: Frame, name: string, x: number, y: number, z = 0, options: PartOptions = {}): void {
    if (this.level > 1) return;
    const part = this.#kit.get(name);
    if (!part) throw new Error(`The building kit has no part "${name}"`);
    const meshes = this.level === 0 ? part.near : part.far;
    if (!meshes) return;
    for (const mesh of meshes) this.#mesh(frame, part, mesh, [x, y, z], options);
  }

  /** Adds a window to the night-light mask. */
  noteWindow(frame: Frame, [x, y, width, height]: readonly [number, number, number, number], depth: number, { group, seed }: Glass): void {
    const middle = place(frame, x + width / 2, y + height / 2, -depth);
    this.windows.push({ x: middle[0], y: middle[1], z: middle[2], outX: frame.out[0], outZ: frame.out[2], width, height, group, threshold: share(seed) });
  }

  /** The glass of a window, lower left corner first, `depth` behind the wall. */
  glass(frame: Frame, [x, y, width, height]: readonly [number, number, number, number], depth: number, glass: Glass): void {
    this.noteWindow(frame, [x, y, width, height], depth, glass);
    const corners: readonly Point[] = [
      [x, y, -depth],
      [x + width, y, -depth],
      [x + width, y + height, -depth],
      [x, y + height, -depth],
    ];
    const near = this.level < 2;
    const group = LIGHT_GROUPS.indexOf(glass.group);
    const batch = this.#batchOf(near ? 'glass' : 'far');
    const first = batch.position.length / 3;
    for (const corner of corners) {
      const at = place(frame, ...corner);
      batch.position.push(...at);
      batch.normal.push(...frame.out);
      batch.uv.push(corner[0] - x + glass.at[0], corner[1] - y + glass.at[1]);
      batch.tint.push(...glass.curtain);
      batch.grime.push(near ? 0 : FarKind.pane + group + share(glass.seed));
      if (!near) continue;
      batch.room.push(...glass.room, ROOM_KINDS.indexOf(glass.kind) + share(glass.seed));
      batch.pane.push(glass.at[0], glass.at[1], width, height + group * 100);
    }
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** A whole wall as one rectangle, with a pattern of `across` by `down` windows. Level 3 only. */
  pattern(frame: Frame, slot: Slot, width: number, bottom: number, top: number, across: number, down: number, group: LightGroup): void {
    const batch = this.#batchOf('far');
    const first = batch.position.length / 3;
    const { color } = this.look(slot);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      batch.position.push(...place(frame, x * width, bottom + (top - bottom) * y, 0));
      batch.normal.push(...frame.out);
      batch.uv.push(x * across, y * down);
      batch.tint.push(...color);
      batch.grime.push(FarKind.pattern + LIGHT_GROUPS.indexOf(group));
    }
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** Lettering from the sign atlas, or a picture from the decal atlas. Near and middle levels only. */
  picture(
    frame: Frame,
    material: 'sign' | 'decal',
    [x, y, width, height]: readonly [number, number, number, number],
    z: number,
    [u0, v0, u1, v1]: readonly [number, number, number, number],
    color: Surface['color'] = [1, 1, 1],
    /** Signs only: how brightly it is lit at night. */
    glow = 0,
  ): void {
    if (this.level > (material === 'sign' ? 1 : 0)) return;
    const batch = this.#batchOf(material);
    const first = batch.position.length / 3;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      batch.position.push(...place(frame, x + i * width, y + j * height, z));
      batch.normal.push(...frame.out);
      batch.uv.push(i ? u1 : u0, j ? v1 : v0);
      batch.tint.push(...color);
      batch.grime.push(glow);
    }
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** A decal in its real size, with its middle at x and y. */
  decal(frame: Frame, name: DecalName, x: number, y: number, z: number, scale = 1): void {
    const cell = decalCells.get(name);
    if (!cell) return;
    const [w, h] = [cell.width * scale, cell.height * scale];
    this.picture(frame, 'decal', [x - w / 2, y - h / 2, w, h], z + 0.004, [cell.u0, cell.v0, cell.u1, cell.v1]);
  }

  solidBox(min: Point, max: Point): void {
    this.solids.push({ shape: 'box', min, max });
  }

  #mesh(frame: Frame, part: Part, mesh: PartMesh, [x, y, z]: Point, options: PartOptions): void {
    const { width = part.width || 1, height = part.height || 1, swap, flip = false, grime = 0 } = options;
    const slot = (swap?.[mesh.slot as Slot] ?? mesh.slot) as Slot;
    const batch = this.#batch(this.look(slot));
    const first = batch.position.length / 3;
    const { position, normal, index } = mesh;
    const side = flip ? -1 : 1;
    const [w, h, m] = [part.width, part.height, part.margin];
    for (let i = 0; i < position.length; i += 3) {
      const px = w ? stretch((position[i] ?? 0) + w / 2, w, width, m) - width / 2 : (position[i] ?? 0);
      const py = h ? stretch(position[i + 1] ?? 0, h, height, m) : (position[i + 1] ?? 0);
      const pz = position[i + 2] ?? 0;
      const n: Point = [side * (normal[i] ?? 0), normal[i + 1] ?? 0, normal[i + 2] ?? 0];
      // Less light reaches into an opening and below a ledge.
      const shade = (pz < 0 ? Math.max(0.5, 1 + pz * 2.6) : 1) * (n[1] < -0.5 ? 0.65 : 1);
      this.#vertex(batch, frame, slot, [x + side * px, y + py, z + pz], n, n, grime, shade);
    }
    for (let i = 0; i < index.length; i += 3) {
      const [a = 0, b = 0, c = 0] = [index[i], index[i + 1], index[i + 2]];
      if (flip) batch.index.push(first + a, first + c, first + b);
      else batch.index.push(first + a, first + b, first + c);
    }
  }

  #vertex(batch: Batch, frame: Frame, slot: Slot, corner: Point, normal: Point, face: Point, grime: number, shade: number): void {
    const { material, color } = this.look(slot);
    const [x, y, z] = corner;
    batch.position.push(...place(frame, x, y, z));
    batch.normal.push(...turned(frame, ...normal));
    // Texture coordinates in metres, on whichever plane the face is closest to. On walls v is the
    // height above the ground, which is where the grime gathers.
    const [nx, ny, nz] = [Math.abs(face[0]), Math.abs(face[1]), Math.abs(face[2])];
    const level = frame.origin[1] + (frame.up[1] > 0.99 ? 0 : NO_UV_SHIFT);
    const slide = this.#slide + frame.origin[0] - frame.origin[2];
    if (nz >= nx && nz >= ny) batch.uv.push(x + slide, y + level);
    else if (nx >= ny) batch.uv.push((face[0] > 0 ? -z : z) + slide, y + level);
    else batch.uv.push(x + slide, NO_UV_SHIFT - z);
    if (this.level > 1) {
      batch.tint.push(color[0] * shade, color[1] * shade, color[2] * shade);
      batch.grime.push(FarKind.plain);
      return;
    }
    const base = baseColour(this.level === 1 ? standIn(material) : material);
    batch.tint.push((color[0] / base[0]) * shade, (color[1] / base[1]) * shade, (color[2] / base[2]) * shade);
    batch.grime.push(grime);
  }

  #batch({ material }: Surface): Batch {
    return this.#batchOf(this.level > 1 ? 'far' : this.level === 1 ? standIn(material) : material);
  }

  #batchOf(material: SurfaceName): Batch {
    let batch = this.batches.get(material);
    if (!batch) {
      batch = { position: [], normal: [], uv: [], tint: [], grime: [], room: [], pane: [], index: [] };
      this.batches.set(material, batch);
    }
    return batch;
  }
}

/** Keeps a seed clear of the whole numbers on either side, which the shaders round it to. */
const share = (seed: number): number => (Math.floor(seed * SEEDS) + 0.5) / SEEDS;
/** How many different seeds the shaders tell apart. Few enough to survive rounding on the way there. */
export const SEEDS = 512;

export type Pair = readonly [low: number, high: number];

/** Moves a coordinate of a part drawn at length `from` to where it lies at length `to`. */
export function stretch(value: number, from: number, to: number, margin: number): number {
  const edge = Math.min(margin, to / 2);
  if (margin <= 0) return (value * to) / from;
  if (value <= margin) return value < 0 ? value : (value * edge) / margin;
  if (value >= from - margin) return value > from ? to + value - from : to - ((from - value) * edge) / margin;
  return edge + ((value - margin) * (to - 2 * edge)) / (from - 2 * margin);
}
