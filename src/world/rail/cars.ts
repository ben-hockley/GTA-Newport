/**
 * What the trains are made of, drawn with boxes and profiles. In the metres of a car: x to its right, y above the
 * ballast's line and -z ahead. Nothing here knows about three.js, so that tests can use it.
 */
import { Builder, type P2, type P3 } from './builder.ts';
import { signUv, type SignName } from './signs.ts';

export type CarKind = 'cab' | 'coach' | 'loco' | 'hopper' | 'box1' | 'box2' | 'box3';

export interface CarSize {
  /** From the middle of one coupling to that of the next. */
  readonly pitch: number;
  /** From the middle of the car to those of its bogies. */
  readonly bogies: number;
  /** Half the length of the body. */
  readonly half: number;
}

export const CARS: Readonly<Record<CarKind, CarSize>> = {
  cab: { pitch: 20, bogies: 7, half: 9.65 },
  coach: { pitch: 20, bogies: 7, half: 9.65 },
  loco: { pitch: 21, bogies: 6.6, half: 10.1 },
  hopper: { pitch: 13, bogies: 4.3, half: 6.1 },
  box1: { pitch: 14.6, bogies: 5, half: 6.9 },
  box2: { pitch: 14.6, bogies: 5, half: 6.9 },
  box3: { pitch: 14.6, bogies: 5, half: 6.9 },
};

/** Half the width of a coach, its floor, its ceiling and its roof. */
export const WIDE = 1.34;
export const FLOOR = 1.15;
const CEILING = 3.42;
export const ROOF = 3.7;
/** The middles of the doors, half their width, and their height. */
export const DOORS = [-4.6, 4.6] as const;
export const DOOR = 0.66;
const LINTEL = FLOOR + 2.02;
const SHOULDER = 3.3;
/** Where the cab begins, and the passage to the next car: half its width. */
const CAB = -7.15;
const PASSAGE = 0.46;
/** Benches run along the walls, so that nobody can be pushed against them when the train brakes. */
const BENCHES = [[-3.75, 3.75], [5.42, 9.2], [-9.2, -5.42]] as const;
const SEAT = 0.44;

/** The livery: petrol blue with a sand-coloured band, and coral doors. */
const HULL = { colour: '#12444d', rough: 0.32, metal: 0.1, dirt: 0.55 };
const BAND = { colour: '#d8c79a', rough: 0.35, metal: 0.1, dirt: 0.5 };
const LEAF = { colour: '#d2543a', rough: 0.35, metal: 0.1, dirt: 0.5 };
const SKIN = { colour: '#8d9596', rough: 0.5, metal: 0.3, dirt: 0.8 };
const UNDER = { colour: '#26282a', rough: 0.85, metal: 0.2, dirt: 1 };
const LINING = { colour: '#cfd0c8', rough: 0.6, dirt: 0.1, glow: 0.26, lit: 'night' } as const;
const CARPET = { colour: '#3b4549', rough: 0.95, dirt: 0.35, glow: 0.15, lit: 'night' } as const;
const CLOTH = { colour: '#a8432f', rough: 0.95, dirt: 0.2, glow: 0.24, lit: 'night' } as const;
const POLE = { colour: '#e0b43c', rough: 0.3, metal: 0.3, dirt: 0, glow: 0.24, lit: 'night' } as const;

/** The outside of a coach, from the foot of its right side over the roof to that of the left one. */
const SECTION: readonly P2[] = [
  [WIDE - 0.05, 0.72], [WIDE, 1.0], [WIDE, SHOULDER], [WIDE - 0.12, 3.5], [WIDE - 0.45, 3.64], [0.5, ROOF], [-0.5, ROOF], [-WIDE + 0.45, 3.64], [-WIDE + 0.12, 3.5], [-WIDE, SHOULDER], [-WIDE, 1.0], [-WIDE + 0.05, 0.72],
];

/** A piece of a side wall, outside and inside. */
function wall(b: Builder, side: number, z0: number, z1: number, y0: number, y1: number): void {
  const x = side * WIDE;
  // Windows sit between a dark blue foot and a sand-coloured band.
  const parts: [number, number, typeof HULL][] = [[0.72, 1.62, HULL], [1.62, 1.78, BAND], [1.78, 3.05, HULL], [3.05, SHOULDER, BAND]];
  for (const [low, high, paint] of parts) {
    const [l, h] = [Math.max(low, y0), Math.min(high, y1)];
    if (h <= l) continue;
    b.paint(paint);
    const out = side * (l < 1 ? WIDE - 0.02 : WIDE);
    const [a, c] = side > 0 ? [z1, z0] : [z0, z1];
    b.quad([out, l, a], [out, l, c], [x, h, c], [x, h, a]);
  }
  if (y1 > FLOOR) {
    b.paint(LINING);
    const inner = side * (WIDE - 0.09);
    const [a, c] = side > 0 ? [z0, z1] : [z1, z0];
    b.quad([inner, Math.max(FLOOR, y0), a], [inner, Math.max(FLOOR, y0), c], [inner, Math.min(y1, CEILING), c], [inner, Math.min(y1, CEILING), a]);
  }
}

