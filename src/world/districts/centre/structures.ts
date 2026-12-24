/** Everything in the centre that is neither a generated building nor a prop: car park, glass roof, walkways, stairs, walls and monuments. */
import type { LampOptions } from '../../../engine/lamps.ts';
import type { BuildingStyle } from '../../buildings/plot.ts';
import { Path } from '../../props/scatter.ts';
import { buildCarPark, CAR_PARK, flight } from './car-park.ts';
import type { Door } from './doors.ts';
import type { Doorstep, Plan, Point } from './types.ts';
import { type Finish, Works } from './works.ts';

/** What these stand on. */
export interface Site {
  groundAt(x: number, z: number): number;
  /** Top of the building at a place, if there is one. */
  roofAt(x: number, z: number): number | undefined;
  /** Middle line of a road, and the distance from it to the back of the pavement. */
  road(id: string): { line: readonly Point[]; reach: number };
}

export interface Built {
  works: Works;
  lamps: LampOptions[];
}

const STEEL = 'painted-metal #4a5054';
const TUBE = 'painted-metal #dfe1df';
const GRATING = 'painted-metal #6a6f70';

/** The car park's outline, with room for its walls. */
export function carParkOutline({ carPark }: Pick<Plan, 'carPark'>): Point[] {
  const f = new Works().at([carPark.x, 0, carPark.z], carPark.heading);
  return ([[-0.5, -0.4], [CAR_PARK.length + 0.5, -0.4], [CAR_PARK.length + 0.5, CAR_PARK.width + 0.4], [-0.5, CAR_PARK.width + 0.4]] as const).map(([x, z]): Point => {
    const [wx, , wz] = f.world(x, 0, z);
    return [wx, wz];
  });
}

export function buildStructures(plan: Plan, site: Site, doorsteps: readonly Doorstep[]): Built {
  const works = new Works();
  const lamps: LampOptions[] = [];

  const { carPark } = plan;
  const f = works.at([carPark.x, carPark.y, carPark.z], carPark.heading);
  const outside = (z: number): number => {
    const [x, , wz] = f.world((CAR_PARK.entry[0] + CAR_PARK.entry[1]) / 2, 0, z);
    return site.groundAt(x, wz) - carPark.y;
  };
  lamps.push(...buildCarPark(f, { street: outside(-1.2), back: outside(CAR_PARK.width + 1.2) }));

  buildCanopy(works, lamps, plan, site);
  buildClock(works, lamps, plan, site);
  buildColumn(works, lamps, plan, site);
  for (const wall of plan.walls) buildWall(works, wall, site);
  for (const walkway of plan.walkways) buildWalkway(works, walkway, site);
  for (const row of plan.parking) paintBays(works, row, site);
  for (const stairs of plan.stairs) buildStairs(works, stairs, site);
  for (const doorstep of doorsteps) buildDoorstep(works, doorstep);
  return { works, lamps };
}

const STEP = { rise: 0.19, tread: 0.3 };

/** Stone steps where a street falls away below a door. Most of the way down is steps, and the floor is the last. */
function buildDoorstep(works: Works, { x, y, z, out, width, rise }: Doorstep): void {
  const f = works.at([x, y, z], out);
  const count = Math.ceil(rise / STEP.rise) - 1;
  for (let i = 1; i <= count; i++) {
    f.box('render #a09c90', [0, STEP.tread * i], [-rise - 0.4, (-rise * i) / (count + 1)], [-width / 2 - 0.15, width / 2 + 0.15]);
  }
}

/** The doors that need steps. */
export function doorstepsOf(doors: readonly (Door & { style: BuildingStyle })[], groundAt: Site['groundAt']): Doorstep[] {
  return doors.flatMap(({ x, y, z, outX, outZ, width, style }) => {
    const rise = y - groundAt(x + outX * 0.5, z + outZ * 0.5);
    // Stone buildings bring their own.
    return rise <= STEP.rise || style === 'civic-stone' ? [] : [{ x, y, z, out: [outX, outZ], width, rise }];
  });
}

