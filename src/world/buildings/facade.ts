import { type Builder, type Frame, type Glass, type PartOptions, type Point, type RoomKind, wallFrame } from './builder.ts';
import type { DecalName } from '../../engine/materials.ts';
import type { Rgb } from './colour.ts';
import { decalCells } from './decals.ts';
import type { Slot } from './looks.ts';
import type { LightGroup } from './plot.ts';
import type { Random } from './random.ts';

export interface Opening {
  x: number;
  y: number;
  width: number;
  height: number;
  /** How far back the glass lies. */
  depth?: number;
  /** Left out for an opening that something else fills. */
  glass?: Glass | undefined;
  /** What fills it from a distance, when it is not glass. */
  fill?: Slot;
  /** What the sides of the opening are made of; the wall by default. */
  reveal?: Slot | undefined;
  /** Dirt running down from the sill. */
  streaks?: number;
}

interface WallOptions {
  /** How dirty the whole wall is, 0 to 1. */
  wear: number;
  /** Something overhangs the top, so it lies in shade. */
  eaves?: boolean;
  /** Middle of the lights on this wall, for the far pattern. */
  group?: LightGroup;
  /** The wall starts this far below the ground. */
  drop?: number;
  /** The bottom is not on the ground, so nothing splashes on it. */
  raised?: boolean;
}

const SPREAD = 0.22;
/** Behind every window and door, but in front of the back of a parapet. */
const BACKING = -0.28;

interface Stain {
  name: DecalName;
  x: number;
  y: number;
  z: number;
  scale: number;
}

/** One flat wall: say what is in it, then `finish` to make the wall around the openings. */
export class Facade {
  readonly frame: Frame;
  readonly width: number;
  readonly bottom: number;
  readonly top: number;
  readonly #builder: Builder;
  readonly #slot: Slot;
  readonly #options: WallOptions;
  readonly #openings: Opening[] = [];
  readonly #decals: Stain[] = [];

  constructor(builder: Builder, slot: Slot, origin: Point, right: Point, width: number, [bottom, top]: readonly [number, number], options: WallOptions) {
    this.#builder = builder;
    this.#slot = slot;
    this.frame = wallFrame(origin, right);
    this.width = width;
    this.bottom = bottom;
    this.top = top;
    this.#options = options;
  }

  open(opening: Opening): void {
    this.#openings.push(opening);
  }

  part(name: string, x: number, y: number, z = 0, options: PartOptions = {}): void {
    this.#builder.part(this.frame, name, x, y, z, { grime: this.#options.wear * 0.25, ...options });
  }

  /** A stain or notice on the wall itself. It keeps clear of the openings, and is left out where there is no room. */
  decal(name: DecalName, x: number, y: number, z: number, scale = 1): void {
    this.#decals.push({ name, x, y, z, scale });
  }