/** Glass in a side wall, with a dark frame that has some depth. */
function pane(b: Builder, side: number, z0: number, z1: number, y0: number, y1: number, clear = true): void {
  const [out, inner] = [side * (WIDE - 0.02), side * (WIDE - 0.09)];
  const turn = (a: number, c: number): [number, number] => (side > 0 ? [c, a] : [a, c]);
  const [a, c] = turn(z0, z1);
  if (clear) b.use('glass').quad([out, y0, a], [out, y0, c], [out, y1, c], [out, y1, a]);
  b.paint({ colour: '#15181a', rough: 0.4, dirt: 0.1 });
  const edge = side * WIDE;
  // The four sides of the hole.
  const ring: [P3, P3, P3, P3][] = [
    [[inner, y0, a], [inner, y0, c], [edge, y0, c], [edge, y0, a]],
    [[edge, y1, a], [edge, y1, c], [inner, y1, c], [inner, y1, a]],
    [[inner, y0, c], [inner, y1, c], [edge, y1, c], [edge, y0, c]],
    [[edge, y0, a], [edge, y1, a], [inner, y1, a], [inner, y0, a]],
  ];
  for (const [p, q, r, s] of ring) b.quad(p, q, r, s).quad(s, r, q, p);
}

function windowed(b: Builder, side: number, z0: number, z1: number, count: number): void {
  const [low, high] = [1.82, 3.0];
  wall(b, side, z0, z1, 0.72, low);
  wall(b, side, z0, z1, high, SHOULDER);
  const post = 0.16;
  const wide = (z1 - z0 - post) / count;
  for (let i = 0; i <= count; i++) wall(b, side, z0 + i * wide, z0 + i * wide + post, low, high);
  for (let i = 0; i < count; i++) pane(b, side, z0 + i * wide + post, z0 + (i + 1) * wide, low, high);
}

/** Letters on a side, `z0` ahead of `z1` for whoever looks at it from the right. */
function lettering(b: Builder, side: number, sign: SignName, middle: number, long: number, y0: number, y1: number): void {
  const x = side * (WIDE + 0.012);
  const [a, c] = side > 0 ? [middle + long / 2, middle - long / 2] : [middle - long / 2, middle + long / 2];
  b.paint({ colour: '#ffffff', rough: 0.35, dirt: 0.35 }).quad([x, y0, a], [x, y0, c], [x, y1, c], [x, y1, a], signUv(sign));
}

function sweepRoof(b: Builder, from: number, to: number): void {
  const top = SECTION.slice(2, 10);
  for (let i = 0; i + 1 < top.length; i++) {
    const [p = [0, 0], q = [0, 0]] = [top[i], top[i + 1]];
    b.paint(i === 0 || i === top.length - 2 ? HULL : SKIN);
    b.quad([p[0], p[1], to], [p[0], p[1], from], [q[0], q[1], from], [q[0], q[1], to]);
  }
}

/** Benches, poles, lights and floor between two ends. */
function interior(b: Builder, from: number, to: number): void {
  const inner = WIDE - 0.09;
  b.paint(CARPET).quad([-inner, FLOOR, to], [inner, FLOOR, to], [inner, FLOOR, from], [-inner, FLOOR, from]);
  b.paint(LINING).quad([-inner, CEILING, from], [inner, CEILING, from], [inner, CEILING, to], [-inner, CEILING, to]);
  // Between the walls and the ceiling, where the roof curves.
  for (const side of [-1, 1]) {
    const [p, q] = side > 0 ? [from, to] : [to, from];
    b.quad([side * inner, SHOULDER - 0.04, p], [side * inner, SHOULDER - 0.04, q], [side * inner, CEILING, q], [side * inner, CEILING, p]);
  }
  b.paint({ colour: '#fff4dc', rough: 0.6, glow: 1.1, lit: 'day', dirt: 0 });
  for (const x of [-0.55, 0.55]) b.box([x - 0.07, CEILING - 0.03, from + 0.4], [x + 0.07, CEILING - 0.005, to - 0.4], 'u');
  for (const [z0, z1] of BENCHES) {
    if (z0 < from || z1 > to) continue;
    for (const side of [-1, 1]) {
      const [a, c] = [side * inner, side * (inner - SEAT)].sort((p, q) => p - q) as [number, number];
      b.paint({ colour: '#5c6468', rough: 0.6, metal: 0.2, dirt: 0.3 }).box([a, FLOOR + 0.12, z0], [c, FLOOR + 0.36, z1]);
      const seats = Math.round((z1 - z0) / 0.52);
      const wide = (z1 - z0) / seats;
      b.paint(CLOTH);
      for (let i = 0; i < seats; i++) {
        const [s, e] = [z0 + i * wide + 0.02, z0 + (i + 1) * wide - 0.02];
        b.box([a, FLOOR + 0.36, s], [c, FLOOR + 0.46, e], 'd');
        const back = side * (inner - 0.09);
        b.box([Math.min(side * inner, back), FLOOR + 0.46, s], [Math.max(side * inner, back), FLOOR + 0.98, e], 'd');
      }
      // A glass screen at both ends.
      for (const z of [z0, z1]) b.paint(POLE).bar([side * (inner - SEAT), FLOOR, z], [side * (inner - SEAT), CEILING, z], 0.035, 6);
    }
  }
  b.paint(POLE);
  for (const side of [-1, 1]) {
    b.bar([side * 1.02, CEILING - 0.3, Math.max(from + 0.3, -9.2)], [side * 1.02, CEILING - 0.3, Math.min(to - 0.3, 9.2)], 0.03, 6);
    for (const z of [-3.4, -1.1, 1.1, 3.4]) b.bar([side * 1.02, CEILING - 0.3, z], [side * 1.02, CEILING, z], 0.03, 6);
  }
}

