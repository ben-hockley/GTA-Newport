/** What the three kinds of house share. */
import { type Point, wallFrame } from '../builder.ts';
import type { Design } from '../design.ts';
import type { Facade } from '../facade.ts';
import { DOORS } from '../palettes.ts';
import { surface } from '../looks.ts';
import type { Random } from '../random.ts';
import { chimney, gableRoof } from '../roof.ts';

export const SASHES = ['win-sash', 'win-sash-two', 'win-sash-many'] as const;

/** The windows of one house. Most owners have replaced the sashes, and some of them the lintels. */
export function chooseWindows(d: Design, original: string): string {
  const part = d.random.weighted([['win-upvc', 0.5], [original, 0.36], ['win-sash', 0.14]] as const);
  const colour = part === 'win-upvc'
    ? d.random.weighted([['#cbc9c2', 0.8], ['#4a3428', 0.13], ['#3b4146', 0.07]] as const)
    : d.random.weighted([['#c6c4bb', 0.6], ['#c2b89c', 0.16], ['#2b3a33', 0.08], ['#5c2622', 0.06], ['#39434c', 0.1]] as const);
  d.set('frame', surface('painted-metal', colour));
  d.note('windows', `${part} ${colour}`);
  return part;
}

export interface FrontDoor {
  part: string;
  height: number;
  glazed: boolean;
}

export function chooseDoor(d: Design): FrontDoor {
  d.paint('door', DOORS);
  const part = d.random.weighted([['door-panel', 0.36], ['door-half-glass', 0.24], ['door-upvc', 0.4]] as const);
  if (part === 'door-upvc' && d.random.chance(0.5)) {
    d.set('door', surface('painted-metal', '#aeada6'));
    d.note('door', 'white');
  }
  d.note('door type', part);
  return part === 'door-upvc' ? { part, height: 2.1, glazed: false } : { part, height: 2.5, glazed: true };
}

/** What people have screwed to their walls. */
export function houseClutter(d: Design, f: Facade, { free, top }: { free: readonly number[]; top: number }): void {
  const { random } = d;
  const [first = 0.5] = free;
  if (random.chance(0.42)) {
    const x = random.pick(free);
    f.part('dish', x, top - random.between(0.7, 1.1));
    d.note('dish', x.toFixed(1));
  }
  if (random.chance(0.16)) f.part('alarm', random.pick(free), top - random.between(0.75, 1.2));
  if (random.chance(0.3)) f.part('meter-box', first, 0.45);
  if (random.chance(0.5)) f.part('vent', random.pick(free), 0.3);
  // Leaking gutters, rusty fixings and rising damp.
  if (random.chance(d.wear)) d.b.decal(f.frame, random.pick(['leak', 'rust-run', 'streaks']), random.pick(free), top - random.between(0.9, 1.6), 0);
  for (const x of [f.width * 0.25, f.width * 0.5, f.width * 0.75]) if (random.chance(d.wear * 0.8)) d.b.decal(f.frame, 'damp', x + random.between(-0.2, 0.2), 0.42, 0.021, random.between(0.8, 1.1));
}

/** The narrow part at the back of a terraced house, with a yard beside it. */
export function rearWing(d: Design, { height, window, roofRise = 1.0 }: { height: number; window: string; roofRise?: number }): void {
  const { b, random, depth } = d;
  const width = d.width * 0.55;
  const long = random.between(2.8, 4.2);
  const [x0, x1] = d.plot.mirror ? [d.width - width, d.width] : [0, width];
  const z = -depth;
  const back = d.back(0, height, { z: z - long, x: [x0, x1], eaves: true });
  if (height > 4) d.window(back, { x: width / 2, y: height - 2.1, width: 1.0, height: 1.25, floor: height - 2.95, part: window, sill: 'sill', upstairs: true });
  d.window(back, { x: width / 2, y: 1.0, width: 1.2, height: 1.2, floor: 0.1, part: 'win-upvc' });
  back.finish();
  const yard = d.end(d.plot.mirror ? 'left' : 'right', 0, height, { x: d.plot.mirror ? x0 : x1, z: [z, z - long], eaves: true });
  d.door(yard, { x: d.plot.mirror ? long - 0.8 : 0.8, y: 0.12, part: 'door-plank', height: 2.0, width: 0.85, fill: 'planks' });
  if (long > 3) d.window(yard, { x: d.plot.mirror ? long - 2.2 : 2.2, y: 1.0, width: 0.8, height: 1.1, floor: 0.1, part: 'win-upvc', kind: 'nets' });
  yard.part('soil-pipe', long / 2, 0, 0, { height: height + 0.9 });
  yard.finish();
  d.end(d.plot.mirror ? 'right' : 'left', 0, height, { x: d.plot.mirror ? x1 : x0, z: [z, z - long] }).finish();
  // A lean-to roof that falls towards the yard, away from the neighbour.
  const [high, low] = d.plot.mirror ? [x1, x0] : [x0, x1];
  const out = Math.sign(low - high) * 0.15;
  const t = height + roofRise;
  const slope: Point[] = [[low + out, height - 0.03, z], [low + out, height - 0.03, z - long - 0.12], [high, t, z - long - 0.12], [high, t, z]];
  const plane = wallFrame([0, 0, 0], [1, 0, 0]);
  b.polygon(plane, 'roof', out > 0 ? slope : slope.toReversed());
  const end: Point[] = [[low, height, z - long], [high, height, z - long], [high, t, z - long]];
  b.polygon(plane, 'rear', out > 0 ? end : end.toReversed());
  const side: Point[] = [[high, height, z], [high, height, z - long], [high, t, z - long], [high, t, z]];
  b.polygon(plane, 'rear', out > 0 ? side.toReversed() : side);
  b.solidBox([x0, -d.drop, z - long], [x1, height + roofRise * 0.4, z]);
}