  #place({ name, x, y, z, scale }: Stain): void {
    const cell = decalCells.get(name);
    if (!cell) return;
    const half = (cell.height * scale) / 2;
    let [left, right] = [0, this.width];
    for (const o of this.#openings) {
      if (y + half < o.y - 0.1 || y - half > o.y + o.height + 0.3) continue;
      if (x > o.x - 0.12 && x < o.x + o.width + 0.12) return;
      if (o.x > x) right = Math.min(right, o.x - 0.12);
      else left = Math.max(left, o.x + o.width + 0.12);
    }
    const width = Math.min(cell.width * scale, right - left);
    if (width < 0.3) return;
    const middle = Math.min(Math.max(x, left + width / 2), right - width / 2);
    this.#builder.decal(this.frame, name, middle, y, z, width / cell.width);
  }

  finish(): void {
    const { drop = 0, group = 'home', raised = false } = this.#options;
    const builder = this.#builder;
    const { frame, width, top } = this;
    const bottom = this.bottom - (raised ? 0 : drop);
    if (builder.level === 3) {
      const rows = new Set(this.#openings.map(({ y }) => Math.round(y / 1.5)));
      const down = rows.size;
      if (down === 0 || width < 3) builder.quad(frame, this.#slot, [[0, bottom, 0], [width, bottom, 0], [width, top, 0], [0, top, 0]]);
      else builder.pattern(frame, this.#slot, width, bottom, top, Math.max(1, Math.round(this.#openings.length / down)), down, group);
      return;
    }
    this.#wall(bottom);
    for (const stain of this.#decals) this.#place(stain);
    // Where walls, frames and sills meet, a pixel can fall between them. This is what it shows.
    if (builder.level < 2 && width > 0.5) {
      const [x0, x1, y1] = [0.01, width - 0.01, top - 0.02];
      builder.quad(frame, this.#slot, [[x0, bottom, BACKING], [x1, bottom, BACKING], [x1, y1, BACKING], [x0, y1, BACKING]], { grime: [1, 1, 1, 1], shade: [0.3, 0.3, 0.3, 0.3] });
    }
    for (const opening of this.#openings) this.#opening(opening);
  }

  /** A grid of rectangles that leaves out the openings. Its lines also carry the dirt and shade. */
  #wall(bottom: number): void {
    const builder = this.#builder;
    const { wear, eaves = false, raised = false } = this.#options;
    const near = builder.level === 0;
    const { width, top } = this;
    const columns = [0, width];
    const rows = [bottom, top];
    if (near) {
      rows.push(top - 0.35, top - 1.1);
      if (!raised) rows.push(this.bottom, this.bottom + 0.35);
    }
    for (const { x, y, width: w, height: h, glass } of this.#openings) {
      columns.push(x, x + w);
      rows.push(y, y + h);
      if (near && glass) {
        columns.push(x - SPREAD, x + w + SPREAD);
        rows.push(y - 0.9);
      }
    }
    const [xs, ys] = [lines(columns, 0, width), lines(rows, bottom, top)];
    const dirt = (x: number, y: number): number => {
      let sum = 0.05 + wear * 0.2;
      const below = top - y;
      if (below < 1.1) sum += (1 - below / 1.1) * (0.25 + wear * 0.75);
      for (const { x: left, y: sill, width: w, streaks = 1, glass } of this.#openings) {
        if (!glass || y > sill + 0.001 || y < sill - 0.9) continue;
        const beside = Math.max(left - x, x - left - w, 0);
        sum += Math.max(0, 1 - beside / SPREAD) * (1 - (sill - y) / 0.9) * (0.35 + wear * 0.8) * streaks;
      }
      return Math.min(sum, 1);
    };
    const light = (y: number): number => {
      if (eaves && top - y < 0.35) return 0.5 + ((top - y) / 0.35) * 0.5;
      if (!raised && y <= this.bottom + 0.001) return 0.55;
      return 1;
    };
    for (let j = 0; j + 1 < ys.length; j++) {
      const [y0 = 0, y1 = 0] = [ys[j], ys[j + 1]];
      let start: number | undefined;
      for (let i = 0; i + 1 < xs.length; i++) {
        const [x0 = 0, x1 = 0, x2 = Infinity] = [xs[i], xs[i + 1], xs[i + 2]];
        if (this.#isOpen((x0 + x1) / 2, (y0 + y1) / 2)) continue;
        start ??= x0;
        // Far off, one rectangle covers a whole stretch of wall.
        if (!near && x2 < Infinity && !this.#isOpen((x1 + x2) / 2, (y0 + y1) / 2)) continue;
        builder.quad(this.frame, this.#slot, [[start, y0, 0], [x1, y0, 0], [x1, y1, 0], [start, y1, 0]], {
          grime: [dirt(start, y0), dirt(x1, y0), dirt(x1, y1), dirt(start, y1)],
          shade: near ? [light(y0), light(y0), light(y1), light(y1)] : undefined,
        });
        start = undefined;
      }
    }
  }

  #isOpen(x: number, y: number): boolean {
    return this.#openings.some((o) => x > o.x && x < o.x + o.width && y > o.y && y < o.y + o.height);
  }

  #opening({ x, y, width: w, height: h, depth = 0.15, glass, fill, reveal = this.#slot }: Opening): void {
    const builder = this.#builder;
    const flush = builder.level >= 2;
    if (glass && !(flush && fill)) builder.glass(this.frame, [x, y, w, h], flush ? 0 : depth, glass);
    else if (flush) {
      // A door with some glass in it is a plain door from here, but its light still counts.
      if (glass) builder.noteWindow(this.frame, [x, y, w, h], 0, glass);
      builder.quad(this.frame, fill ?? 'dark', [[x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0]]);
    }
    if (flush) return;
    const d = -depth;
    const [inner, outer] = [0.36, 0.85];
    const { frame } = this;
    builder.quad(frame, reveal, [[x, y, 0], [x, y, d], [x, y + h, d], [x, y + h, 0]], { shade: [outer, inner, inner, outer] });
    builder.quad(frame, reveal, [[x + w, y, d], [x + w, y, 0], [x + w, y + h, 0], [x + w, y + h, d]], { shade: [inner, outer, outer, inner] });
    builder.quad(frame, reveal, [[x, y + h, d], [x + w, y + h, d], [x + w, y + h, 0], [x, y + h, 0]], { shade: [0.45, 0.45, 0.6, 0.6] });
    builder.quad(frame, reveal, [[x, y, 0], [x + w, y, 0], [x + w, y, d], [x, y, d]], { shade: [outer, outer, inner, inner] });
  }
}

/** Sorted, without doubles, and inside the wall. */
function lines(values: readonly number[], low: number, high: number): number[] {
  const sorted = values.map((value) => Math.min(Math.max(value, low), high)).toSorted((a, b) => a - b);
  return sorted.filter((value, i) => i === 0 || value - (sorted[i - 1] ?? 0) > 0.004);
}

// --- What is behind the windows ------------------------------------------------------------------

const CURTAINS: readonly Rgb[] = [
  [0.45, 0.4, 0.31],
  [0.32, 0.29, 0.25],
  [0.22, 0.09, 0.07],
  [0.11, 0.15, 0.2],
  [0.13, 0.18, 0.12],
  [0.38, 0.32, 0.16],
  [0.24, 0.19, 0.22],
  [0.5, 0.48, 0.44],
];

/** Sizes the room so that the window sits in the middle of a wall, at the right height above the floor. */
export function room(random: Random, opening: Opening, floor: number, kind: RoomKind, group: LightGroup, size?: readonly [number, number, number]): Glass {
  const [width, height, depth] = size ?? [
    Math.max(opening.width + random.between(0.9, 1.6), 2.6),
    Math.max(2.55, opening.y + opening.height - floor + 0.25),
    random.between(3.2, 4.4),
  ];
  return {
    kind,
    group,
    curtain: random.pick(CURTAINS),
    seed: random.next(),
    room: [width, height, depth],
    at: [Math.max((width - opening.width) / 2, 0.02), Math.max(opening.y - floor, 0.02)],
  };
}

/** What people hang in their windows. */
export function homeKind(random: Random, upstairs: boolean): RoomKind {
  return random.weighted<RoomKind>(
    upstairs
      ? [['curtains', 42], ['drawn', 14], ['nets', 16], ['blind', 16], ['slats', 6], ['bare', 6]]
      : [['curtains', 34], ['drawn', 6], ['nets', 28], ['blind', 8], ['slats', 20], ['bare', 4]],
  );
}
