import { type Point, wallFrame } from '../builder.ts';
import type { Design } from '../design.ts';
import { surface } from '../looks.ts';
import { GUTTERS, WALLS } from '../palettes.ts';
import { chimney, flatRoof, FLAT, gableRoof, roofClutter } from '../roof.ts';
import { chooseDoor, SASHES } from './house.ts';
import { shopfront } from './shopfront.ts';

const FRONTS = [['brick', 0.38], ['stucco', 0.27], ['stone', 0.2], ['yellow', 0.15]] as const;
const TOPS = [['cornice', 0.42], ['gable', 0.18], ['eaves', 0.24], ['dormers', 0.16]] as const;

/** A Victorian or Edwardian shop: a changed ground floor under upper storeys that nobody has touched. */
export function highStreet(d: Design): void {
  const { width, depth, random, b, wear } = d;
  const kind = random.weighted(FRONTS);
  const top = random.weighted(TOPS);
  d.note('front', kind);
  d.note('top', top);
  if (kind === 'brick') d.set('wall', d.aged(surface(random.pick(['red-brick', 'red-brick', 'red-brick-old'] as const))));
  if (kind === 'yellow') d.set('wall', d.aged(surface('yellow-brick')));
  if (kind === 'stone') d.set('wall', d.aged(surface(random.pick(['bath-stone', 'bath-stone-weathered'] as const))));
  if (kind === 'stucco') {
    const colour = random.pick(WALLS);
    d.note('front colour', colour);
    d.set('wall', d.aged(surface('render', colour), 0.06));
  }
  const painted = kind === 'stucco' ? 0.85 : 0.3;
  d.set('stone', random.chance(painted) ? surface('render', random.pick(['#c2bdad', '#b9b3a2', '#cbc7ba'])) : d.aged(surface(kind === 'stone' ? 'bath-stone-weathered' : 'bath-stone')));
  d.set('band', kind === 'yellow' ? surface('red-brick') : surface('yellow-brick'));
  d.set('frame', surface('painted-metal', random.pick(['#c6c4bb', '#c6c4bb', '#cbc9c2', '#3b4146', '#c2b89c'])));
  d.paint('gutter', GUTTERS);
  d.set('stack', surface('red-brick-old'));

  const ground = 3.75;
  const storeys = d.plot.storeys ?? random.weighted([[2, 0.2], [3, 0.6], [4, 0.2]] as const);
  const heights = [3.35, 3.05, 2.75, 2.6].slice(0, storeys - 1);
  const wallTop = ground + heights.reduce((sum, h) => sum + h, 0) + 0.2;
  const parapet = top === 'cornice' ? 1.05 : top === 'gable' ? 0.4 : 0;
  const f = d.front(0, wallTop + (top === 'cornice' ? 1.05 : 0), { eaves: top === 'eaves' || top === 'dormers' });
  const shop = d.plot.shopfront ?? true;

  // Flats upstairs often have their own door beside the shop.
  const flatDoor = shop && width > 5.8 && random.chance(0.45);
  if (shop) {
    const [l, r] = flatDoor ? (d.plot.mirror ? [0, width - 1.35] : [1.35, width]) : [0, width];
    shopfront(d, f, { x: [l + 0.02, r - 0.02], head: 2.68, old: random.chance(0.62), trade: d.plot.trade, sign: d.plot.sign });
    if (flatDoor) d.door(f, { ...chooseDoor(d), x: d.at(0.68), y: 0.02, step: false });
  } else {
    const door = chooseDoor(d);
    d.door(f, { ...door, x: d.at(1.1), y: 0.16, head: 'lintel-wedge' });
    const count = Math.max(1, Math.floor((width - 2) / 2.1));
    for (let i = 0; i < count; i++) d.window(f, { x: d.at(2 + ((width - 2) * (i + 0.5)) / count), y: 0.95, width: 1.15, height: 1.95, floor: 0.16, part: 'win-sash-two', sill: 'sill', head: 'lintel-wedge' });
  }

  // Upper windows get plainer as they go up.
  const columns = Math.max(1, Math.round(width / random.between(1.9, 2.5)));
  const pitch = width / columns;
  const sash = random.pick([...SASHES, 'win-upvc'] as const);
  d.note('windows', `${sash} ${String(columns)}`);
  const grand = random.pick(['pediment', 'pediment-round', 'architrave', 'architrave', 'lintel-wedge', 'head-arch', 'mixed']);
  d.note('heads', grand);
  const plain = grand === 'head-arch' || grand === 'lintel-wedge' ? grand : random.pick(['architrave', 'lintel-wedge', 'lintel']);
  let level = ground;
  heights.forEach((height, i) => {
    for (let k = 0; k < columns; k++) {
      const first = i === 0;
      const w = Math.min(pitch - 0.75, first ? 1.2 : 1.1);
      const h = first ? 1.85 : height > 2.7 ? 1.6 : 1.3;
      const head = !first ? plain : grand === 'mixed' ? (k % 2 === 0 ? 'pediment' : 'pediment-round') : grand;
      const office = random.chance(0.3);
      const boarded = wear > 0.7 && random.chance(0.12);
      const x = (k + 0.5) * pitch;
      if (boarded) {
        f.open({ x: x - w / 2, y: level + 0.7, width: w, height: h, depth: 0.08, fill: 'boards' });
        b.quad(f.frame, 'boards', [[x - w / 2, level + 0.7, -0.07], [x + w / 2, level + 0.7, -0.07], [x + w / 2, level + 0.7 + h, -0.07], [x - w / 2, level + 0.7 + h, -0.07]], { grime: [0.5, 0.5, 0.3, 0.3] });
        continue;
      }
      d.window(f, { x, y: level + 0.7, width: w, height: h, floor: level, part: sash, sill: 'sill', head, upstairs: true, group: office ? 'office' : 'home', kind: office ? 'store' : undefined });
    }
    level += height;
    if (i < heights.length - 1 && random.chance(0.6)) f.part('string', width / 2, level - 0.02, 0, { width });
  });
  f.part('string', width / 2, ground - 0.25, 0, { width });
  if (random.chance(kind === 'brick' || kind === 'yellow' ? 0.55 : 0.25)) {
    d.note('quoins', 1);
    for (let y = ground, i = 0; y < wallTop - 0.3; y += 0.29, i++) {
      const w = i % 2 === 0 ? 0.46 : 0.3;
      f.part('quoin', w / 2, y, 0, { width: w });
      f.part('quoin', width - w / 2, y, 0, { width: w });
    }
  }
  if (random.chance(0.4)) f.part('alarm', random.between(0.4, width - 0.4), ground + 0.12, 0);
  if (wear > 0.35 && random.chance(wear)) f.decal(random.pick(['leak', 'rust-run', 'streaks']), random.between(0.5, width - 0.5), wallTop - 0.8, 0);
  if (random.chance(0.5)) f.part('downpipe', d.at(0.12), ground - 0.2, 0, { height: wallTop - ground });
  if (random.chance(wear * 0.2)) {
    f.part('bracket-sign', d.at(width - 0.4), ground + 0.4);
  }

  topOf(d, { kind: top, wallTop, parapet, columns, front: f.frame });
  f.finish();
  rest(d, wallTop + parapet * (top === 'cornice' ? 1 : 0), heights, ground);
  b.solidBox([0, -d.drop, -depth], [width, wallTop + parapet, 0]);
}