export interface TerraceRoof {
  eaves: number;
  rise: number;
  stack: 'chimney-wide' | 'chimney-tall' | 'chimney-small' | 'chimney-bare';
}

/** The main roof with its chimney, roof lights and aerial. */
export function terraceRoof(d: Design, { eaves, rise, stack }: TerraceRoof): void {
  const { b, random, width, depth } = d;
  const { joinedLeft = false, joinedRight = false } = d.plot;
  gableRoof(b, { x: [0, width], z: [0, -depth], eaves, rise, wall: 'rear', wear: d.wear, verge: [joinedLeft ? 0 : 0.12, joinedRight ? 0 : 0.12] });
  const ridge = eaves + rise;
  chimney(b, stack, [d.at(0.3), ridge - 0.1, -depth / 2]);
  if (random.chance(0.35)) b.part(wallFrame([d.at(0.3), ridge + 0.9, -depth / 2 + 0.6], [1, 0, 0]), 'aerial', 0, 0);
  if (random.chance(0.2)) {
    const run = depth / 2;
    const up: Point = [0, rise, -run];
    const share = 0.42;
    const frame = { origin: [d.at(width * 0.6), eaves + rise * share + 0.06, -run * share] as Point, right: [1, 0, 0] as Point, up: norm(up), out: norm([0, run, rise]) };
    b.part(frame, 'rooflight', 0, 0);
    d.note('rooflight', 1);
  }
  b.solids.push({ shape: 'hull', points: [0, eaves, 0, width, eaves, 0, 0, eaves, -depth, width, eaves, -depth, 0, ridge, -depth / 2, width, ridge, -depth / 2] });
  b.solidBox([0, -d.drop, -depth], [width, eaves, 0]);
}

const norm = ([x, y, z]: Point): Point => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** A roof that has or has not been replaced since it was built. */
export function chooseRoof(d: Design, random: Random): void {
  const kind = random.weighted([['slate', 0.74], ['concrete', 0.22], ['clay', 0.04]] as const);
  d.set('roof', d.aged(surface(kind === 'slate' ? 'slate-roof' : kind === 'concrete' ? 'concrete-tile-roof' : 'clay-roof'), 0.14));
  if (kind !== 'slate') d.set('ridge', surface('painted-metal', '#5a4a41'));
  d.note('roof', kind);
}

/** A low wall with a coping, along x at `z`, from `x0` to `x1`. Seen from both sides. */
export function gardenWall(d: Design, x0: number, x1: number, z: number, height: number): void {
  const { b } = d;
  if (x1 - x0 < 0.3) return;
  const width = x1 - x0;
  for (const [at, right] of [[[x0, 0, z], [1, 0, 0]], [[x1, 0, z - 0.22], [-1, 0, 0]]] as const) {
    d.wall('wall', at, right, width, [0, height]).finish();
  }
  b.box(wallFrame([x0, height, z - 0.25], [1, 0, 0]), 'stone', [0, width], [0, 0.07], [0, 0.28], 0.4);
  b.solidBox([x0, -d.drop, z - 0.22], [x1, height, z]);
}

export function gatePost(d: Design, x: number, z: number, height: number): void {
  const { b } = d;
  for (const [at, right] of [[[x - 0.17, 0, z + 0.06], [1, 0, 0]], [[x + 0.17, 0, z - 0.28], [-1, 0, 0]], [[x - 0.17, 0, z - 0.28], [0, 0, 1]], [[x + 0.17, 0, z + 0.06], [0, 0, -1]]] as const) {
    b.quad(wallFrame(at, right), 'wall', [[0, -d.drop, 0], [0.34, -d.drop, 0], [0.34, height, 0], [0, height, 0]], { grime: [0.6, 0.6, 0.2, 0.2], shade: [0.8, 0.8, 1, 1] });
  }
  b.box(wallFrame([x - 0.21, height, z - 0.32], [1, 0, 0]), 'stone', [0, 0.42], [0, 0.1], [0, 0.42], 0.3);
}
