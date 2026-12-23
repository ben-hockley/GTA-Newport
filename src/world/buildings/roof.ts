import { type Builder, place, type Point, slopeFrame, wallFrame } from './builder.ts';
import type { Slot } from './looks.ts';
import type { Random } from './random.ts';

export interface Gable {
  /** Left and right ends of the walls below. */
  x: readonly [number, number];
  /** Front and back walls; the front has the larger z. */
  z: readonly [front: number, back: number];
  /** Height of the wall tops. */
  eaves: number;
  /** Height of the ridge above them. */
  rise: number;
  /** How far the slopes reach over the front and back walls. */
  over?: number;
  /** How far they reach over the ends. 0 where a neighbour touches. */
  verge?: readonly [left: number, right: number];
  wall?: Slot;
  roof?: Slot;
  gutters?: boolean;
  wear?: number;
}

const RIGHT: Point = [1, 0, 0];
const LEFT: Point = [-1, 0, 0];

/** Two slopes with the ridge from left to right, and the wall's triangles under their ends. */
export function gableRoof(b: Builder, options: Gable): void {
  const { x: [x0, x1], z: [front, back], eaves, rise, over = 0.22, verge = [0, 0], wall = 'wall', roof = 'roof', gutters = true, wear = 0.4 } = options;
  const middle = (front + back) / 2;
  const run = (front - back) / 2;
  const slope = rise / run;
  const [left, right] = [x0 - verge[0], x1 + verge[1]];
  const width = right - left;
  const reach = Math.hypot(run + over, (run + over) * slope);
  const low = eaves - over * slope;
  const up: Point = [0, rise, -run];
  const f = slopeFrame([left, low + 0.05, front + over], RIGHT, up);
  const r = slopeFrame([right, low + 0.05, back - over], LEFT, [0, rise, run]);
  for (const frame of [f, r]) {
    b.quad(frame, roof, [[0, 0, 0], [width, 0, 0], [width, reach, 0], [0, reach, 0]], { grime: [wear * 0.7, wear * 0.7, wear * 0.15, wear * 0.15] });
  }
  const outline = (z: number): readonly Point[] => [[0, 0, z], [front - back, 0, z], [run, rise, z]];
  // Seen from the left the street is on the right.
  b.polygon(wallFrame([x0, eaves, back], [0, 0, 1]), wall, outline(0), { grime: [wear * 0.3, wear * 0.3, 0.2] });
  b.polygon(wallFrame([x1, eaves, front], [0, 0, -1]), wall, outline(0), { grime: [wear * 0.3, wear * 0.3, 0.2] });
  if (b.level > 1) return;
  b.part(wallFrame([(left + right) / 2, eaves + rise + 0.05, middle], RIGHT), 'ridge', 0, 0, 0, { width });
  for (const [side, at] of [[0, left], [1, right]] as const) {
    if (verge[side] === 0) continue;
    // Boards along the open ends, and the underside of the overhang.
    const dir = side === 0 ? -1 : 1;
    for (const [z, y, end, top] of [[front + over, low, middle, eaves + rise], [back - over, low, middle, eaves + rise]] as const) {
      const board: Point[] = [[at, y - 0.14, z], [at, top - 0.14, end], [at, top + 0.06, end], [at, y + 0.06, z]];
      const inward = (z > end) === (dir > 0);
      b.polygon(FLAT, 'frame', inward ? board : board.toReversed());
      const inner = at - dir * verge[side];
      const soffit: Point[] = [[at, y - 0.02, z], [inner, y - 0.02, z], [inner, top - 0.02, end], [at, top - 0.02, end]];
      b.polygon(FLAT, 'frame', (z > end) === (dir > 0) ? soffit : soffit.toReversed(), { shade: [0.5, 0.5, 0.5, 0.5] });
    }
  }
  if (!gutters) return;
  for (const [at, right2] of [[[(left + right) / 2, low + 0.05, front + over - 0.08], RIGHT], [[(left + right) / 2, low + 0.05, back - over + 0.08], LEFT]] as const) {
    b.part(wallFrame(at, right2), 'gutter', 0, 0, 0, { width });
  }
  // The underside of the eaves.
  if (b.level === 0) {
    const y = low - 0.11;
    b.polygon(FLAT, 'frame', [[left, y, front], [right, y, front], [right, y, front + over - 0.06], [left, y, front + over - 0.06]], { shade: [0.4, 0.4, 0.55, 0.55] });
    b.polygon(FLAT, 'frame', [[left, y, back - over + 0.06], [right, y, back - over + 0.06], [right, y, back], [left, y, back]], { shade: [0.55, 0.55, 0.4, 0.4] });
  }
}

