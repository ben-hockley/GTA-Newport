/** The two small stations that the city never had: Tipside Halt in the west, and Mayday Parkway in the east. */
import { Builder, type P2, type P3, places, STILL } from './builder.ts';
import type { Railway, RailPlace } from './line.ts';
import { signUv } from './signs.ts';

export interface Halt {
  readonly id: 'tipside' | 'mayday';
  readonly name: string;
  /** Metres from the south edge of the map: the platforms, the footbridge between them, and the way in. */
  readonly from: number;
  readonly to: number;
  readonly bridge: number;
  readonly entry: number;
  /** The way in is on the right of the line, or on its left. */
  readonly side: 1 | -1;
  /** From the way in to the street: metres from the south edge of the map, and to the right of the middle. */
  readonly path: readonly (readonly [along: number, right: number])[];
  /** Below the platforms, as deep as the bank is. */
  readonly foot: number;
}

export const HALTS: readonly Halt[] = [
  { id: 'tipside', name: 'Tipside Halt', from: 612, to: 716, bridge: 672, entry: 634, side: -1, path: [[634, -23], [634, -27], [600, -25], [575, -20], [560, -17]], foot: -6 },
  { id: 'mayday', name: 'Mayday Parkway', from: 3098, to: 3202, bridge: 3152, entry: 3108, side: 1, path: [[3108, 9], [3108, 14], [3085, 24], [3062, 37], [3047, 48]], foot: -2.4 },
];

/** Height of the platforms, as at the main station, and how wide they are. */
const HIGH = 1.1;
const WIDTH = 4.3;
/** From the middle of a track to the edge. */
const GAP = 1.5;
/** Top of the footbridge, half its width, and how steep all stairs are. */
const DECK = 6.05;
const HALF = 1.05;
const RISE = 0.17;
const TREAD = 0.29;

const PAINT = { colour: '#1f5d64', rough: 0.45, metal: 0.2, dirt: 0.5 };
const STEEL = { colour: '#9aa09f', rough: 0.5, metal: 0.5, dirt: 0.4 };

/** The edges of the two platforms: metres to the right of the middle, of the right one and the left one. */
export function platformEdges(railway: Railway, along: number): readonly [right: number, left: number] {
  const [outer, other] = along > railway.merge.to ? [1, 2] : [0, 3];
  return [railway.offset(outer, along) + GAP, railway.offset(other, along) - GAP];
}

/** Whether a place along the line lies between platforms, where masts stand further out. */
export function beside(along: number, slack = 0): boolean {
  return HALTS.some(({ from, to }) => along > from - slack && along < to + slack);
}