export const BAY = { width: 2.5, length: 4.8 };

/** The bays of a row: the middle of each, on the line between its ends. */
export function baysOf({ from, to }: Plan['parking'][number]): Point[] {
  const count = Math.floor(Math.hypot(to[0] - from[0], to[1] - from[1]) / BAY.width);
  return Array.from({ length: count }, (_, i): Point => [from[0] + ((to[0] - from[0]) * (i + 0.5)) / count, from[1] + ((to[1] - from[1]) * (i + 0.5)) / count]);
}

function paintBays(works: Works, row: Plan['parking'][number], site: Site): void {
  const { from, to, faces } = row;
  const world = works.at([0, 0, 0], [1, 0]);
  const angle = (faces * Math.PI) / 180;
  const nose: Point = [Math.sin(angle) * (BAY.length / 2), -Math.cos(angle) * (BAY.length / 2)];
  const count = baysOf(row).length;
  for (let i = 0; i <= count; i++) {
    const [x, z] = [from[0] + ((to[0] - from[0]) * i) / count, from[1] + ((to[1] - from[1]) * i) / count];
    // In short pieces, to follow the ground.
    for (let k = -1; k < 1; k += 0.5) {
      const end = (at: number): readonly [number, number, number] => {
        const [px, pz] = [x + nose[0] * at, z + nose[1] * at];
        return [px, site.groundAt(px, pz) + 0.035, pz];
      };
      world.beam('render #b9b6a8', end(k), end(k + 0.5), 0.09, 0.01, { ghost: true, top: true });
    }
  }
}

/** White arches, as in the model of its Kingsway end, over Friars Walk, with glass between them. */
function buildCanopy(works: Works, lamps: LampOptions[], { canopy }: Plan, site: Site): void {
  const { line, reach } = site.road(canopy.road);
  const path = new Path(line);
  const [spring, crown, bay] = [7.4, 10.2, 4.8];
  const half = reach - 0.75;
  const pieces = 8;
  const count = Math.round((canopy.to - canopy.from) / bay);
  const arch = (s: number): (readonly [number, number, number])[] => {
    const { x, z, tx, tz } = path.at(s);
    const foot = site.groundAt(x, z);
    return Array.from({ length: pieces + 1 }, (_, i): readonly [number, number, number] => {
      const across = -1 + (2 * i) / pieces;
      const y = foot + spring + (crown - spring) * (1 - across * across);
      const left = across * (half + 0.5);
      return [x + tz * left, y, z - tx * left];
    });
  };
  const world = works.at([0, 0, 0], [1, 0]);
  let before: ReturnType<typeof arch> | undefined;
  for (let i = 0; i <= count; i++) {
    const s = canopy.from + ((canopy.to - canopy.from) * i) / count;
    const here = arch(s);
    for (let k = 1; k < here.length; k++) {
      const [a, b] = [here[k - 1], here[k]];
      if (a && b) world.beam(TUBE, a, b, 0.14, 0.26, { ghost: true });
    }
    const { x, z, tx, tz } = path.at(s);
    const f = works.at([x, site.groundAt(x, z), z], [tx, tz]);
    // Every other arch stands on columns. The rest hang from the beams along the eaves.
    if (i % 2 === 0) {
      for (const side of [-half, half]) {
        const height = spring + (crown - spring) * (1 - (half / (half + 0.5)) ** 2);
        f.box(TUBE, [-0.11, 0.11], [-0.3, height], [side - 0.11, side + 0.11]);
        f.box('concrete-cast', [-0.24, 0.24], [-0.3, 0.42], [side - 0.24, side + 0.24]);
        for (const way of [-1, 1]) f.beam(TUBE, [0, spring - 1.7, side], [way * 1.7, spring + 0.25, side], 0.1, 0.1, { ghost: true });
      }
      f.box('light-tube', [-0.7, 0.7], [crown - 0.42, crown - 0.32], [-0.06, 0.06], { ghost: true });
      lamps.push({ position: [x, site.groundAt(x, z) + crown - 0.5, z], colour: '#fff0d8', candela: 34, range: 20, angle: 1.25 });
    }
    if (before) {
      for (let k = 0; k < here.length; k++) {
        const [a, b] = [before[k], here[k]];
        if (!a || !b) continue;
        if (k === 0 || k === here.length - 1 || k % 2 === 0) world.beam(TUBE, a, b, k % 8 === 0 ? 0.18 : 0.07, k % 8 === 0 ? 0.22 : 0.09, { ghost: true });
        const [c, d] = [before[k + 1], here[k + 1]];
        if (c && d) pane(works, a, b, d, c);
      }
    }
    before = here;
  }
}