/** The building's own axes. */
export const FLAT = wallFrame([0, 0, 0], RIGHT);

/** Four slopes. The ridge runs along the longer side. */
export function hippedRoof(b: Builder, options: Omit<Gable, 'verge' | 'wall'>): void {
  const { x: [x0, x1], z: [front, back], eaves, rise, over = 0.35, roof = 'roof', gutters = true, wear = 0.4 } = options;
  const [l, r, f, k] = [x0 - over, x1 + over, front + over, back - over];
  const half = Math.min(r - l, f - k) / 2;
  const wide = r - l > f - k;
  const y = eaves;
  const top = eaves + rise;
  const [cx, cz] = [(l + r) / 2, (f + k) / 2];
  const a: Point = wide ? [l + half, top, cz] : [cx, top, f - half];
  const c: Point = wide ? [r - half, top, cz] : [cx, top, k + half];
  const corner: Record<'fl' | 'fr' | 'bl' | 'br', Point> = { fl: [l, y, f], fr: [r, y, f], bl: [l, y, k], br: [r, y, k] };
  const face = (points: readonly Point[], right: Point): void => {
    const [p, q, s] = points;
    if (!p || !q || !s) return;
    // Its own frame, so that the tiles run along the slope.
    const last = points.at(-1) ?? s;
    const inward: Point = right[0] === 0 ? [right[2], 0, 0] : [0, 0, -right[0]];
    const reach = Math.abs((last[0] - p[0]) * inward[0] + (last[2] - p[2]) * inward[2]);
    const frame = slopeFrame(p, right, [inward[0] * reach, last[1] - p[1], inward[2] * reach]);
    const flat = points.map((at): Point => {
      const d: Point = [at[0] - p[0], at[1] - p[1], at[2] - p[2]];
      const on = (v: Point): number => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
      return [on(frame.right), on(frame.up), 0];
    });
    b.polygon(frame, roof, flat, { grime: points.map((at) => (at[1] > y + 0.1 ? wear * 0.1 : wear * 0.6)) });
  };
  const same = Math.hypot(a[0] - c[0], a[2] - c[2]) < 0.05;
  if (wide) {
    face(same ? [corner.fl, corner.fr, a] : [corner.fl, corner.fr, c, a], [1, 0, 0]);
    face(same ? [corner.br, corner.bl, a] : [corner.br, corner.bl, a, c], [-1, 0, 0]);
    face([corner.bl, corner.fl, a], [0, 0, 1]);
    face([corner.fr, corner.br, c], [0, 0, -1]);
  } else {
    face([corner.fl, corner.fr, a], [1, 0, 0]);
    face([corner.br, corner.bl, c], [-1, 0, 0]);
    face(same ? [corner.bl, corner.fl, a] : [corner.bl, corner.fl, a, c], [0, 0, 1]);
    face(same ? [corner.fr, corner.br, a] : [corner.fr, corner.br, c, a], [0, 0, -1]);
  }
  if (b.level > 1) return;
  if (!same) {
    const along: Point = [c[0] - a[0], 0, c[2] - a[2]];
    b.part(wallFrame([(a[0] + c[0]) / 2, top, (a[2] + c[2]) / 2], along), 'ridge', 0, 0, 0, { width: Math.hypot(along[0], along[2]) });
  }
  if (!gutters) return;
  const edges: readonly [Point, Point, number][] = [
    [[cx, y, f - 0.08], [1, 0, 0], r - l],
    [[cx, y, k + 0.08], [-1, 0, 0], r - l],
    [[l + 0.08, y, cz], [0, 0, 1], f - k],
    [[r - 0.08, y, cz], [0, 0, -1], f - k],
  ];
  for (const [at, right, width] of edges) b.part(wallFrame(at, right), 'gutter', 0, 0, 0, { width });
  if (b.level === 0 && over > 0.15) {
    const s = y - 0.15;
    const dim = { shade: [0.5, 0.5, 0.5, 0.5] };
    b.polygon(FLAT, 'frame', [[l, s, front], [r, s, front], [r, s, f - 0.06], [l, s, f - 0.06]], dim);
    b.polygon(FLAT, 'frame', [[l, s, k + 0.06], [r, s, k + 0.06], [r, s, back], [l, s, back]], dim);
    b.polygon(FLAT, 'frame', [[l + 0.06, s, back], [x0, s, back], [x0, s, front], [l + 0.06, s, front]], dim);
    b.polygon(FLAT, 'frame', [[x1, s, back], [r - 0.06, s, back], [r - 0.06, s, front], [x1, s, front]], dim);
  }
}

