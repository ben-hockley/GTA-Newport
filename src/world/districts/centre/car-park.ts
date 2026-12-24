/**
 * The Kingsway car park: five decks round a stack of straight ramps, all of it to drive on. In its
 * frame x runs south along Kingsway from the north-east corner, and z goes from the street to the back.
 */
import type { LampOptions } from '../../../engine/lamps.ts';
import type { Frame } from './works.ts';

export const CAR_PARK = {
  length: 58,
  width: 26,
  storey: 3.1,
  /** Above the ground floor. The last is the open top. */
  decks: 4,
  ramp: { x: [16, 42], z: [10.8, 15.2] },
  stairs: { x: [51, 57.7], z: [20.4, 25.7] },
  /** Openings on the street and at the back. */
  entry: [4.5, 11.5],
} as const;

const SLAB = 0.28;
const [L, W] = [CAR_PARK.length, CAR_PARK.width];
const CONCRETE = 'concrete-cast';
const BOARD = 'concrete-board';
const YELLOW = 'painted-metal #9a7d2c';
const STEEL = 'painted-metal #4a5054';

export interface Bay {
  /** In the frame. */
  x: number;
  y: number;
  z: number;
  /** Which way a car parked nose in looks: -1 to the street, 1 to the back. */
  nose: 1 | -1;
  deck: number;
}

type Range = readonly [number, number];