/** A flat sheet of glass, seen from both sides. */
function pane(works: Works, ...corners: (readonly [number, number, number])[]): void {
  const { position, normal, uv } = works.batch('clear-glass');
  const [a, b, c, d] = corners;
  if (!a || !b || !c || !d) return;
  const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
  const size = Math.hypot(...n) * Math.sign(n[1]) || 1;
  const order = n[1] > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
  for (const [x, y, z] of order) {
    position.push(x, y + 0.16, z);
    normal.push(n[0] / size, n[1] / size, n[2] / size);
    uv.push(x, z);
  }
}

/** A tall clock of leaning steel blades in John Frost Square. An invented design. */
function buildClock(works: Works, lamps: LampOptions[], { clock: { x, z } }: Plan, site: Site): void {
  const y = site.groundAt(x, z);
  const f = works.at([x, y, z], [0.95, 0.31]);
  for (const [size, top] of [[3.4, 0.18], [2.7, 0.36], [2, 0.54]] as const) f.box('concrete-cast', [-size, size], [-0.5, top], [-size, size]);
  const blades: readonly [number, number, number][] = [[-0.9, 1.3, 9.4], [0, -1.1, 11.5], [0.9, 0.9, 8.2]];
  for (const [bx, lean, height] of blades) {
    f.beam('rust', [bx, 0.5, -lean * 0.5], [bx * 0.35, height, lean * 0.45], 0.5, 0.16);
    f.beam(STEEL, [bx + 0.16, 0.5, -lean * 0.5], [bx * 0.35 + 0.12, height * 0.94, lean * 0.45], 0.12, 0.2, { ghost: true });
  }
  // The dials look both ways along the square.
  for (const side of [-1, 1]) {
    const face = side * 0.42;
    for (let i = 0; i < 12; i++) {
      const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      const at = (angle: number, r: number): readonly [number, number, number] => [Math.sin(angle) * r, 7 + Math.cos(angle) * r, face];
      f.beam(STEEL, at(a, 1.25), at(b, 1.25), 0.14, 0.12, { ghost: true });
      f.beam('lit-sign', at(a, 0.92), at(a, 1.12), 0.05, i % 3 === 0 ? 0.12 : 0.06, { ghost: true });
    }
    f.beam('lit-sign', [0, 7, face], [side * 0.42, 7.48, face], 0.05, 0.09, { ghost: true });
    f.beam('lit-sign', [0, 7, face], [side * -0.2, 7.92, face], 0.05, 0.07, { ghost: true });
  }
  f.box(STEEL, [-0.12, 0.12], [6.88, 7.12], [-0.46, 0.46], { ghost: true });
  for (const at of [-2.4, 2.4]) lamps.push({ position: f.world(at, 0.8, 0), direction: [0, 1, 0], colour: '#ffe2b8', candela: 26, range: 14, angle: 0.9, shadows: false });
}