/** The gangway that joins two cars: half of it, at one end. */
function passage(b: Builder, end: number): void {
  const inner = WIDE - 0.09;
  const z = end * 9.65;
  const out = end * 10.0;
  const face = (x0: number, x1: number, y0: number, y1: number, at: number, way: number): void => {
    const [a, c] = way > 0 ? [x0, x1] : [x1, x0];
    b.quad([a, y0, at], [c, y0, at], [c, y1, at], [a, y1, at]);
  };
  const top = FLOOR + 2.05;
  for (const [at, way, paint] of [[z, end, { ...HULL, colour: '#0d2f36' }], [z - end * 0.07, -end, LINING]] as const) {
    b.paint(paint);
    const [w, low, high] = way === end ? [WIDE - 0.02, 0.72, 3.45] : [inner, FLOOR, CEILING];
    face(-w, -PASSAGE, low, high, at, way);
    face(PASSAGE, w, low, high, at, way);
    face(-PASSAGE, PASSAGE, top, high, at, way);
    if (way === end) face(-PASSAGE, PASSAGE, low, FLOOR - 0.02, at, way);
  }
  // Black rubber folds.
  b.paint({ colour: '#1a1b1c', rough: 0.9, dirt: 0.5 });
  const [z0, z1] = [Math.min(z - end * 0.07, out), Math.max(z - end * 0.07, out)];
  for (const side of [-1, 1]) {
    const [a, c] = [side * PASSAGE, side * (PASSAGE + 0.14)].sort((p, q) => p - q) as [number, number];
    b.box([a, FLOOR - 0.1, z0], [c, top + 0.14, z1]);
  }
  b.box([-PASSAGE, top, z0], [PASSAGE, top + 0.14, z1], 'lr');
  b.paint({ colour: '#7d8284', rough: 0.4, metal: 0.7, dirt: 0.4 }).box([-PASSAGE, FLOOR - 0.06, z0], [PASSAGE, FLOOR, z1], 'lr');
}

/** Boxes and pipes below the floor. */
function underside(b: Builder, half: number, seed: number): void {
  b.paint(UNDER);
  b.box([-WIDE + 0.06, 0.95, -half], [WIDE - 0.06, 1.08, half], 'u');
  const boxes = [[-4.6, -2.2, 0.42], [-1.8, 0.9, 0.36], [1.3, 2.6, 0.5], [3, 4.7, 0.4]] as const;
  boxes.forEach(([z0, z1, low], i) => {
    const flip = (i + seed) % 2 === 0 ? 1 : -1;
    b.paint(i % 2 === 0 ? UNDER : { ...UNDER, colour: '#3a3d3e' });
    b.box([-WIDE + 0.16 + (flip > 0 ? 0 : 0.35), low, z0], [WIDE - 0.16 - (flip > 0 ? 0.35 : 0), 0.96, z1], 'u');
  });
}

/** Coupling and buffers. */
function coupling(b: Builder, end: number, half: number, buffers: boolean): void {
  b.paint({ colour: '#1d1e1f', rough: 0.7, metal: 0.5, dirt: 0.8 });
  b.box([-0.14, 0.78, Math.min(end * (half - 0.3), end * (half + 0.42))], [0.14, 1.02, Math.max(end * (half - 0.3), end * (half + 0.42))]);
  if (!buffers) return;
  for (const side of [-0.87, 0.87]) {
    b.bar([side, 1.05, end * (half - 0.1)], [side, 1.05, end * (half + 0.36)], 0.2, 8);
    b.bar([side, 1.05, end * (half + 0.36)], [side, 1.05, end * (half + 0.42)], 0.44, 10);
  }
}

/** The sides of a coach between two ends, with holes for the doors. */
function sides(b: Builder, from: number, to: number): void {
  for (const side of [-1, 1]) {
    const [d0, d1] = DOORS;
    windowed(b, side, from, d0 - DOOR, from < -8 ? 2 : 1);
    windowed(b, side, d0 + DOOR, d1 - DOOR, 5);
    windowed(b, side, d1 + DOOR, to, 2);
    for (const z of DOORS) {
      wall(b, side, z - DOOR, z + DOOR, 0.72, FLOOR - 0.01);
      wall(b, side, z - DOOR, z + DOOR, LINTEL, SHOULDER);
      // Sill, and the sides of the opening.
      const [x0, x1] = [side * (WIDE - 0.09), side * WIDE].sort((p, q) => p - q) as [number, number];
      b.paint({ colour: '#b9a03a', rough: 0.5, metal: 0.3, dirt: 0.4 }).box([x0, FLOOR - 0.03, z - DOOR], [x1, FLOOR + 0.004, z + DOOR], 'd');
      b.paint({ colour: '#22282a', rough: 0.5, dirt: 0.3 });
      b.box([x0, FLOOR, z - DOOR - 0.03], [x1, LINTEL, z - DOOR], 'ud').box([x0, FLOOR, z + DOOR], [x1, LINTEL, z + DOOR + 0.03], 'ud').box([x0, LINTEL, z - DOOR], [x1, LINTEL + 0.02, z + DOOR]);
      // A lamp over each door shows that it is open.
      b.paint({ colour: '#ffb347', glow: 2.6, lit: 'door', dirt: 0 });
      const x = side * (WIDE + 0.02);
      b.box([Math.min(x, side * WIDE), LINTEL + 0.06, z - 0.09], [Math.max(x, side * WIDE), LINTEL + 0.12, z + 0.09]);
    }
  }
}

export function coach(): Builder {
  const b = new Builder();
  const [from, to] = [-9.65, 9.65];
  sides(b, from, to);
  sweepRoof(b, from, to);
  interior(b, from, to);
  passage(b, -1);
  passage(b, 1);
  underside(b, 9.4, 1);
  for (const side of [-1, 1]) lettering(b, side, 'number', side * 8.3, 0.9, 1.25, 1.5);
  // Air conditioning.
  b.paint(SKIN);
  for (const z of [-5.5, 5.5]) b.box([-0.75, ROOF - 0.06, z - 1.3], [0.75, ROOF + 0.09, z + 1.3], 'd');
  return b;
}

