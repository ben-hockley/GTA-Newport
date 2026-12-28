/** Trees, hedges, weeds and grass. Branches grow from a seed; leaves are photographs on cards. */
import { MathUtils, Vector3 } from 'three/webgpu';
import { plantCell, type PlantName } from '../atlas.ts';
import type { Builder, P3 } from '../builder.ts';
import { seeded } from '../random.ts';

export interface TreeShape {
  seed: number;
  height: number;
  /** Radius of the trunk above its foot. */
  trunk: number;
  /** Where the lowest branches start. */
  clear: number;
  /** Radius of the crown at its widest. */
  spread: number;
  /** Width of the crown from its bottom (0) to its top (1), as a share of `spread`. */
  crown: (t: number) => number;
  branches: number;
  /** How steeply branches rise, in degrees. Negative hangs. */
  rise: number;
  /** Hang of the outer twigs, 0 to 1. */
  droop: number;
  cards: number;
  cardSize: number;
  cells: readonly [PlantName, PlantName];
  leaf: string;
  bark: string;
  /** 0 furrowed, 0.5 flaking plane bark, 1 white birch bark. */
  barkKind: 0 | 0.5 | 1;
  bare?: boolean;
}

/** Pictures of far trees: eight views across, one row per tree. */
export const PICTURE = { width: 128, height: 192, rows: 10 } as const;
/** Half the width and the height of what a tree's picture shows. */
export const frameOf = ({ spread, height }: TreeShape): { half: number; height: number } => {
  const half = Math.max(spread * 1.24, (height * 1.3) / 3);
  return { half, height: half * 3 };
};

const UP = new Vector3(0, 1, 0);

/** One card from its stalk at `foot`, along `along`. Its normals follow the crown around `centre`. */
function card(b: Builder, foot: Vector3, along: Vector3, twist: number, size: number, cell: PlantName, centre: Vector3, reach: number, flex: number): void {
  const side = new Vector3().crossVectors(along, UP);
  if (side.lengthSq() < 0.01) side.set(1, 0, 0);
  side.normalize().applyAxisAngle(along, twist).multiplyScalar(size / 2);
  const tip = foot.clone().addScaledVector(along, size);
  const { u0, v0, u1, v1 } = plantCell(cell);
  const corners = [[foot, -1, u0, v0], [foot, 1, u1, v0], [tip, 1, u1, v1], [tip, -1, u0, v1]] as const;
  const ids = corners.map(([p, s, u, w]) => {
    const at = p.clone().addScaledVector(side, s);
    const out = at.clone().sub(centre);
    const depth = MathUtils.clamp(out.length() / reach, 0, 1);
    const normal = out.normalize().multiplyScalar(0.9).add(new Vector3(0, 0.45, 0)).normalize();
    return b.vertex(at, normal, u, w, MathUtils.lerp(0.42, 1, depth ** 1.3), flex * (p === tip ? 1 : 0.75));
  });
  b.triangle(ids[0] ?? 0, ids[1] ?? 0, ids[2] ?? 0);
  b.triangle(ids[0] ?? 0, ids[2] ?? 0, ids[3] ?? 0);
}