/** A stone column on steps, for Westgate Square. */
function buildColumn(works: Works, lamps: LampOptions[], { column: { x, z } }: Plan, site: Site): void {
  const f = works.at([x, site.groundAt(x, z), z], [0.95, -0.3]);
  for (const [size, top] of [[1.9, 0.17], [1.5, 0.34], [1.1, 0.51]] as const) f.box('dressed-stone', [-size, size], [-0.6, top], [-size, size]);
  f.box('bath-stone-weathered', [-0.65, 0.65], [0.5, 2.1], [-0.65, 0.65]);
  f.box('bath-stone-weathered', [-0.8, 0.8], [2.1, 2.3], [-0.8, 0.8]);
  // Eight sides look round enough.
  for (const turn of [0, Math.PI / 4]) {
    const g = works.at(f.world(0, 0, 0), f.heading(Math.cos(turn), Math.sin(turn)));
    g.box('bath-stone-weathered', [-0.36, 0.36], [2.3, 6.4], [-0.36, 0.36], { ghost: turn > 0 });
  }
  f.box('bath-stone-weathered', [-0.62, 0.62], [6.4, 6.7], [-0.62, 0.62]);
  f.box('bath-stone-weathered', [-0.4, 0.4], [6.7, 7.2], [-0.4, 0.4]);
  f.beam('painted-metal #3f5a4c', [0, 7.2, 0], [0, 8.5, 0], 0.12, 0.12, { ghost: true });
  f.box('painted-metal #3f5a4c', [-0.4, 0.4], [7.95, 8.07], [-0.05, 0.05], { ghost: true });
  // Floodlights in the top step.
  for (const [side, along] of [[-1, -0.6], [1, 0.6], [-1, 0.6]] as const) {
    f.box(STEEL, [along - 0.12, along + 0.12], [0.51, 0.63], [side * 0.95 - 0.08, side * 0.95 + 0.08], { ghost: true });
    const [dx, dz] = f.heading(-along * 0.12, -side * 0.14);
    lamps.push({ position: f.world(along * 1.4, 0.75, side * 1.45), direction: [dx, 1, dz], colour: '#ffd6a0', candela: 16, range: 9, angle: 0.6, shadows: false });
  }
}

function buildWall(works: Works, { from, to, height, finish }: Plan['walls'][number], site: Site): void {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dz);
  const pieces = Math.max(1, Math.round(length / 3));
  const thick = finish === 'corrugated-steel' ? 0.04 : 0.13;
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [(length * i) / pieces, (length * (i + 1)) / pieces];
    const ends = [a, b].map((s) => site.groundAt(from[0] + (dx * s) / length, from[1] + (dz * s) / length));
    const [low, high] = [Math.min(...ends), Math.max(...ends)];
    const f = works.at([from[0], high, from[1]], [dx, dz]);
    f.box(finish, [a, b], [low - high - 0.6, height], [-thick, thick]);
    if (finish === 'corrugated-steel') continue;
    f.box('concrete-cast', [a - 0.02, b + 0.02], [height, height + 0.09], [-thick - 0.05, thick + 0.05], { ghost: true });
    f.box(finish, [a - 0.2, a + 0.2], [low - high - 0.6, height + 0.04], [-thick - 0.1, thick + 0.1], { ghost: true });
  }
}

const WALK = 0.85;
const RAIL = 1.05;