/** The first car. Turned round, it is the last one too. */
export function cab(): Builder {
  const b = new Builder();
  const to = 9.65;
  sides(b, CAB, to);
  sweepRoof(b, CAB, to);
  interior(b, CAB + 0.05, to);
  passage(b, 1);
  underside(b, 9.2, 0);
  for (const side of [-1, 1]) {
    lettering(b, side, 'company', 0, 3.3, 1.02, 1.56);
    lettering(b, side, 'number', side * 8.3, 0.9, 1.25, 1.5);
  }
  // The wall behind the driver.
  const inner = WIDE - 0.09;
  b.paint({ colour: '#3f5a5e', rough: 0.6, dirt: 0.1 }).quad([-inner, FLOOR, CAB + 0.06], [inner, FLOOR, CAB + 0.06], [inner, CEILING, CAB + 0.06], [-inner, CEILING, CAB + 0.06]);
  b.paint({ colour: '#ffffff', rough: 0.5, dirt: 0 }).quad([-0.45, CEILING - 0.34, CAB + 0.075], [0.45, CEILING - 0.34, CAB + 0.075], [0.45, CEILING - 0.18, CAB + 0.075], [-0.45, CEILING - 0.18, CAB + 0.075], signUv('notice'));

  // The nose: the same section gets lower and narrower towards the front.
  const stops: [z: number, wide: number, top: number, foot: number][] = [[CAB, 1, 1, 0.72], [-8.2, 1, 0.985, 0.7], [-8.95, 0.965, 0.9, 0.66], [-9.5, 0.9, 0.7, 0.62], [-9.85, 0.8, 0.44, 0.62], [-10.0, 0.7, 0.34, 0.64]];
  const at = (i: number, k: number): P3 => {
    const [z = 0, w = 1, t = 1, foot = 0.7] = stops[i] ?? [];
    const [x, y] = SECTION[k] ?? [0, 0];
    return [x * w, k === 0 || k === SECTION.length - 1 ? foot : foot + (y - 0.72) * t, z];
  };
  for (let i = 0; i + 1 < stops.length; i++) {
    for (let k = 0; k + 1 < SECTION.length; k++) {
      const middle = k >= 3 && k <= 7;
      const window = i >= 1 && i <= 2 && middle;
      const quarter = i === 1 && (k === 1 || k === 9);
      if (quarter) {
        // A side window for the driver.
        const [p, q, r, s] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
        const mix = (e: P3, f: P3, t: number): P3 => [e[0] + (f[0] - e[0]) * t, e[1] + (f[1] - e[1]) * t, e[2] + (f[2] - e[2]) * t];
        const [low, high] = k === 1 ? [0.36, 0.86] : [0.14, 0.64];
        const strip = (t0: number, t1: number): void => { b.quad(mix(p, s, t0), mix(q, r, t0), mix(q, r, t1), mix(p, s, t1)); };
        b.paint(HULL);
        strip(0, low);
        strip(high, 1);
        b.paint({ colour: '#0a0d0f', rough: 0.06, dirt: 0.05 });
        strip(low, high);
        continue;
      }
      const face = i >= 3;
      b.paint(window ? { colour: '#07090b', rough: 0.05, dirt: 0.1 } : face && k >= 1 && k <= 9 ? { colour: '#e8b21a', rough: 0.35, dirt: 0.5 } : i === 2 && middle ? { colour: '#0a0c0e', rough: 0.15 } : HULL);
      b.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
    }
  }
  const front = stops.length - 1;
  b.paint({ colour: '#e8b21a', rough: 0.35, dirt: 0.5 });
  for (let k = 1; k + 1 < SECTION.length - 1; k += 1) b.quad(at(front, 0), at(front, k + 1), at(front, k), at(front, k));
  b.quad(at(front, 0), at(front, SECTION.length - 1), at(front, SECTION.length - 2), at(front, SECTION.length - 2));
  // Lamps, white above red.
  for (const side of [-1, 1]) {
    b.paint({ colour: '#0c0e10', rough: 0.2, dirt: 0.1 }).box([side * 0.74 - 0.2, 1.12, -10.02], [side * 0.74 + 0.2, 1.4, -9.6]);
    b.paint({ colour: '#fff6e0', rough: 0.2, glow: 4, lit: 'head', dirt: 0 }).box([side * 0.68 - 0.1, 1.18, -10.05], [side * 0.68 + 0.1, 1.34, -10.0]);
    b.paint({ colour: '#ff1c10', rough: 0.2, glow: 3, lit: 'tail', dirt: 0 }).box([side * 0.87 - 0.055, 1.18, -10.05], [side * 0.87 + 0.055, 1.34, -10.0]);
  }
  b.paint({ colour: '#fff6e0', rough: 0.2, glow: 3.4, lit: 'head', dirt: 0 }).box([-0.09, 3.0, -8.93], [0.09, 3.1, -8.74]);
  b.paint({ colour: '#15181a', rough: 0.4 }).bar([-0.1, 2.12, -9.62], [0.42, 2.55, -9.38], 0.025);
  // The plough below, and the coupling behind its flap.
  b.paint({ ...UNDER, colour: '#1c2022' });
  b.quad([-0.95, 0.36, -9.75], [0.95, 0.36, -9.75], [1.0, 0.72, -9.95], [-1.0, 0.72, -9.95]).quad([0.95, 0.36, -9.75], [-0.95, 0.36, -9.75], [-1.0, 0.72, -9.95], [1.0, 0.72, -9.95]);
  for (const side of [-1, 1]) {
    const x = side * 0.95;
    const y = side * (WIDE - 0.14);
    b.quad([x, 0.36, -9.75], [y, 0.4, -8.6], [side * (WIDE - 0.1), 0.72, -8.6], [side, 0.72, -9.95]).quad([side, 0.72, -9.95], [side * (WIDE - 0.1), 0.72, -8.6], [y, 0.4, -8.6], [x, 0.36, -9.75]);
  }
  pantograph(b, 6.2);
  return b;
}