/** Row of the tree's picture. */
export function tree(b: Builder, shape: TreeShape, row: number): void {
  if (b.detail === 2) {
    const { half, height } = frameOf(shape);
    b.grow('#ffffff', 'impostor', 0);
    const [top, bottom] = [row / PICTURE.rows, (row + 1) / PICTURE.rows];
    const width = 1 / 8;
    const ids = ([[-half, 0, 0, bottom], [half, 0, width, bottom], [half, height, width, top], [-half, height, 0, top]] as const).map(
      ([x, y, u, w]) => b.vertex(new Vector3(x, y, 0), new Vector3(0, 0, 1), u, w, MathUtils.lerp(0.6, 1, y / height)),
    );
    b.triangle(ids[0] ?? 0, ids[1] ?? 0, ids[2] ?? 0);
    b.triangle(ids[0] ?? 0, ids[2] ?? 0, ids[3] ?? 0);
    return;
  }
  const random = seeded(shape.seed);
  const between = (low: number, high: number): number => low + (high - low) * random();
  const { height, trunk, clear, spread } = shape;
  const crownHeight = height - clear;
  const centre = new Vector3(0, clear + crownHeight * 0.45, 0);
  const reach = Math.max(spread, crownHeight / 2) * 1.05;
  const flexAt = (p: Vector3): number => MathUtils.clamp((p.y / height) ** 2 * 0.35 + (Math.hypot(p.x, p.z) / spread) * 0.3, 0, 0.8);
  const wood = (points: readonly Vector3[], r0: number, r1: number, sides: number): void => {
    b.grow(shape.bark, 'bark', 0, 0.85);
    for (let i = 0, extra = b.plant.extra; i < 1; i++) {
      const first = extra.length;
      b.bar(points.map((p): P3 => [p.x, p.y, p.z]), r0, sides, r1, false, points.map(flexAt));
      for (let k = first + 2; k < extra.length; k += 4) extra[k] = shape.barkKind;
    }
  };

  // The trunk leans and bends a little, and flares at its foot.
  const top = height * 0.93;
  const lean = new Vector3(between(-0.25, 0.25), 0, between(-0.25, 0.25));
  const trunkAt = (t: number): Vector3 => new Vector3(lean.x * t * t * 2 + Math.sin(t * 5 + shape.seed) * 0.06, top * t, lean.z * t * t * 2 + Math.cos(t * 4 + shape.seed) * 0.06);
  const thickness = (t: number): number => trunk * (1 - 0.88 * t ** 0.9);
  const foot = trunkAt(0);
  wood([foot.clone().setY(-0.2), foot.clone().setY(0.25)], trunk * 1.5, trunk * 1.12, 12);
  wood([foot.clone().setY(0.25), foot.clone().setY(0.8)], trunk * 1.12, trunk, 12);
  const steps = b.detail === 0 ? 9 : 5;
  for (let i = 0; i < steps; i++) {
    const [t0, t1] = [i / steps, (i + 1) / steps];
    const from = trunkAt(t0);
    if (i === 0) from.y = 0.8;
    wood([from, trunkAt(t1)], i === 0 ? trunk : thickness(t0), thickness(t1), 12);
  }

  // Branches spiral up the trunk; each carries side branches, and all of them carry leaves.
  const tips: { at: Vector3; along: Vector3 }[] = [];
  for (let i = 0; i < shape.branches; i++) {
    const t = (i + between(0.2, 0.8)) / shape.branches;
    const y = clear + crownHeight * 0.9 * t;
    const start = trunkAt(Math.min(1, y / top));
    const heading = i * 2.399 + between(-0.3, 0.3);
    const rise = (shape.rise + t * 28 + between(-8, 8)) * MathUtils.DEG2RAD;
    const wide = Math.max(0.25, spread * shape.crown(t) * between(0.82, 1.05));
    const out = new Vector3(Math.sin(heading) * Math.cos(rise), Math.sin(rise), Math.cos(heading) * Math.cos(rise));
    const long = wide / Math.max(0.35, Math.cos(rise));
    const path = [0, 0.35, 0.7, 1].map((s) => {
      const p = start.clone().addScaledVector(out, long * s);
      p.y += Math.sin(s * Math.PI) * long * 0.06 - s * s * long * shape.droop * 0.35;
      return p;
    });
    const r = Math.max(0.018, thickness(y / top) * 0.5);
    wood(path, r, r * 0.22, 6);
    const point = (s: number): Vector3 => {
      const k = Math.min(2, Math.floor(s * 3));
      return (path[k] ?? start).clone().lerp(path[k + 1] ?? start, s * 3 - k);
    };
    const subs = 5;
    for (let j = 0; j < subs; j++) {
      const s = 0.3 + (j / subs) * 0.65;
      const from = point(s);
      const swing = (j % 2 === 0 ? 1 : -1) * between(0.55, 1.1);
      const along = out.clone().applyAxisAngle(UP, swing);
      along.y += between(-0.15, 0.45) - shape.droop;
      along.normalize();
      const length = long * (0.52 - s * 0.24) * between(0.8, 1.2);
      const end = from.clone().addScaledVector(along, length);
      if (b.detail === 0) wood([from, end], r * 0.42 * (1.2 - s), 0.006, 4);
      tips.push({ at: from.clone().lerp(end, 0.45), along }, { at: end, along }, { at: from.clone().lerp(end, 0.75), along });
    }
    tips.push({ at: point(0.98), along: out }, { at: point(0.8), along: out });
  }
  tips.push({ at: trunkAt(0.99), along: UP.clone() }, { at: trunkAt(0.95), along: UP.clone() });

  const every = b.detail === 0 ? 1 : 2;
  for (let i = 0; i < shape.cards; i++) {
    const { at, along } = tips[i % tips.length] ?? { at: centre, along: UP };
    const direction = along.clone().add(new Vector3(between(-0.8, 0.8), between(-0.5, 0.6) - shape.droop * 0.9, between(-0.8, 0.8))).normalize();
    const size = shape.cardSize * between(0.75, 1.2);
    const twist = between(0, Math.PI);
    const cell = shape.cells[random() < 0.5 ? 0 : 1];
    const start = at.clone().addScaledVector(direction, -size * 0.3);
    if (i % every !== 0) continue;
    b.grow(shape.leaf, 'leaf', 0);
    card(b, start, direction, twist, size * (every === 2 ? 1.36 : 1), cell, centre, reach, flexAt(at) + 0.08);
  }
}