/** A deck with rectangular holes in it. */
function slab(f: Frame, y: number, holes: readonly { x: Range; z: Range }[]): void {
  const cuts = [...new Set([0, L, ...holes.flatMap(({ x }) => x)])].toSorted((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [x0 = 0, x1 = 0] = [cuts[i], cuts[i + 1]];
    const open = holes.filter(({ x }) => x[0] <= x0 && x[1] >= x1).map(({ z }) => z).toSorted((a, b) => a[0] - b[0]);
    let z = 0;
    for (const [from, to] of [...open, [W, W] as const]) {
      if (from - z > 0.01) f.box(CONCRETE, [x0, x1], [y - SLAB, y], [z, from]);
      z = to;
    }
  }
}

/** Parking bays, for whoever puts cars in them. */
export function bays(): Bay[] {
  const found: Bay[] = [];
  for (let deck = 0; deck <= CAR_PARK.decks; deck++) {
    const y = deck * CAR_PARK.storey;
    for (let x = 1.6; x < L - 1; x += 2.5) {
      const entry = deck === 0 && x > CAR_PARK.entry[0] - 1.4 && x < CAR_PARK.entry[1] + 1.4;
      if (!entry) found.push({ x, y, z: 2.7, nose: -1, deck });
      if (!entry && x < CAR_PARK.stairs.x[0] - 1.4) found.push({ x, y, z: W - 2.7, nose: 1, deck });
    }
  }
  return found;
}

/** `street` and `back` are the heights of the ground outside the two openings, above the ground floor. */
export function buildCarPark(f: Frame, { street, back }: { street: number; back: number }): LampOptions[] {
  const { storey, decks, ramp, stairs, entry } = CAR_PARK;
  const lights: LampOptions[] = [];
  const top = decks * storey;

  // The ground floor stands on a plinth. Its two ways in slope down to the ground outside.
  const dip = 5;
  for (const [x0, x1] of [[0, entry[0]], [entry[1], L]] as const) f.box(CONCRETE, [x0, x1], [-3, 0], [0, W]);
  f.box(CONCRETE, [entry[0], entry[1]], [-3, 0], [dip, W - dip]);
  f.beam(CONCRETE, [(entry[0] + entry[1]) / 2, street - 0.05, -1.2], [(entry[0] + entry[1]) / 2, 0, dip], entry[1] - entry[0], 0.5, { top: true });
  f.beam(CONCRETE, [(entry[0] + entry[1]) / 2, back - 0.05, W + 1.2], [(entry[0] + entry[1]) / 2, 0, W - dip], entry[1] - entry[0], 0.5, { top: true });

  for (let deck = 1; deck <= decks; deck++) slab(f, deck * storey, [ramp, stairs]);

  // The ramps, one above the other. Each climbs a floor.
  const middle = (ramp.z[0] + ramp.z[1]) / 2;
  for (let deck = 0; deck < decks; deck++) {
    f.beam(CONCRETE, [ramp.x[0], deck * storey, middle], [ramp.x[1], (deck + 1) * storey, middle], ramp.z[1] - ramp.z[0], SLAB, { top: true });
    // Grooves for grip, which also show where the ramp is.
    for (let x = ramp.x[0] + 0.8; x < ramp.x[1]; x += 1.3) {
      const y = (deck + (x - ramp.x[0]) / (ramp.x[1] - ramp.x[0])) * storey;
      f.beam('asphalt-worn', [x, y + 0.006, ramp.z[0] + 0.3], [x, y + 0.006, ramp.z[1] - 0.3], 0.16, 0.01, { ghost: true });
    }
  }
  // Walls beside them, and at the end that has no way in.
  for (let deck = 0; deck <= decks; deck++) {
    const y = deck * storey;
    for (const z of ramp.z) {
      f.box(BOARD, [ramp.x[0], ramp.x[1]], [y - 0.05, y + 0.95], z === ramp.z[0] ? [z - 0.18, z] : [z, z + 0.18]);
      f.box(YELLOW, [ramp.x[0], ramp.x[1]], [y + 0.95, y + 1.02], z === ramp.z[0] ? [z - 0.19, z + 0.01] : [z - 0.01, z + 0.19], { ghost: true });
    }
  }
  for (const z of [[ramp.z[0] - 0.18, ramp.z[0]], [ramp.z[1], ramp.z[1] + 0.18]] as const) f.box(BOARD, [30, ramp.x[1]], [0.9, storey - SLAB], z);
  f.box(BOARD, [ramp.x[1] - 0.18, ramp.x[1]], [0, storey - SLAB], ramp.z);
  f.box(BOARD, [ramp.x[0] - 0.18, ramp.x[0]], [top - 0.05, top + 0.95], [ramp.z[0] - 0.18, ramp.z[1] + 0.18]);

  // Columns, beams and lights.
  for (let deck = 0; deck < decks; deck++) {
    const [y0, y1] = [deck * storey, (deck + 1) * storey - SLAB];
    for (let x = 0.35; x < L; x += 7.15) {
      for (const z of [0.35, 5.35, W - 5.35, W - 0.35]) {
        if (deck === 0 && x > entry[0] - 0.3 && x < entry[1] + 0.3) continue;
        const inStairs = x > stairs.x[0] - 0.4 && z > stairs.z[0] - 0.4;
        if (!inStairs) f.box(CONCRETE, [x - 0.2, x + 0.2], [y0, y1], [z - 0.2, z + 0.2]);
      }
      for (const [z0, z1] of [[0.2, ramp.z[0] - 0.2], [ramp.z[1] + 0.2, stairs.x[0] < x + 1 ? stairs.z[0] : W - 0.2]] as const) f.box(CONCRETE, [x - 0.15, x + 0.15], [y1 - 0.22, y1], [z0, z1], { ghost: true });
    }
    for (const z of [7.9, W - 7.9]) {
      for (let x = 4; x < L; x += 7.15) f.box('light-tube', [x - 0.65, x + 0.65], [y1 - 0.09, y1 - 0.03], [z - 0.07, z + 0.07], { ghost: true });
      for (const x of [10, 29, 48]) lights.push({ position: f.world(x, y1 - 0.25, z), colour: '#dfe8d8', candela: 9, range: 14, angle: 1.45, shadows: false, always: true });
    }
  }
  // Bay lines.
  for (let deck = 0; deck <= decks; deck++) {
    const y = deck * storey;
    for (let x = 0.35; x < L; x += 2.5) {
      const entryHere = deck === 0 && x > entry[0] - 0.5 && x < entry[1] + 0.5;
      if (entryHere) continue;
      f.box('render #b9b6a8', [x - 0.05, x + 0.05], [y + 0.004, y + 0.01], [0.3, 5.1], { ghost: true });
      if (x < stairs.x[0]) f.box('render #b9b6a8', [x - 0.05, x + 0.05], [y + 0.004, y + 0.01], [W - 5.1, W - 0.3], { ghost: true });
    }
  }

  // Outside: ribbed parapets with gaps for air between them, and steel fins on the street.
  for (let deck = 0; deck <= decks; deck++) {
    const y = deck * storey;
    const [low, high] = [deck === 0 ? y : y - SLAB - 0.25, y + (deck === decks ? 1.25 : 1.05)];
    const doors = deck === 0 ? [[0, entry[0]], [entry[1], L]] as const : [[0, L]] as const;
    for (const [x0, x1] of doors) {
      f.box('concrete-ribbed', [x0, x1], [low, high], [-0.16, 0.02]);
      f.box('concrete-ribbed', [x0, x1], [low, high], [W - 0.02, W + 0.16]);
    }
    for (const x of [[-0.16, 0.02], [L - 0.02, L + 0.16]] as const) f.box('concrete-ribbed', x, [low, high], [-0.16, W + 0.16]);
  }
  for (let x = 14; x < L - 1; x += 1.45) f.box(STEEL, [x - 0.04, x + 0.04], [2.4, top + 1.6], [-0.42, -0.18], { ghost: true });
  // The portals, with a bar that shows how high a car may be.
  for (const [z0, z1] of [[-0.3, 0.05], [W - 0.05, W + 0.3]] as const) {
    f.box(YELLOW, [entry[0] - 0.35, entry[0]], [-2, storey - SLAB], [z0, z1]);
    f.box(YELLOW, [entry[1], entry[1] + 0.35], [-2, storey - SLAB], [z0, z1]);
    f.box(YELLOW, [entry[0] - 0.35, entry[1] + 0.35], [storey - 0.55, storey - 0.1], [z0, z1]);
  }

  buildStairs(f, top);
  lights.push(...buildSign(f, top));
  // Two lamps on the top deck, on the walls at the ends of the ramp's opening, out of the way of cars.
  for (const x of [ramp.x[0] - 0.09, ramp.x[1] - 1]) {
    const foot = x < ramp.x[0] ? middle : ramp.z[1] + 0.09;
    f.box(STEEL, [x - 0.07, x + 0.07], [top, top + 5], [foot - 0.07, foot + 0.07]);
    f.box(STEEL, [x - 0.12, x + 0.12], [top + 4.95, top + 5.05], [foot - 1.5, foot + 1.5], { ghost: true });
    for (const z of [foot - 1.4, foot + 1.4]) lights.push({ position: f.world(x, top + 4.9, z), colour: '#ffd9a0', candela: 20, range: 22, angle: 1.3 });
  }
  return lights;
}

/** A tower at the back corner. Each floor is two flights with a landing between them. */
function buildStairs(f: Frame, top: number): void {
  const { storey, decks, stairs } = CAR_PARK;
  const [x0, x1] = stairs.x;
  const [z0, z1] = stairs.z;
  const middle = (z0 + z1) / 2;
  const landing = 1.7;
  // The way in from each deck is on the side of the ramps, at the end by x0.
  for (let deck = 0; deck <= decks; deck++) {
    const y = deck * storey;
    if (deck > 0) f.box(CONCRETE, [x0, x0 + landing], [y - 0.2, y], [z0, z1]);
    f.box(BOARD, [x0 - 0.16, x0], [y, y + storey], [middle, z1]);
    f.box(BOARD, [x0 - 0.16, x0], [y + 2.2, y + storey], [z0, middle], { ghost: deck === decks });
    f.box(BOARD, [x0 - 0.16, x1 + 0.02], [y, y + storey], [z0 - 0.16, z0]);
    f.box(BOARD, [x1 - 0.14, x1 + 0.1], [y, y + storey], [z0, z1 + 0.2]);
    f.box(BOARD, [x0 - 0.16, x1], [y, y + storey], [z1, z1 + 0.18]);
    if (deck === decks) continue;
    const half = y + storey / 2;
    const [from, to] = [x0 + landing, x1 - landing];
    flight(f, [from, y], [to, half], [z0 + 0.05, middle - 0.1]);
    flight(f, [to, half], [from, y + storey], [middle + 0.1, z1 - 0.05]);
    f.box(CONCRETE, [to, x1], [half - 0.2, half], [z0, z1]);
    f.box(STEEL, [from, to], [y, y + storey], [middle - 0.04, middle + 0.04], { hidden: true });
    f.beam(STEEL, [from, y + 0.95, middle], [to, half + 0.95, middle], 0.06, 0.06, { ghost: true });
  }
  f.box(CONCRETE, [x0 - 0.3, x1 + 0.2], [top + storey, top + storey + 0.2], [z0 - 0.3, z1 + 0.3]);
}

/** Steps to look at, and a slope to walk on. */
export function flight(f: Frame, [ax, ay]: Range, [bx, by]: Range, [z0, z1]: Range, finish: 'concrete-cast' | typeof STEEL = CONCRETE): void {
  const steps = Math.max(2, Math.round(Math.abs(by - ay) / 0.18));
  const [dx, dy] = [(bx - ax) / steps, (by - ay) / steps];
  for (let i = 0; i < steps; i++) {
    const [xa, xb] = [ax + dx * i, ax + dx * (i + 1)];
    const y = ay + dy * (i + 1);
    f.box(finish, [Math.min(xa, xb), Math.max(xa, xb)], [y - 0.2, y], [z0, z1], { ghost: true });
  }
  // It starts a little lower, so that there is no edge to climb where the ground is uneven.
  const lead = 0.4 / Math.abs(bx - ax);
  f.beam(finish, [ax - (bx - ax) * lead, ay - (by - ay) * lead, (z0 + z1) / 2], [bx, by, (z0 + z1) / 2], z1 - z0, 0.15, { top: true, hidden: true });
}

/** A tall lit P over the way in. */
function buildSign(f: Frame, top: number): LampOptions[] {
  const [x, y, z] = [8, top - 3.4, -0.95];
  f.box('painted-metal #20466a', [x - 1.5, x + 1.5], [y, y + 4.6], [z - 0.12, z + 0.12], { ghost: true });
  f.box(STEEL, [x - 0.1, x + 0.1], [y + 0.5, y + 4], [z + 0.12, -0.1], { ghost: true });
  const stroke = (a: Range, b: Range): void => {
    f.box('lit-sign', a, [y + b[0], y + b[1]], [z - 0.17, z - 0.1], { ghost: true });
  };
  // The street sees x run to the left, so the stem is on the larger side.
  stroke([x + 0.45, x + 0.95], [0.6, 4]);
  stroke([x - 0.6, x + 0.45], [3.5, 4]);
  stroke([x - 0.6, x + 0.45], [2, 2.5]);
  stroke([x - 1, x - 0.5], [2.2, 3.8]);
  return [{ position: f.world(x, y + 2, z - 1), direction: [f.heading(0, -1)[0], -0.6, f.heading(0, -1)[1]], colour: '#cfe0ff', candela: 14, range: 16, angle: 1.3, shadows: false }];
}