/** Folded up against the wire. */
function pantograph(b: Builder, z: number): void {
  b.paint({ colour: '#5a3227', rough: 0.3, dirt: 0.3 });
  for (const x of [-0.45, 0.45]) for (const dz of [-0.5, 0.5]) b.bar([x, ROOF - 0.05, z + dz], [x, ROOF + 0.16, z + dz], 0.13, 6);
  b.paint({ colour: '#3c4042', rough: 0.45, metal: 0.6, dirt: 0.3 });
  for (const x of [-0.45, 0.45]) b.bar([x, ROOF + 0.18, z - 0.7], [x, ROOF + 0.18, z + 0.7], 0.06);
  for (const x of [-0.4, 0.4]) b.bar([x, ROOF + 0.2, z + 0.6], [x * 0.7, 4.3, z - 0.75], 0.05).bar([x * 0.7, 4.3, z - 0.75], [x * 0.9, 4.72, z + 0.25], 0.035);
  b.bar([-0.28, 4.3, z - 0.75], [0.28, 4.3, z - 0.75], 0.04);
  b.paint({ colour: '#1b1c1d', rough: 0.6, metal: 0.5 }).bar([-0.62, 4.75, z + 0.25], [0.62, 4.75, z + 0.25], 0.05);
  for (const side of [-1, 1]) b.bar([side * 0.62, 4.75, z + 0.25], [side * 0.82, 4.62, z + 0.25], 0.04);
}

/** One leaf of a door, at its place when it is shut. `leaf` is -1 for the one ahead. */
export function doorLeaf(side: number, leaf: number): Builder {
  const b = new Builder();
  const [z0, z1] = leaf < 0 ? [-DOOR, 0] : [0, DOOR];
  const [low, high] = [1.84, 2.98];
  const [x0, x1] = [side * (WIDE - 0.035), side * (WIDE + 0.012)].sort((p, q) => p - q) as [number, number];
  b.paint(LEAF);
  b.box([x0, FLOOR, z0 + 0.005], [x1, low, z1 - 0.005]).box([x0, high, z0 + 0.005], [x1, LINTEL, z1 - 0.005]);
  b.box([x0, low, z0 + 0.005], [x1, high, z0 + 0.1], 'ud').box([x0, low, z1 - 0.1], [x1, high, z1 - 0.005], 'ud');
  b.use('glass').quad([side * WIDE, low, side > 0 ? z1 - 0.1 : z0 + 0.1], [side * WIDE, low, side > 0 ? z0 + 0.1 : z1 - 0.1], [side * WIDE, high, side > 0 ? z0 + 0.1 : z1 - 0.1], [side * WIDE, high, side > 0 ? z1 - 0.1 : z0 + 0.1]);
  return b;
}

/** Two axles and what holds them. In its own metres, with the middle at the line. */
export function bogie(): Builder {
  const b = new Builder();
  const radius = 0.42;
  const y = 0.28 + radius;
  for (const z of [-1.15, 1.15]) {
    b.paint({ colour: '#3a3633', rough: 0.7, metal: 0.5, dirt: 0.8 }).bar([-0.75, y, z], [0.75, y, z], 0.16, 6);
    for (const x of [-0.7525, 0.7525]) {
      b.paint({ colour: '#514841', rough: 0.6, metal: 0.6, dirt: 0.7 }).disc([x, y, z], radius, 0.13, 16);
      b.paint({ colour: '#aaa49c', rough: 0.25, metal: 0.95, dirt: 0 }).disc([x, y, z], radius + 0.004, 0.07, 16);
    }
    b.paint(UNDER);
    for (const x of [-0.98, 0.98]) b.box([x - 0.12, y - 0.14, z - 0.17], [x + 0.12, y + 0.16, z + 0.17]);
  }
  b.paint(UNDER);
  for (const side of [-1, 1]) {
    b.box([side * 0.98 - 0.08, 0.72, -1.5], [side * 0.98 + 0.08, 0.9, 1.5]);
    b.box([side * 0.98 - 0.1, 0.58, -0.45], [side * 0.98 + 0.1, 0.72, 0.45]);
    b.paint({ colour: '#6a5a3a', rough: 0.7, metal: 0.3, dirt: 0.9 });
    for (const z of [-0.28, 0.28]) b.bar([side * 1.0, 0.66, z], [side * 1.0, 0.96, z], 0.2, 8);
    b.paint(UNDER);
  }
  b.box([-1, 0.7, -0.24], [1, 0.92, 0.24]);
  return b;
}