function topOf(d: Design, { kind, wallTop, parapet, columns, front }: { kind: string; wallTop: number; parapet: number; columns: number; front: ReturnType<typeof wallFrame> }): void {
  const { width, depth, random, b } = d;
  if (kind === 'cornice') {
    b.part(front, 'cornice', width / 2, wallTop - 0.4, 0, { width: width + 0.02 });
    for (let x = 0.3; x < width - 0.1; x += 0.42) b.part(front, 'modillion', x, wallTop - 0.29, 0.05);
    flatRoof(b, { x: [0, width], z: [0, -depth], y: wallTop, parapet });
    if (random.chance(0.4)) for (const x of [0.25, width - 0.25]) b.part(wallFrame([x, wallTop + parapet + 0.08, -0.17], [1, 0, 0]), random.chance(0.5) ? 'urn' : 'ball', 0, 0);
    roofClutter(b, random, [0, width], [-1, -depth], wallTop);
    chimney(b, 'chimney-wide', [d.at(0.35), wallTop + 1.7, -depth * 0.35]);
    return;
  }
  if (kind === 'gable') {
    // A shaped gable to the street, with the roof running back behind it.
    const rise = Math.min(3.4, width * 0.42);
    const m = width / 2;
    const steps: readonly (readonly [number, number])[] = random.pick([
      [[0, 0.4], [0.16, 0.4], [0.2, 0.62], [0.34, 0.78], [0.38, 1]],
      [[0, 0.25], [0.12, 0.25], [0.5, 1.02]],
      [[0, 0.3], [0.17, 0.3], [0.17, 0.62], [0.34, 0.62], [0.34, 1]],
    ] as const);
    const left = steps.map(([x, y]): Point => [x * width, wallTop + y * rise, 0]);
    const right = left.map(([x, y]): Point => [width - x, y, 0]).toReversed();
    const line = [...left, ...right];
    // Upright strips between the outline and the wall, because the outline is not convex.
    for (const [z, flip] of [[0, false], [-0.3, true]] as const) {
      for (let i = 0; i + 1 < line.length; i++) {
        const [p, q] = [line[i], line[i + 1]];
        if (!p || !q || q[0] - p[0] < 0.001) continue;
        const strip: Point[] = [[p[0], wallTop, z], [q[0], wallTop, z], [q[0], q[1], z], [p[0], p[1], z]];
        b.polygon(FLAT, 'wall', flip ? strip.toReversed() : strip, { grime: [0.1, 0.1, 0.4, 0.4] });
      }
    }
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]];
      if (!p || !q) continue;
      b.polygon(FLAT, 'stone', [[p[0], p[1] + 0.02, 0.06], [q[0], q[1] + 0.02, 0.06], [q[0], q[1] + 0.02, -0.34], [p[0], p[1] + 0.02, -0.34]]);
      if (q[0] > p[0]) b.polygon(FLAT, 'stone', [[p[0], p[1] - 0.13, 0.06], [q[0], q[1] - 0.13, 0.06], [q[0], q[1] + 0.02, 0.06], [p[0], p[1] + 0.02, 0.06]]);
    }
    const eye = 0.9;
    if (b.level < 2) b.part(front, 'head-round', m, wallTop + rise * 0.3, 0, { width: eye });
    b.quad(front, 'dark', [[m - eye * 0.45, wallTop + rise * 0.3, 0.01], [m + eye * 0.45, wallTop + rise * 0.3, 0.01], [m + eye * 0.32, wallTop + rise * 0.3 + eye * 0.36, 0.01], [m - eye * 0.32, wallTop + rise * 0.3 + eye * 0.36, 0.01]]);
    b.part(front, 'string', m, wallTop - 0.02, 0, { width });
    ridgeBack(d, wallTop, Math.min(rise * 0.86, width * 0.4));
    return;
  }
  const rise = depth / 2 > 4.4 ? 3.3 : depth * 0.38;
  if (kind === 'eaves') {
    b.part(front, 'cornice-small', width / 2, wallTop - 0.3, 0, { width });
    for (let x = 0.2; x < width; x += 0.36) b.part(front, 'modillion', x, wallTop - 0.42, 0);
  }
  gableRoof(b, { x: [0, width], z: [0, -depth], eaves: wallTop, rise, over: 0.28, wall: 'rear', wear: d.wear });
  if (kind === 'dormers') {
    const count = Math.max(1, columns - 1);
    const run = depth / 2;
    for (let i = 0; i < count; i++) {
      const x = (width * (i + 0.5)) / count;
      const back = 0.7;
      const y = wallTop + (back / run) * rise + 0.12;
      const frame = wallFrame([x, 0, -back], [1, 0, 0]);
      b.part(frame, 'dormer', 0, y, 0, { width: 1.0, height: 1.25 });
      b.part(frame, 'win-sash-two', 0, y, 0.1, { width: 1.0, height: 1.25 });
      b.glass(frame, [x * 0 - 0.5, y, 1.0, 1.25], 0.05, { kind: 'curtains', group: 'home', curtain: [0.4, 0.36, 0.3], seed: random.next(), room: [2.4, 2.4, 3], at: [0.7, 0.7] });
    }
  }
  chimney(b, random.pick(['chimney-wide', 'chimney-tall'] as const), [d.at(0.32), wallTop + rise - 0.1, -depth / 2]);
  chimney(b, 'chimney-small', [d.at(width - 0.32), wallTop + rise * 0.55, -depth * 0.78]);
}