const dome = (t: number): number => Math.sqrt(Math.max(0, 1 - (t * 1.25 - 0.35) ** 2)) * (t < 0.1 ? 0.85 : 1);
const egg = (t: number): number => Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.7;
const spire = (t: number): number => (1 - t) ** 0.85 * 0.98 + 0.03;

const PLANE: TreeShape = { seed: 3, height: 13, trunk: 0.3, clear: 3.4, spread: 5, crown: dome, branches: 17, rise: 18, droop: 0.1, cards: 760, cardSize: 1.5, cells: ['plane-1', 'plane-2'], leaf: '#c9d0b4', bark: '#6f6c5a', barkKind: 0.5 };
const LIME: TreeShape = { seed: 8, height: 11, trunk: 0.22, clear: 2.6, spread: 3.5, crown: egg, branches: 18, rise: 30, droop: 0.12, cards: 700, cardSize: 1.15, cells: ['lime-1', 'lime-2'], leaf: '#ccd0b2', bark: '#6e675a', barkKind: 0 };
const BIRCH: TreeShape = { seed: 21, height: 9.5, trunk: 0.13, clear: 2, spread: 2.5, crown: egg, branches: 17, rise: 42, droop: 0.42, cards: 560, cardSize: 0.95, cells: ['birch-1', 'birch-2'], leaf: '#d3d4b0', bark: '#dcd8cc', barkKind: 1 };
const CONIFER: TreeShape = { seed: 5, height: 12, trunk: 0.2, clear: 0.6, spread: 2.5, crown: spire, branches: 34, rise: -4, droop: 0.22, cards: 900, cardSize: 1.0, cells: ['conifer-1', 'conifer-2'], leaf: '#a9b59c', bark: '#5d4c3e', barkKind: 0 };
/** A cedar of Lebanon: level shelves of leaves under a flat top. */
const CEDAR: TreeShape = { seed: 17, height: 14, trunk: 0.62, clear: 2.6, spread: 7.6, crown: (t) => (t > 0.9 ? 0.55 : 0.8 + 0.2 * Math.cos(t * 19)), branches: 26, rise: -9, droop: 0.02, cards: 1150, cardSize: 1.45, cells: ['conifer-1', 'conifer-2'], leaf: '#a7b8a6', bark: '#5f564b', barkKind: 0 };
const bare = (shape: TreeShape, leaf: string): TreeShape => ({ ...shape, cells: ['twigs-1', 'twigs-2'], cards: Math.round(shape.cards * 0.62), leaf, bare: true });

/** In the order of the rows in the picture of far trees. */
export const TREES = {
  'tree-plane': PLANE,
  'tree-plane-young': { ...PLANE, seed: 12, height: 7, trunk: 0.11, clear: 2.3, spread: 2.2, branches: 11, cards: 300, cardSize: 1.1 },
  'tree-plane-bare': bare(PLANE, '#cfc8b8'),
  'tree-lime': LIME,
  'tree-lime-bare': bare(LIME, '#b5a898'),
  'tree-birch': BIRCH,
  'tree-birch-bare': bare({ ...BIRCH, droop: 0.3 }, '#a48c80'),
  'tree-conifer': CONIFER,
  'tree-conifer-slim': { ...CONIFER, seed: 31, height: 7.5, trunk: 0.13, clear: 0.25, spread: 1.15, branches: 26, rise: 38, cards: 520, cardSize: 0.75, leaf: '#b9bf9c' },
  'tree-cedar': CEDAR,
} as const satisfies Record<string, TreeShape>;
export type TreeName = keyof typeof TREES;

/** Cards spread over the surface of a box or a dome. */
function bush(b: Builder, seed: number, cells: readonly PlantName[], color: string, size: number, count: number, place: (random: () => number) => { at: P3; out: P3 }): void {
  const random = seeded(seed);
  const every = [1, 2, 4][b.detail] ?? 4;
  const bigger = [1, 1.3, 1.75][b.detail] ?? 1;
  for (let i = 0; i < count; i++) {
    const { at, out } = place(random);
    const [jx, jy, jz, twist, scale, pick] = [random(), random(), random(), random(), random(), random()];
    if (i % every !== 0) continue;
    const direction = new Vector3(...out).add(new Vector3(jx * 1.4 - 0.7, jy * 1.1 - 0.15, jz * 1.4 - 0.7)).normalize();
    const start = new Vector3(...at);
    b.grow(color, 'leaf', 0);
    const s = size * (0.75 + scale * 0.5) * bigger;
    card(b, start.clone().addScaledVector(direction, -s * 0.45), direction, twist * Math.PI, s, cells[Math.floor(pick * cells.length)] ?? 'hedge-1', start.clone().addScaledVector(new Vector3(...out), -0.6), 0.75, 0.05 + 0.08 * start.y);
  }
}