export function loco(): Builder {
  const b = new Builder();
  const body = { colour: '#e0a021', rough: 0.4, metal: 0.1, dirt: 0.8 };
  const dark = { colour: '#2a3237', rough: 0.5, metal: 0.2, dirt: 0.8 };
  // The body is a little narrower than its cabs, with a walkway of grilles.
  const side: readonly P2[] = [[1.3, 1.02], [1.3, 3.0], [1.05, 3.42], [0.5, 3.6], [-0.5, 3.6], [-1.05, 3.42], [-1.3, 3.0], [-1.3, 1.02]];
  const long = 7.55;
  for (let k = 0; k + 1 < side.length; k++) {
    const [p = [0, 0], q = [0, 0]] = [side[k], side[k + 1]];
    b.paint(k === 0 || k === side.length - 2 ? body : dark);
    b.quad([p[0], p[1], long], [p[0], p[1], -long], [q[0], q[1], -long], [q[0], q[1], long]);
  }
  for (const s of [-1, 1]) {
    const x = s * 1.312;
    const panel = (z0: number, z1: number, y0: number, y1: number, uv?: SignName): void => {
      const [a, c] = s > 0 ? [z1, z0] : [z0, z1];
      b.quad([x, y0, a], [x, y0, c], [x, y1, c], [x, y1, a], uv ? signUv(uv) : undefined);
    };
    b.paint(dark);
    panel(-long, long, 1.02, 1.3);
    for (const z of [-6.3, -4.7, 3.4, 5, 6.6]) {
      b.paint({ colour: '#1b1f22', rough: 0.8, dirt: 0.9 });
      panel(z - 0.62, z + 0.62, 1.75, 2.9);
      b.paint({ colour: '#4a5054', rough: 0.6, metal: 0.4, dirt: 0.8 });
      for (let y = 1.85; y < 2.85; y += 0.16) b.box([Math.min(x, x + s * 0.03), y, z - 0.6], [Math.max(x, x + s * 0.03), y + 0.05, z + 0.6]);
    }
    b.paint({ colour: '#ffffff', rough: 0.4, dirt: 0.5 });
    panel(-3.6, 2.4, 1.55, 2.75, 'freight');
  }
  // Fans and pipes on the roof.
  b.paint({ colour: '#1c2023', rough: 0.8, dirt: 1 });
  for (const z of [-5.4, -3.6, 5.6]) b.disc([0, 0, 0], 0.001, 0.001, 3).bar([0, 3.58, z], [0, 3.7, z], 1.05, 12);
  b.box([-0.35, 3.58, 0.6], [0.35, 3.78, 2.2], 'd');
  for (const end of [-1, 1]) {
    // A cab with a steep front.
    const z = (value: number): number => end * value;
    const w = 1.34;
    for (const s of [-1, 1]) {
      const out = s * end > 0;
      const quad = (p: P3, q: P3, r: P3, t: P3): void => { if (out) b.quad(q, p, t, r); else b.quad(p, q, r, t); };
      const x = s * w;
      b.paint(body);
      quad([x, 1.0, z(7.5)], [x, 1.0, z(10.1)], [x, 2.05, z(10.1)], [x, 2.05, z(7.5)]);
      quad([x, 2.05, z(7.5)], [x, 2.05, z(8.3)], [x, 3.05, z(8.3)], [x, 3.05, z(7.5)]);
      quad([x, 2.05, z(9.2)], [x, 2.05, z(10.1)], [x, 3.05, z(9.55)], [x, 3.05, z(9.2)]);
      quad([x, 3.05, z(7.5)], [x, 3.05, z(9.55)], [s * 1.02, 3.46, z(9.4)], [s * 1.02, 3.46, z(7.5)]);
      b.paint({ colour: '#07090b', rough: 0.06, dirt: 0.15 });
      quad([x, 2.05, z(8.3)], [x, 2.05, z(9.2)], [x, 3.05, z(9.2)], [x, 3.05, z(8.3)]);
      b.paint({ colour: '#c9ccc8', rough: 0.4, metal: 0.6 });
      b.bar([s * 1.39, 1.15, z(8.15)], [s * 1.39, 2.1, z(8.15)], 0.03);
    }
    const f = (p: P3, q: P3, r: P3, t: P3): void => { if (end > 0) b.quad(p, q, r, t); else b.quad(q, p, t, r); };
    b.paint(body);
    f([-w, 1.0, z(10.1)], [w, 1.0, z(10.1)], [w, 2.05, z(10.1)], [-w, 2.05, z(10.1)]);
    b.paint({ colour: '#07090b', rough: 0.06, dirt: 0.15 });
    f([-w, 2.05, z(10.1)], [w, 2.05, z(10.1)], [w, 3.05, z(9.55)], [-w, 3.05, z(9.55)]);
    b.paint(dark);
    f([-w, 3.05, z(9.55)], [w, 3.05, z(9.55)], [1.02, 3.46, z(9.4)], [-1.02, 3.46, z(9.4)]);
    f([-1.02, 3.46, z(9.4)], [1.02, 3.46, z(9.4)], [1.02, 3.46, z(7.5)], [-1.02, 3.46, z(7.5)]);
    b.paint(body);
    f([-0.05, 2.05, z(10.115)], [0.05, 2.05, z(10.115)], [0.05, 3.05, z(9.565)], [-0.05, 3.05, z(9.565)]);
    for (const s of [-1, 1]) {
      const [near, far] = [Math.min(z(10.1), z(10.14)), Math.max(z(10.1), z(10.14))];
      b.paint({ colour: '#fff6e0', rough: 0.2, glow: 4, lit: end < 0 ? 'head' : 'tail', dirt: 0 });
      if (end < 0) b.box([s * 0.95 - 0.12, 1.42, near], [s * 0.95 + 0.12, 1.62, far]);
      else b.paint({ colour: '#ff1c10', rough: 0.2, glow: 3, lit: 'tail', dirt: 0 }).box([s * 0.95 - 0.08, 1.42, near], [s * 0.95 + 0.08, 1.58, far]);
    }
    b.paint({ colour: '#ffffff', rough: 0.4, dirt: 0.4 });
    f([-0.42, 1.35, z(10.115)], [0.42, 1.35, z(10.115)], [0.42, 1.6, z(10.115)], [-0.42, 1.6, z(10.115)]);
    coupling(b, end, 10.05, true);
  }
  // The tank between the bogies, and the frame.
  b.paint(UNDER).box([-1.28, 0.95, -9.9], [1.28, 1.04, 9.9], 'u').box([-1.2, 0.42, -3.4], [1.2, 0.96, 3.4], 'u');
  return b;
}