/** `solid` leaves out what one cannot walk into, and makes ramps of the stairs. `ground` is the height of the land. */
export function buildHalt(railway: Railway, halt: Halt, ground: (x: number, z: number) => number, solid = false): Builder {
  const b = new Builder();
  const start = railway.map.from;
  const [from, to] = [start + halt.from, start + halt.to];
  const spots = places(railway.middle, from, to, 4);
  const along = (i: number): number => from + ((to - from) * i) / (spots.length - 1);
  const spot = (s: number): RailPlace => railway.middle.at(start + s, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });

  for (const side of [1, -1] as const) {
    const edge = (i: number): number => platformEdges(railway, along(i))[side > 0 ? 0 : 1];
    /** Points from the edge outwards, in the order that a sweep needs. */
    const run = (points: (e: number) => P2[]) => (i: number): P2[] => {
      const list = points(edge(i));
      return side > 0 ? list : list.reverse();
    };
    const s = side;
    b.use('concrete-block').sweep(spots, run((e) => [[e, HIGH - 0.12], [e, 0]]));
    b.sweep(spots, run((e) => [[e + s * WIDTH, halt.foot], [e + s * WIDTH, HIGH]]));
    b.use('concrete-cast').sweep(spots, run((e) => [[e + s * 0.62, HIGH], [e - s * 0.08, HIGH], [e - s * 0.08, HIGH - 0.12], [e, HIGH - 0.12]]));
    b.use('asphalt-footway').sweep(spots, run((e) => [[e + s * WIDTH, HIGH], [e + s * 0.62, HIGH]]));
    for (const [i, front] of [[0, false], [spots.length - 1, true]] as const) {
      const e = edge(i);
      const [a, c] = side > 0 ? [e, e + WIDTH] : [e - WIDTH, e];
      const place = spots[i];
      if (place) b.use('concrete-block').cap(place, [[a, halt.foot], [c, halt.foot], [c, HIGH], [a, HIGH]], front);
    }
    if (!solid) {
      b.paint({ colour: '#e3c13a', rough: 0.8, dirt: 0.5 }).sweep(spots, run((e) => [[e + s * 0.96, HIGH + 0.006], [e + s * 0.84, HIGH + 0.006]]));
      b.paint({ colour: '#e9e7de', rough: 0.8, dirt: 0.5 }).sweep(spots, run((e) => [[e + s * 0.05, HIGH + 0.006], [e - s * 0.06, HIGH + 0.006]]));
    }

    // A fence along the back and round both ends, with a gap for the way in.
    const entry = halt.side === side ? halt.entry : -1000;
    for (let at = halt.from; at < halt.to; at += 2) {
      const open = Math.abs(at + 1 - entry) < 2;
      b.frame = spot(at + 1);
      const e = platformEdges(railway, start + at + 1)[side > 0 ? 0 : 1] + s * (WIDTH - 0.06);
      if (open) continue;
      if (solid) {
        b.use('concrete-cast').box([Math.min(e, e + s * 0.06), HIGH, -1], [Math.max(e, e + s * 0.06), HIGH + 1.25, 1], 'd');
        continue;
      }
      b.paint(PAINT);
      b.box([e - 0.03, HIGH, -1.03], [e + 0.03, HIGH + 1.25, -0.97], 'd').box([e - 0.02, HIGH + 1.17, -1], [e + 0.02, HIGH + 1.22, 1]).box([e - 0.02, HIGH + 0.12, -1], [e + 0.02, HIGH + 0.17, 1]);
      for (let k = -0.87; k < 0.95; k += 0.145) b.box([e - 0.008, HIGH + 0.17, k - 0.008], [e + 0.008, HIGH + 1.17, k + 0.008], 'ud');
    }
    for (const at of [halt.from, halt.to]) {
      b.frame = spot(at);
      const e = platformEdges(railway, start + at)[side > 0 ? 0 : 1];
      const [a, c] = [e + s * 0.7, e + s * WIDTH].sort((p, q) => p - q) as [number, number];
      if (solid) b.use('concrete-cast').box([a, HIGH, -0.04], [c, HIGH + 1.25, 0.04], 'd');
      else {
        b.paint({ colour: '#ffffff', rough: 0.5, dirt: 0.4 }).box([a, HIGH, -0.03], [c, HIGH + 0.06, 0.03]);
        b.paint({ colour: '#c8352a', rough: 0.5, dirt: 0.4 }).box([a, HIGH + 0.5, -0.03], [c, HIGH + 0.75, 0.03]).box([a, HIGH + 1, -0.03], [c, HIGH + 1.25, 0.03]);
        b.paint(PAINT);
        for (const x of [a, (a + c) / 2, c]) b.box([x - 0.035, HIGH, -0.035], [x + 0.035, HIGH + 1.27, 0.035], 'd');
      }
    }

    // Lamps, names, shelters and seats.
    const back = (at: number, off: number): number => platformEdges(railway, start + at)[side > 0 ? 0 : 1] + s * (WIDTH - off);
    const signs = [halt.from + 14, halt.from + 38, halt.to - 14];
    if (!solid) {
      for (const at of lampsAt(halt)) {
        b.frame = spot(at);
        const x = back(at, 0.35);
        b.paint(PAINT).bar([x, HIGH, 0], [x, HIGH + 4.2, 0], 0.11, 8).bar([x, HIGH + 4.15, 0], [x - s * 0.9, HIGH + 4.25, 0], 0.07, 6);
        b.paint({ colour: '#e4e6e2', rough: 0.4, dirt: 0.2 }).box([x - s * 0.9 - 0.3, HIGH + 4.2, -0.13], [x - s * 0.9 + 0.3, HIGH + 4.28, 0.13]);
        b.paint({ colour: '#fff0cf', rough: 0.4, glow: 3.2, lit: 'night', dirt: 0 }).quad([x - s * 0.9 - 0.26, HIGH + 4.195, -0.1], [x - s * 0.9 + 0.26, HIGH + 4.195, -0.1], [x - s * 0.9 + 0.26, HIGH + 4.195, 0.1], [x - s * 0.9 - 0.26, HIGH + 4.195, 0.1]);
      }
      for (const at of signs) {
        b.frame = spot(at);
        const x = back(at, 0.32);
        b.paint(STEEL);
        for (const z of [-1.15, 1.15]) b.bar([x, HIGH, z], [x, HIGH + 2.65, z], 0.07, 6);
        const plate = (px: number, way: number): void => {
          const [z0, z1] = way > 0 ? [1.3, -1.3] : [-1.3, 1.3];
          b.paint({ colour: '#ffffff', rough: 0.4, dirt: 0.15 }).quad([px, HIGH + 1.95, z0], [px, HIGH + 1.95, z1], [px, HIGH + 2.55, z1], [px, HIGH + 2.55, z0], signUv(halt.id));
        };
        plate(x + 0.05, 1);
        plate(x - 0.05, -1);
      }
    }
    for (const at of [halt.from + 26, halt.to - 27]) {
      b.frame = spot(at);
      const [x0, x1] = [back(at, 0.3), back(at, 1.75)];
      const [a, c] = [Math.min(x0, x1), Math.max(x0, x1)];
      const long = 2.6;
      const wall = Math.min(x0, x0 - s * 0.05);
      if (solid) {
        b.use('concrete-cast').box([wall, HIGH, -long], [wall + 0.05, HIGH + 2.4, long], 'd');
        for (const z of [-long, long]) b.box([a, HIGH, z - 0.03], [c, HIGH + 2.4, z + 0.03], 'd');
        b.box([a, HIGH + 2.36, -long], [c, HIGH + 2.46, long]);
        b.box([Math.min(x0, x0 - s * 0.55), HIGH, -1.9], [Math.max(x0, x0 - s * 0.55), HIGH + 0.46, 1.9], 'd');
        continue;
      }
      b.paint(PAINT);
      for (const z of [-long, 0, long]) for (const x of [x0, x1 + s * 0.02]) if (z !== 0 || x === x0) b.box([x - 0.04, HIGH, z - 0.04], [x + 0.04, HIGH + 2.36, z + 0.04], 'd');
      b.box([a - 0.15, HIGH + 2.36, -long - 0.15], [c + 0.15, HIGH + 2.46, long + 0.15]);
      b.paint({ colour: '#fff0cf', rough: 0.4, glow: 2.6, lit: 'night', dirt: 0 }).quad([a + 0.6, HIGH + 2.355, -1.8], [a + 0.75, HIGH + 2.355, -1.8], [a + 0.75, HIGH + 2.355, 1.8], [a + 0.6, HIGH + 2.355, 1.8]);
      const seat = [Math.min(x0 - s * 0.1, x0 - s * 0.55), Math.max(x0 - s * 0.1, x0 - s * 0.55)] as const;
      b.paint({ colour: '#c65a3b', rough: 0.5, dirt: 0.4 }).box([seat[0], HIGH + 0.42, -1.9], [seat[1], HIGH + 0.47, 1.9]);
      b.paint(STEEL);
      for (const z of [-1.6, 0, 1.6]) b.box([x0 - s * 0.33 - 0.03, HIGH, z - 0.03], [x0 - s * 0.33 + 0.03, HIGH + 0.42, z + 0.03], 'd');
      b.use('glass');
      b.quad([x0, HIGH + 0.3, -long], [x0, HIGH + 0.3, long], [x0, HIGH + 2.2, long], [x0, HIGH + 2.2, -long]);
      for (const z of [-long, long]) b.quad([a, HIGH + 0.3, z], [c, HIGH + 0.3, z], [c, HIGH + 2.2, z], [a, HIGH + 2.2, z]);
    }

    // Stairs up to the footbridge, at the back of the platform. They rise towards the bridge.
    b.frame = spot(halt.bridge);
    const outer = back(halt.bridge, 0.12);
    const inner = back(halt.bridge, 1.75);
    flight(b, [Math.min(outer, inner), Math.max(outer, inner)], HIGH, DECK, HALF, 1, solid);
  }

  // The footbridge itself.
  b.frame = spot(halt.bridge);
  const [right, left] = platformEdges(railway, start + halt.bridge);
  const [a, c] = [left - WIDTH + 0.12, right + WIDTH - 0.12];
  if (solid) {
    b.use('concrete-cast').box([a, DECK - 0.3, -HALF], [c, DECK, HALF]);
    b.box([a, DECK, -HALF - 0.06], [c, DECK + 1.45, -HALF]);
    b.box([left - WIDTH + 1.8, DECK, HALF], [right + WIDTH - 1.8, DECK + 1.45, HALF + 0.06]);
    for (const x of [a, c]) b.box([x - 0.05, DECK, -HALF], [x + 0.05, DECK + 1.45, HALF]);
  } else {
    b.use('concrete-cast').box([a, DECK - 0.06, -HALF], [c, DECK, HALF]);
    b.paint(PAINT);
    for (const z of [-HALF - 0.05, HALF + 0.05]) {
      b.box([a, DECK - 0.42, z - 0.05], [c, DECK - 0.02, z + 0.05]);
      const [l, r] = z > 0 ? [left - WIDTH + 1.8, right + WIDTH - 1.8] : [a, c];
      b.box([l, DECK + 1.4, z - 0.04], [r, DECK + 1.48, z + 0.04]);
      const count = Math.round((r - l) / 1.3);
      for (let i = 0; i <= count; i++) b.box([l + ((r - l) * i) / count - 0.03, DECK - 0.02, z - 0.03], [l + ((r - l) * i) / count + 0.03, DECK + 1.4, z + 0.03], 'ud');
      b.paint({ colour: '#c9d0cf', rough: 0.4, metal: 0.5, dirt: 0.4 }).box([l, DECK + 0.1, z - 0.012], [r, DECK + 1.3, z + 0.012]).paint(PAINT);
    }
    for (const x of [a, c]) b.box([x - 0.04, DECK - 0.02, -HALF], [x + 0.04, DECK + 1.45, HALF]);
    b.paint({ colour: '#ffffff', rough: 0.4, dirt: 0.15 });
  }
  // What it stands on.
  if (solid) b.use('concrete-cast'); else b.paint(PAINT);
  for (const x of [a + 0.15, c - 0.15]) for (const z of [-HALF + 0.05, HALF - 0.05]) b.box([x - 0.13, HIGH, z - 0.13], [x + 0.13, DECK - 0.06, z + 0.13], 'ud');

  // The way in: down the bank, or a few steps, and a path to the street.
  b.frame = spot(halt.entry);
  const gate = platformEdges(railway, start + halt.entry)[halt.side > 0 ? 0 : 1] + halt.side * WIDTH;
  const { x, y, z, tx, tz } = b.frame;
  const land = (n: number): number => ground(x - tz * n, z + tx * n) - y;
  let steps = 1;
  while (steps < 80 && HIGH - steps * RISE > land(gate + halt.side * steps * TREAD) + 0.05) steps++;
  // It turns away from the line.
  const out: RailPlace = halt.side > 0 ? { x, y, z, tx: tz, tz: -tx } : { x, y, z, tx: -tz, tz: tx };
  b.frame = { ...out, x: x - tz * gate, z: z + tx * gate };
  flight(b, [-1.25, 1.25], HIGH - steps * RISE, HIGH, 0, 1, solid, 1.6, true);
  b.frame = STILL;
  if (!solid) {
    b.use('asphalt-footway');
    const line: [number, number][] = [];
    const corners = [[halt.entry, gate + halt.side * (steps * TREAD - 0.4)] as const, ...halt.path.filter(([, n]) => Math.abs(n) > Math.abs(gate) + steps * TREAD)];
    corners.forEach(([s1, n1], i) => {
      const [s0, n0] = corners[i - 1] ?? [s1, n1];
      const parts = i === 0 ? 1 : Math.ceil(Math.hypot(s1 - s0, n1 - n0) / 1.2);
      for (let k = i === 0 ? 1 : 1; k <= parts; k++) {
        const t = k / parts;
        const p = spot(s0 + (s1 - s0) * t);
        const n = n0 + (n1 - n0) * t;
        line.push([p.x - p.tz * n, p.z + p.tx * n]);
      }
    });
    let before: [P3, P3] | undefined;
    let u = 0;
    line.forEach(([px, pz], i) => {
      const [ax, az] = line[Math.max(0, i - 2)] ?? [px, pz];
      const [bx, bz] = line[Math.min(line.length - 1, i + 2)] ?? [px, pz];
      const size = Math.hypot(bx - ax, bz - az) || 1;
      const [dx, dz] = [(bx - ax) / size, (bz - az) / size];
      const rim = (n: number): P3 => {
        const [qx, qz] = [px - dz * n, pz + dx * n];
        return [qx, Math.max(ground(qx, qz), ground(px, pz) - 0.05) + 0.05, qz];
      };
      const now: [P3, P3] = [rim(-1.15), rim(1.15)];
      if (before) {
        b.quad(before[0], before[1], now[1], now[0], [[u, 0], [u, 2.3], [u + 1.2, 2.3], [u + 1.2, 0]]);
        u += 1.2;
      }
      before = now;
    });
  }
  b.frame = STILL;
  return b;
}