/** A slate roof whose ridge runs back from the street. */
function ridgeBack(d: Design, y: number, rise: number): void {
  const { width, depth, b } = d;
  const m = width / 2;
  const [f, k] = [-0.3, -depth];
  const up = Math.hypot(m, rise);
  const left = { origin: [0, y, k] as Point, right: [0, 0, 1] as Point, up: [m / up, rise / up, 0] as Point, out: [-rise / up, m / up, 0] as Point };
  const right = { origin: [width, y, f] as Point, right: [0, 0, -1] as Point, up: [-m / up, rise / up, 0] as Point, out: [rise / up, m / up, 0] as Point };
  for (const frame of [left, right]) b.quad(frame, 'roof', [[0, 0, 0], [f - k, 0, 0], [f - k, up, 0], [0, up, 0]], { grime: [0.4, 0.4, 0.1, 0.1] });
  b.polygon(FLAT, 'rear', [[width, y, k], [0, y, k], [m, y + rise, k]]);
  b.part(wallFrame([m, y + rise, (f + k) / 2], [0, 0, 1]), 'ridge', 0, 0, 0, { width: f - k });
  chimney(b, 'chimney-wide', [d.at(0.4), y + 1.1, -depth * 0.6], true);
}

/** Plain brick sides and a busy back. */
function rest(d: Design, top: number, heights: readonly number[], ground: number): void {
  const { width, depth, random, b } = d;
  for (const side of ['left', 'right'] as const) d.end(side, 0, top).finish();
  const back = d.back(0, top);
  d.door(back, { x: 1, y: 0.05, part: 'door-plank', height: 2.1, fill: 'planks', step: false });
  let level = ground;
  heights.forEach((height, i) => {
    for (const x of [width * 0.28, width * 0.72]) d.window(back, { x, y: level + 0.8, width: 1.0, height: 1.4, floor: level, part: 'win-sash', sill: 'sill-brick', upstairs: true, kind: i === 0 ? 'store' : undefined });
    level += height;
  });
  // The kit has these for close by only. As plain blocks further off they do not vanish suddenly.
  if (random.chance(0.6)) {
    back.part('duct', width * 0.5, 2.6, 0, { height: top - 2.2 });
    if (b.level === 1) b.box(back.frame, 'steel', [width * 0.5 - 0.14, width * 0.5 + 0.14], [2.6, top + 0.35], [0.16, 0.44]);
  }
  for (let i = 0; i < 2; i++) {
    if (!random.chance(0.6)) continue;
    const [x, y] = [random.between(1.8, width - 0.8), random.between(2.5, 3.1)];
    back.part('air-con', x, y);
    if (b.level === 1) b.box(back.frame, 'white', [x - 0.42, x + 0.42], [y, y + 0.62], [0.08, 0.4]);
  }
  back.part('soil-pipe', width * 0.9, 0, 0, { height: top });
  back.finish();
  // A flat-roofed store behind the shop.
  if (depth < 9 || random.chance(0.15)) return;
  const [z, deep, high] = [-depth, random.between(2, 6), random.pick([2.7, 3.1, 3.4, 5.6])];
  const from = width * random.pick([0.02, 0.35, 0.35, 0.55]);
  const wall = d.back(0, high, { z: z - deep, x: [from, width] });
  const wide = width - from;
  if (random.chance(0.6)) d.door(wall, { x: wide * 0.3, y: 0.05, part: 'door-plank', height: 2.1, fill: 'planks', step: false });
  if (wide > 2.8 && random.chance(0.6)) d.window(wall, { x: wide * 0.72, y: 1.1, width: 0.9, height: 1.0, floor: 0, part: 'win-upvc', kind: 'store', group: 'shop' });
  if (high > 5) d.window(wall, { x: wide * 0.5, y: 3.7, width: 1.0, height: 1.2, floor: 2.9, part: 'win-sash', sill: 'sill-brick', upstairs: true });
  wall.finish();
  d.end('left', 0, high, { x: from, z: [z, z - deep] }).finish();
  d.end('right', 0, high, { z: [z, z - deep] }).finish();
  // Felt or slates that fall to the yard.
  const fall = random.chance(0.5) ? 0 : 0.9;
  b.polygon(FLAT, fall ? 'roof' : 'flat', [[width, high + fall, z], [width, high, z - deep], [from, high, z - deep], [from, high + fall, z]]);
  if (fall) {
    b.polygon(FLAT, 'rear', [[from, high - 0.02, z - deep], [from, high - 0.02, z], [from, high + fall, z]]);
    b.polygon(FLAT, 'rear', [[width, high - 0.02, z], [width, high - 0.02, z - deep], [width, high + fall, z]]);
  }
  b.solidBox([from, -d.drop, z - deep], [width, high, z]);
}