/** A wagon for steel's coal and stone. The load lies a little below its rim. */
export function hopper(): Builder {
  const b = new Builder();
  const [half, top] = [6.1, 3.05];
  const steel = { colour: '#4d5c60', rough: 0.65, metal: 0.25, dirt: 1 };
  const [w, low] = [1.33, 1.55];
  for (const s of [-1, 1]) {
    const flip = (p: P3, q: P3, r: P3, t: P3): void => { if (s > 0) b.quad(p, q, r, t); else b.quad(q, p, t, r); };
    b.paint(steel);
    flip([s * w, low, half], [s * w, low, -half], [s * w, top, -half], [s * w, top, half]);
    flip([s * 0.75, 0.75, half - 1.9], [s * 0.75, 0.75, -half + 1.9], [s * w, low, -half], [s * w, low, half]);
    b.paint({ ...steel, colour: '#3c484b' });
    flip([s * (w - 0.07), top, -half], [s * (w - 0.07), top, half], [s * (w - 0.2), 2.6, half], [s * (w - 0.2), 2.6, -half]);
    b.paint(steel);
    for (let z = -half + 0.25; z <= half; z += 1.12) b.box([Math.min(s * w, s * (w + 0.05)), low, z - 0.05], [Math.max(s * w, s * (w + 0.05)), top, z + 0.05], 'd');
    b.box([Math.min(s * (w - 0.07), s * (w + 0.04)), top - 0.05, -half], [Math.max(s * (w - 0.07), s * (w + 0.04)), top + 0.03, half]);
    const e = (p: P3, q: P3, r: P3, t: P3): void => { if (s > 0) b.quad(p, q, r, t); else b.quad(q, p, t, r); };
    e([-w, low, s * half], [w, low, s * half], [w, top, s * half], [-w, top, s * half]);
    e([-0.75, 0.75, s * (half - 1.9)], [0.75, 0.75, s * (half - 1.9)], [w, low, s * half], [-w, low, s * half]);
    b.box([-w, top - 0.05, Math.min(s * half, s * (half - 0.08))], [w, top + 0.03, Math.max(s * half, s * (half - 0.08))]);
    b.paint({ colour: '#8d9a94', rough: 0.6, dirt: 0.9 });
    flip([s * (w + 0.055), 1.7, 0.5], [s * (w + 0.055), 1.7, 0.02], [s * (w + 0.055), 1.98, 0.02], [s * (w + 0.055), 1.98, 0.5]);
    coupling(b, s, half, true);
  }
  // Heaps of stone.
  b.paint({ colour: '#4a423a', rough: 1, dirt: 0.9 });
  const heap = (z: number): number => 2.62 + 0.24 * Math.abs(Math.sin(z * 0.9 + 0.6));
  for (let z = -half + 0.1; z < half - 0.15; z += 0.6) {
    const next = Math.min(half - 0.1, z + 0.6);
    for (const [x0, x1, l0, l1] of [[-w + 0.15, -0.5, -0.14, 0.05], [-0.5, 0.45, 0.05, 0], [0.45, w - 0.15, 0, -0.16]] as const) {
      b.quad([x0, heap(next) + l0, next], [x1, heap(next) + l1, next], [x1, heap(z) + l1, z], [x0, heap(z) + l0, z]);
    }
  }
  b.paint(UNDER).box([-0.5, 0.86, -half], [0.5, 1.06, half]);
  return b;
}

/** A flat wagon with a container on it. */
export function boxWagon(sign: 'box1' | 'box2' | 'box3'): Builder {
  const b = new Builder();
  const half = 6.9;
  const colour = { box1: '#8c2f26', box2: '#23598a', box3: '#b9bdb6' }[sign];
  b.paint({ colour: '#5a4438', rough: 0.8, metal: 0.2, dirt: 1 }).box([-1.25, 0.9, -half], [1.25, 1.12, half]);
  for (const x of [-0.5, 0.5]) b.box([x - 0.08, 0.6, -3.2], [x + 0.08, 0.92, 3.2], 'u');
  const [w, l, low, top] = [1.22, 6.1, 1.16, 3.62];
  const paint = { colour, rough: 0.55, metal: 0.15, dirt: 0.85 };
  b.paint(paint);
  b.box([-w + 0.03, low, -l + 0.03], [w - 0.03, top, l - 0.03]);
  // Ribs, corner posts and rails.
  for (const s of [-1, 1]) {
    for (let z = -l + 0.3; z < l - 0.2; z += 0.3) if (Math.abs(z) > 2.5) b.box([Math.min(s * w, s * (w - 0.03)), low + 0.14, z - 0.075], [Math.max(s * w, s * (w - 0.03)), top - 0.1, z + 0.075], 'ud');
    for (const e of [-1, 1]) b.box([s * w - 0.08, low, e * l - 0.08], [s * w + 0.02, top + 0.01, e * l + 0.02]);
    b.box([s * w - 0.05, low, -l], [s * w + 0.02, low + 0.14, l]).box([s * w - 0.05, top - 0.1, -l], [s * w + 0.02, top + 0.01, l]);
    const x = s * (w + 0.004);
    const [a, c] = s > 0 ? [2.45, -2.45] : [-2.45, 2.45];
    b.paint({ colour: '#ffffff', rough: 0.55, dirt: 0.75 }).quad([x, low + 0.75, a], [x, low + 0.75, c], [x, low + 1.67, c], [x, low + 1.67, a], signUv(sign));
    b.paint({ colour: '#9a9d99', rough: 0.5, metal: 0.5, dirt: 0.6 });
    for (const bar of [-0.8, -0.3, 0.3, 0.8]) b.bar([bar, low + 0.1, l + 0.03], [bar, top - 0.1, l + 0.03], 0.04);
    b.paint(paint);
    coupling(b, s, half, true);
    b.paint(paint);
  }
  return b;
}