export interface Flat {
  x: readonly [number, number];
  z: readonly [front: number, back: number];
  /** Height of the roof. The parapet stands on it. */
  y: number;
  parapet: number;
  /** Stone along the top of the parapet's front. */
  coping?: boolean;
  slot?: Slot;
}

/** A felt roof behind a parapet. The outside of the parapet belongs to the walls. */
export function flatRoof(b: Builder, { x: [x0, x1], z: [front, back], y, parapet, coping = true, slot = 'wall' }: Flat): void {
  const t = parapet > 0 ? 0.3 : 0;
  const top = y + parapet;
  b.polygon(FLAT, 'flat', [[x0 + t, y, front - t], [x1 - t, y, front - t], [x1 - t, y, back + t], [x0 + t, y, back + t]]);
  if (parapet <= 0) return;
  const [w, d] = [x1 - x0, front - back];
  const inner: readonly [Point, Point, number][] = [
    [[x1, y, front - t], [-1, 0, 0], w],
    [[x0, y, back + t], [1, 0, 0], w],
    [[x0 + t, y, front], [0, 0, -1], d],
    [[x1 - t, y, back], [0, 0, 1], d],
  ];
  for (const [at, right, width] of inner) {
    const frame = wallFrame(at, right);
    b.quad(frame, slot, [[t, 0, 0], [width - t, 0, 0], [width - t, parapet, 0], [t, parapet, 0]], { shade: [0.6, 0.6, 1, 1], grime: [0.5, 0.5, 0.3, 0.3] });
  }
  if (b.level > 1 || !coping) {
    // Its top.
    for (const [a, c, e, g] of [[x0, x1, front - t, front], [x0, x1, back, back + t], [x0, x0 + t, back, front], [x1 - t, x1, back, front]] as const) {
      b.polygon(FLAT, coping ? 'stone' : 'metal', [[a, top, g], [c, top, g], [c, top, e], [a, top, e]]);
    }
    return;
  }
  const outer: readonly [Point, Point, number][] = [
    [[(x0 + x1) / 2, top, front], [1, 0, 0], w],
    [[(x0 + x1) / 2, top, back], [-1, 0, 0], w],
    [[x0, top, (front + back) / 2], [0, 0, 1], d],
    [[x1, top, (front + back) / 2], [0, 0, -1], d],
  ];
  for (const [at, right, width] of outer) b.part(wallFrame(at, right), 'coping', 0, 0, 0, { width });
}

/** A chimney whose stack is centred at x and z and comes through the roof at height `y`. */
export function chimney(b: Builder, name: 'chimney-wide' | 'chimney-tall' | 'chimney-small' | 'chimney-bare', at: Point, turned = false): void {
  const frame = wallFrame(at, turned ? [0, 0, -1] : RIGHT);
  if (b.level < 2) {
    b.part(frame, name, 0, 0);
    return;
  }
  const deep = name === 'chimney-small' ? 0.42 : 0.72;
  const [w, d] = turned ? [deep, 0.28] : [0.28, deep];
  for (const [side, half, out] of [[RIGHT, w, d], [LEFT, w, d], [[0, 0, 1], d, w], [[0, 0, -1], d, w]] as const) {
    const wall = wallFrame(at, side);
    b.quad(wall, 'stack', [[-half, -0.7, out], [half, -0.7, out], [half, 1.25, out], [-half, 1.25, out]]);
  }
}

/** Things left on flat roofs. Keeps clear of the edges. */
export function roofClutter(b: Builder, random: Random, x: readonly [number, number], z: readonly [front: number, back: number], y: number): void {
  const count = Math.min(5, Math.floor(((x[1] - x[0]) * (z[0] - z[1])) / 60));
  for (let i = 0; i < count; i++) {
    const at: Point = [random.between(x[0] + 1.6, x[1] - 1.6), y, random.between(z[1] + 1.4, z[0] - 2.2)];
    const right: Point = random.chance(0.5) ? RIGHT : LEFT;
    const name = random.pick(['plant', 'cowl', 'cowl', 'plant']);
    const frame = wallFrame(at, right);
    b.part(frame, name, 0, 0);
    if (b.level === 2 && name === 'plant') {
      b.box(wallFrame(place(frame, 0, 0, -0.65), right), 'steel', [-1.2, 1.2], [0, 1.35], [0, 1.3]);
    }
  }
}