/** Two metres of clipped privet. */
export function hedge(b: Builder, height: number): void {
  const [w, d] = [2, 0.62];
  b.grow('#22281a', 'bark', 0, 0.5);

  // A dark middle, so that no daylight shows through.
  const [x, z, y] = [w / 2 - 0.02, d / 2 - 0.14, height - 0.14];
  const faces: P3[][] = [
    [[-x, 0, z], [x, 0, z], [x, y, z], [-x, y, z]],
    [[x, 0, -z], [-x, 0, -z], [-x, y, -z], [x, y, -z]],
    [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]],
    [[x, 0, z], [x, 0, -z], [x, y, -z], [x, y, z]],
    [[-x, 0, -z], [-x, 0, z], [-x, y, z], [-x, y, -z]],
  ];
  for (const face of faces) b.face(face.map((p) => new Vector3(...p)));

  const area = height * w * 2 + w * d + height * d * 2;
  bush(b, Math.round(height * 100), ['hedge-1', 'hedge-2'], '#c2c6ae', 0.42, Math.round(area * 40), (random) => {
    const pick = random() * area;
    const [s, t] = [random(), random()];
    const side = random() < 0.5 ? -1 : 1;
    if (pick < height * w * 2) return { at: [(s - 0.5) * w, 0.08 + t * (height - 0.12), side * (d / 2 - 0.06)], out: [0, 0.1, side] };
    if (pick < height * w * 2 + w * d) return { at: [(s - 0.5) * w, height - 0.08, (t - 0.5) * d], out: [0, 1, 0] };
    return { at: [side * (w / 2 - 0.08), 0.1 + s * (height - 0.15), (t - 0.5) * d], out: [side, 0.1, 0] };
  });
}

export function shrub(b: Builder, radius: number, cells: readonly PlantName[], color: string, seed: number, foot = 0): void {
  bush(b, seed, cells, color, radius * 0.75, Math.round(95 * Math.max(0.6, radius)), (random) => {
    const angle = random() * Math.PI * 2;
    const up = random();
    const flat = Math.sqrt(1 - up * up * 0.9);
    const out: P3 = [Math.sin(angle) * flat, up, Math.cos(angle) * flat];
    return { at: [out[0] * radius * 0.72, foot + 0.12 + out[1] * radius * 0.85, out[2] * radius * 0.72], out };
  });
}

/** Weeds and grass: upright cards that cross each other. */
export function tufts(b: Builder, cells: readonly PlantName[], count: number, area: P3, size: number, color: string, seed: number, foot = 0): void {
  const random = seeded(seed);
  const every = [1, 1, 2][b.detail] ?? 2;
  for (let i = 0; i < count; i++) {
    const at = new Vector3((random() - 0.5) * area[0], foot - 0.03, (random() - 0.5) * area[2]);
    const [heading, scale, pick, tilt] = [(i * 1.1 + random() * 0.6), 0.65 + random() * 0.6, random(), random() * 0.3 - 0.15];
    if (i % every !== 0) continue;
    const up = new Vector3(Math.sin(heading) * tilt, 1, Math.cos(heading) * tilt).normalize();
    b.grow(color, 'leaf', 0);
    const side = new Vector3(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar((size * scale) / 2);
    const tip = at.clone().addScaledVector(up, size * scale);
    const { u0, v0, u1, v1 } = plantCell(cells[Math.floor(pick * cells.length)] ?? 'grass');
    const ids = ([[at, -1, u0, v0], [at, 1, u1, v0], [tip, 1, u1, v1], [tip, -1, u0, v1]] as const).map(([p, s, u, w]) =>
      b.vertex(p.clone().addScaledVector(side, s), new Vector3(0, 1, 0), u, w, p === tip ? 1 : 0.5, p === tip ? Math.min(0.4, size * 0.35) : 0),
    );
    b.triangle(ids[0] ?? 0, ids[1] ?? 0, ids[2] ?? 0);
    b.triangle(ids[0] ?? 0, ids[2] ?? 0, ids[3] ?? 0);
  }
}