export const MODELS: Readonly<Record<CarKind, () => Builder>> = { cab, coach, loco, hopper, box1: () => boxWagon('box1'), box2: () => boxWagon('box2'), box3: () => boxWagon('box3') };

/** What is solid about a car: boxes from corner to corner. Doors come after, because they open. */
export type Block = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

export function blocksOf(kind: CarKind): Block[] {
  const blocks: Block[] = [];
  const add = (...block: Block): void => { blocks.push(block); };
  if (kind === 'cab' || kind === 'coach') {
    const from = kind === 'cab' ? CAB : -9.65;
    add(-WIDE, WIDE, 0.55, FLOOR, kind === 'cab' ? -9.6 : -9.65, 9.65);
    add(-WIDE + 0.1, WIDE - 0.1, CEILING, ROOF, kind === 'cab' ? -8.4 : -9.65, 9.65);
    const [d0, d1] = DOORS;
    for (const side of [-1, 1]) {
      const [x0, x1] = [side * (WIDE - 0.1), side * WIDE].sort((p, q) => p - q) as [number, number];
      for (const [z0, z1] of [[from, d0 - DOOR], [d0 + DOOR, d1 - DOOR], [d1 + DOOR, 9.65]] as const) add(x0, x1, FLOOR, CEILING + 0.1, z0, z1);
      for (const z of DOORS) add(x0, x1, LINTEL, CEILING + 0.1, z - DOOR, z + DOOR);
      const inner = WIDE - 0.1;
      const [s0, s1] = [side * inner, side * (inner - SEAT)].sort((p, q) => p - q) as [number, number];
      for (const [z0, z1] of BENCHES) if (z0 >= from) add(s0, s1, FLOOR, FLOOR + 0.46, z0, z1);
    }
    for (const end of [-1, 1]) {
      if (kind === 'cab' && end < 0) {
        add(-WIDE, WIDE, 0.6, 2.4, -9.95, CAB);
        add(-WIDE, WIDE, 2.4, ROOF - 0.12, -8.95, CAB);
        continue;
      }
      const [z0, z1] = end < 0 ? [-9.65, -9.56] : [9.56, 9.65];
      for (const side of [-1, 1]) {
        const [x0, x1] = [side * PASSAGE, side * WIDE].sort((p, q) => p - q) as [number, number];
        add(x0, x1, FLOOR, CEILING + 0.1, z0, z1);
        const [f0, f1] = [side * PASSAGE, side * (PASSAGE + 0.12)].sort((p, q) => p - q) as [number, number];
        add(f0, f1, FLOOR, CEILING, Math.min(end * 9.6, end * 10.02), Math.max(end * 9.6, end * 10.02));
      }
      // The floors of two cars overlap a little, so that nobody falls between them.
      add(-PASSAGE - 0.12, PASSAGE + 0.12, 0.7, FLOOR, Math.min(end * 9.6, end * 10.15), Math.max(end * 9.6, end * 10.15));
      add(-1.1, 1.1, CEILING, ROOF - 0.03, Math.min(end * 9.6, end * 10.15), Math.max(end * 9.6, end * 10.15));
    }
    return blocks;
  }
  const { half } = CARS[kind];
  if (kind === 'loco') add(-1.32, 1.32, 0.45, 3.5, -10.1, 10.1);
  else if (kind === 'hopper') {
    add(-1.33, 1.33, 0.75, 2.6, -half, half);
    for (const side of [-1, 1]) {
      add(Math.min(side * 1.2, side * 1.36), Math.max(side * 1.2, side * 1.36), 2.5, 3.07, -half, half);
      add(-1.33, 1.33, 2.5, 3.07, Math.min(side * half, side * (half - 0.12)), Math.max(side * half, side * (half - 0.12)));
    }
  } else {
    add(-1.25, 1.25, 0.6, 1.14, -half, half);
    add(-1.24, 1.24, 1.14, 3.62, -6.12, 6.12);
  }
  // Over the couplings, so that nobody gets between two wagons.
  for (const end of [-1, 1]) add(-0.9, 0.9, 0.7, 1.1, Math.min(end * half, end * (half + 0.4)), Math.max(end * half, end * (half + 0.4)));
  return blocks;
}

/** The solid doors: for each side, one block for both leaves. */
export function doorBlocks(): { side: 1 | -1; block: Block }[] {
  return ([-1, 1] as const).flatMap((side) => DOORS.map((z) => ({
    side,
    block: [side < 0 ? -WIDE : WIDE - 0.1, side < 0 ? -WIDE + 0.1 : WIDE, FLOOR, LINTEL, z - DOOR, z + DOOR] as const,
  })));
}