/** Metres from the south edge of the map at which lamps stand. */
export function lampsAt({ from, to }: Halt): number[] {
  return Array.from({ length: 5 }, (_, i) => from + 5 + ((to - from - 10) * i) / 4);
}

/** Where the light of a halt's lamps comes from: along, to the right, and up. */
export function lightsOf(railway: Railway, halt: Halt): [along: number, right: number, up: number][] {
  return lampsAt(halt).flatMap((at) => {
    const [right, left] = platformEdges(railway, railway.map.from + at);
    return [[at, right + WIDTH - 1.25, HIGH + 4.1], [at, left - WIDTH + 1.25, HIGH + 4.1]] as [number, number, number][];
  });
}

/** Stairs between two heights. Their top is at `z`, and they come down backwards, towards `way`. */
function flight(b: Builder, [x0, x1]: readonly [number, number], low: number, high: number, z: number, way: 1, solid: boolean, foot = 0, closed = false): void {
  const steps = Math.round((high - low) / RISE);
  const long = steps * TREAD;
  const rail = 1.0;
  if (solid) {
    const end = z + long * way;
    b.use('concrete-cast');
    b.quad([x0, low, end], [x1, low, end], [x1, high, z], [x0, high, z]);
    b.quad([x1, low - 0.3, end], [x0, low - 0.3, end], [x0, high - 0.3, z], [x1, high - 0.3, z]);
    for (const x of [x0, x1]) {
      const wall: [P3, P3, P3, P3] = [[x, low - 0.3 - foot, end], [x, high - 0.3 - foot, z], [x, high + rail, z], [x, low + rail, end]];
      b.quad(...wall).quad(wall[3], wall[2], wall[1], wall[0]);
    }
    return;
  }
  b.use('concrete-cast');
  for (let i = 0; i < steps; i++) {
    const [top, near] = [high - i * RISE, z + i * TREAD];
    b.quad([x0, top - RISE, near + TREAD], [x1, top - RISE, near + TREAD], [x1, top - RISE, near], [x0, top - RISE, near]);
    b.quad([x0, top - RISE, near], [x1, top - RISE, near], [x1, top, near], [x0, top, near]);
  }
  const end = z + long;
  const under = closed ? 1.6 : 0.34;
  b.quad([x0, high - under, z], [x1, high - under, z], [x1, low - under, end], [x0, low - under, end]);
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
    if (closed) b.use('concrete-block'); else b.paint(PAINT);
    const [p, q] = [x + s * 0.04, x - s * 0.04];
    for (const [at, face] of [[p, s], [q, -s]] as const) {
      const band: [P3, P3, P3, P3] = [[at, low - under, end], [at, high - under, z], [at, high + 0.1, z], [at, low + 0.1, end]];
      const uv: [P2, P2, P2, P2] = [[0, low - under], [long, high - under], [long, high + 0.1], [0, low + 0.1]];
      if (face > 0) b.quad(...band, closed ? uv : undefined);
      else b.quad(band[1], band[0], band[3], band[2], closed ? [[-long, high - under], [0, low - under], [0, low + 0.1], [-long, high + 0.1]] : undefined);
    }
    b.paint(PAINT).bar([x, high + rail, z], [x, low + rail, end], 0.05, 6).bar([x, high + rail * 0.55, z], [x, low + rail * 0.55, end], 0.03, 6);
    for (let i = 0; i <= steps; i += 5) b.bar([x, high - i * RISE, z + i * TREAD], [x, high - i * RISE + rail, z + i * TREAD], 0.04);
  }
}