function buildWalkway(works: Works, { points, open = [] }: Plan['walkways'][number], site: Site): void {
  const world = works.at([0, 0, 0], [1, 0]);
  const at = points.map(({ x, z, y }): readonly [number, number, number] => [x, y ?? (site.roofAt(x, z) ?? site.groundAt(x, z)) + 0.14, z]);
  for (let i = 1; i < at.length; i++) {
    const [a, b] = [at[i - 1], at[i]];
    if (!a || !b) continue;
    world.beam(GRATING, a, b, WALK * 2, 0.08, { top: true });
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [nx, nz] = [(b[2] - a[2]) / length, -(b[0] - a[0]) / length];
    for (const [side, name] of [[1, 'left'], [-1, 'right']] as const) {
      const edge = (p: readonly [number, number, number], up: number): readonly [number, number, number] => [p[0] + nx * side * WALK, p[1] + up, p[2] + nz * side * WALK];
      world.beam(STEEL, edge(a, -0.1), edge(b, -0.1), 0.08, 0.2, { ghost: true });
      if (open.includes(name)) continue;
      world.beam(STEEL, edge(a, RAIL / 2), edge(b, RAIL / 2), 0.05, RAIL, { hidden: true });
      for (const up of [0.55, RAIL]) world.beam(STEEL, edge(a, up), edge(b, up), 0.045, 0.045, { ghost: true });
      const posts = Math.max(1, Math.round(length / 1.6));
      for (let k = 0; k <= posts; k++) {
        const p: readonly [number, number, number] = [a[0] + ((b[0] - a[0]) * k) / posts, a[1] + ((b[1] - a[1]) * k) / posts, a[2] + ((b[2] - a[2]) * k) / posts];
        const [x, y, z] = edge(p, 0);
        world.box(STEEL, [x - 0.025, x + 0.025], [y, y + RAIL], [z - 0.025, z + 0.025], { ghost: true });
      }
    }
  }
}

/** Flights go to and fro over 4.2 m, with a landing at each end. The top landing is over the foot or over the far end. */
function buildStairs(works: Works, { x, z, faces, top }: Plan['stairs'][number], site: Site): void {
  const angle = (faces * Math.PI) / 180;
  const foot = site.groundAt(x, z);
  const f = works.at([x, foot, z], [Math.sin(angle), -Math.cos(angle)]);
  const height = top - foot;
  // An even number of flights, so that the top is above the start.
  const flights = 2 * Math.max(1, Math.round(height / 5.2));
  const rise = height / flights;
  const [run, wide, deep] = [4.2, 1.15, 1.4];
  for (let i = 0; i < flights; i++) {
    const [y0, y1] = [i * rise, (i + 1) * rise];
    const out = i % 2 === 0;
    const lane = out ? [0.05, wide] as const : [wide + 0.1, wide * 2 + 0.05] as const;
    flight(f, [out ? 0 : run, y0], [out ? run : 0, y1], lane, STEEL);
    const [l0, l1] = out ? [run, run + deep] as const : [-deep, 0] as const;
    f.box(GRATING, [l0, l1], [y1 - 0.08, y1], [0, wide * 2 + 0.1]);
    // Rails along the flight, down the middle and round the landing.
    for (const side of [0, wide * 2 + 0.1]) {
      if ((side === 0) !== out) continue;
      f.beam(STEEL, [out ? 0 : run, y0 + RAIL, side], [out ? run : 0, y1 + RAIL, side], 0.05, 0.05, { ghost: true });
      f.beam(STEEL, [out ? 0 : run, y0 + 0.5, side], [out ? run : 0, y1 + 0.5, side], 0.05, 1, { hidden: true });
    }
    f.beam(STEEL, [out ? 0 : run, y0 + RAIL, wide + 0.05], [out ? run : 0, y1 + RAIL, wide + 0.05], 0.05, 0.05, { ghost: true });
    const end: Finish = STEEL;
    const edge = out ? run + deep : -deep;
    const last = i === flights - 1;
    if (last) continue;
    f.box(end, [edge - 0.03, edge + 0.03], [y1 + RAIL - 0.03, y1 + RAIL + 0.03], [0, wide * 2 + 0.1], { ghost: true });
    f.box(end, [edge - 0.03, edge + 0.03], [y1, y1 + RAIL], [0, wide * 2 + 0.1], { hidden: true });
    for (const side of [0, wide * 2 + 0.1]) f.box(end, [l0, l1], [y1 + RAIL - 0.03, y1 + RAIL + 0.03], [side - 0.03, side + 0.03]);
  }
  for (const px of [-deep, 0, run, run + deep]) {
    for (const pz of [0, wide * 2 + 0.1]) f.box(STEEL, [px - 0.06, px + 0.06], [-0.4, height + (px <= 0 ? RAIL : -rise + RAIL)], [pz - 0.06, pz + 0.06]);
  }
}
