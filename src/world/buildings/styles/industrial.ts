import { type Point, wallFrame } from '../builder.ts';
import { hex } from '../colour.ts';
import type { Design } from '../design.ts';
import { room } from '../facade.ts';
import { surface } from '../looks.ts';
import { GUTTERS } from '../palettes.ts';
import { FLAT } from '../roof.ts';
import { signsFor } from '../signs.ts';

interface RidgeBack {
  eaves: number;
  rise: number;
  wall: 'wall' | 'rear';
  over: number;
}

/** A gable starts this far below the wall's top, so that no light shows between them. */
const LAP = 0.02;

/** A roof whose gables face the street and the yard. */
function gabledToStreet(d: Design, { eaves, rise, wall, over }: RidgeBack): void {
  const { width, depth, b, wear } = d;
  const m = width / 2;
  const slope = Math.hypot(m, rise);
  const reach = slope * (1 + over / m);
  const long = depth + 0.3;
  const low = eaves - (over * rise) / m + 0.05;
  const [f, k] = [0.15, -depth - 0.15];
  const left = { origin: [-over, low, k] as Point, right: [0, 0, 1] as Point, up: [m / slope, rise / slope, 0] as Point, out: [-rise / slope, m / slope, 0] as Point };
  const right = { origin: [width + over, low, f] as Point, right: [0, 0, -1] as Point, up: [-m / slope, rise / slope, 0] as Point, out: [rise / slope, m / slope, 0] as Point };
  for (const frame of [left, right]) {
    b.quad(frame, 'roof', [[0, 0, 0], [long, 0, 0], [long, reach, 0], [0, reach, 0]], { grime: [wear * 0.7, wear * 0.7, wear * 0.2, wear * 0.2] });
    b.part({ ...wallFrame([frame.origin[0], low, (f + k) / 2], frame.right) }, 'gutter', 0, 0, -0.04, { width: long });
  }
  b.polygon(FLAT, wall, [[0, eaves - LAP, 0], [width, eaves - LAP, 0], [m, eaves + rise, 0]], { grime: [0.2, 0.2, 0.4] });
  b.polygon(FLAT, 'rear', [[width, eaves - LAP, -depth], [0, eaves - LAP, -depth], [m, eaves + rise, -depth]], { grime: [0.2, 0.2, 0.4] });
  if (b.level > 1) return;
  b.part(wallFrame([m, eaves + rise + 0.07, (f + k) / 2], [0, 0, 1]), 'ridge', 0, 0, 0, { width: long });
  const y = (x: number): number => eaves + rise * (1 - Math.abs(x - m) / m);
  // The underside of the roof's edge, all the way round.
  const under = (x0: number, x1: number, z0: number, z1: number): void => {
    b.polygon(FLAT, 'frame', [[x0, y(x0) - 0.02, z0], [x1, y(x1) - 0.02, z0], [x1, y(x1) - 0.02, z1], [x0, y(x0) - 0.02, z1]], { shade: [0.5, 0.5, 0.5, 0.5] });
  };
  for (const [x0, x1] of [[-over, 0], [width, width + over]] as const) under(x0, x1, k, f);
  for (const [x0, x1] of [[0, m], [m, width]] as const) {
    under(x0, x1, 0, f);
    under(x0, x1, k, -depth);
  }
  // Boards along the slopes of both gables.
  for (const [z, front] of [[f, true], [k, false]] as const) {
    for (const [x0, x1] of [[-over, m], [m, width + over]] as const) {
      const board: Point[] = [[x0, y(x0) - 0.16, z], [x1, y(x1) - 0.16, z], [x1, y(x1) + 0.08, z], [x0, y(x0) + 0.08, z]];
      b.polygon(FLAT, 'frame', front ? board : board.toReversed());
    }
  }
}

/** A Victorian warehouse of three to five floors, by the river or in the docks. */
export function warehouse(d: Design): void {
  const { width, depth, random, b, wear } = d;
  const storeys = d.plot.storeys ?? random.whole(2, 4);
  const storey = 3.5;
  const eaves = storeys * storey + 0.5;
  const rise = width * random.between(0.26, 0.34);
  const brick = random.pick(['red-brick-old', 'red-brick-old', 'red-brick', 'rubble-stone'] as const);
  d.note('wall', brick);
  d.set('wall', d.aged(surface(brick)));
  d.set('rear', d.look.wall ?? surface(brick));
  d.set('band', random.chance(0.6) ? surface('yellow-brick') : surface('blue-brick'));
  d.set('stone', d.aged(surface('concrete-cast', '#857d6c')));
  const paint = random.pick(['#33433f', '#3a3f45', '#5a2c26', '#7f7d72', '#2f4558']);
  d.set('frame', surface('painted-metal', paint));
  d.set('planks', surface('timber-painted', random.pick(['#34463f', '#4a2f28', '#3a4650', '#6d675a'])));
  d.set('roof', d.aged(surface(random.chance(0.8) ? 'slate-roof' : 'corrugated-steel', undefined)));
  d.paint('gutter', GUTTERS);
  d.note('paint', paint);

  const f = d.front(0, eaves, {});
  const bays = Math.max(3, Math.round(width / 3.1) | 1);
  const bay = width / bays;
  const centre = Math.floor(bays / 2);
  for (let i = 0; i < bays; i++) {
    const x = (i + 0.5) * bay;
    for (let s = 0; s < storeys; s++) {
      const level = s * storey + 0.15;
      if (i === centre) {
        // Loading doors, one above the other.
        const [w, h] = [Math.min(2.4, bay - 0.7), s === 0 ? 2.9 : 2.4];
        f.open({ x: x - w / 2, y: level - 0.12, width: w, height: h, depth: 0.25, fill: 'planks', streaks: 0 });
        b.quad(f.frame, 'planks', [[x - w / 2, level - 0.12, -0.22], [x + w / 2, level - 0.12, -0.22], [x + w / 2, level + h - 0.12, -0.22], [x - w / 2, level + h - 0.12, -0.22]], { grime: [0.6, 0.6, 0.2, 0.2], shade: [0.8, 0.8, 0.6, 0.6] });
        if (b.level === 0) {
          b.box(f.frame, 'planks', [x - 0.05, x + 0.05], [level - 0.12, level + h - 0.12], [-0.22, -0.18], 0.2);
          for (const y of [0.35, h - 0.5]) for (const side of [-1, 1]) b.box(f.frame, 'metal', [Math.min(x + side * 0.15, x + side * (w / 2)), Math.max(x + side * 0.15, x + side * (w / 2))], [level + y, level + y + 0.07], [-0.22, -0.2]);
        }
        f.part('head-arch', x, level + h - 0.12, 0, { width: w });
        if (s > 0) b.box(f.frame, 'stone', [x - w / 2 - 0.2, x + w / 2 + 0.2], [level - 0.3, level - 0.12], [0, 0.22], 0.5);
        continue;
      }
      const broken = wear > 0.65 && random.chance(0.2);
      d.window(f, { x, y: level + 0.95, width: Math.min(1.5, bay - 0.9), height: 1.9, floor: level, part: 'win-iron', sill: 'sill', head: 'head-arch', kind: 'store', group: broken ? 'never' : 'office' });
    }
  }
  if (b.level < 3) {
    for (let i = 0; i <= bays; i++) {
      const x = Math.min(Math.max(i * bay, 0.24), width - 0.24);
      b.box(f.frame, 'wall', [x - 0.25, x + 0.25], [-d.drop, eaves], [0, 0.13], 0.25 + wear * 0.2);
    }
    for (let s = 1; s < storeys; s++) b.box(f.frame, 'band', [0, width], [s * storey - 0.12, s * storey + 0.06], [0, 0.04], 0.4);
    b.box(f.frame, 'wall', [0, width], [eaves - 0.25, eaves], [0, 0.17], 0.4);
  }
  for (let x = 0.15; x < width; x += 0.3) f.part('dentil', x, eaves - 0.35, 0.1);
  for (const x of [bay, width - bay]) if (storeys > 2) f.part('tie-plate', x, storey * 2 - 0.55, 0.17);
  b.part(f.frame, 'hoist', width / 2, eaves + rise * 0.28, 0);
  // Painted long ago, and still just readable.
  if (random.chance(0.6)) {
    const ghost = random.pick(signsFor('ghost'));
    const h = Math.min(2.4, rise * 0.9);
    const side = d.end('left', 0, eaves);
    b.picture(side.frame, 'sign', [depth / 2 - (h * 1.4 * ghost.aspect) / 2, eaves - h * 1.4 - 0.5, h * 1.4 * ghost.aspect, h * 1.4], 0.01, ghost.uv, hex('#8f8672'));
  }
  f.finish();
  for (const side of ['left', 'right'] as const) {
    const wall = d.end(side, 0, eaves);
    const n = Math.max(2, Math.round(depth / 4));
    for (let s = 0; s < storeys - 1; s++) {
      for (let i = 0; i < n; i++) d.window(wall, { x: ((i + 0.5) * depth) / n, y: s * storey + 1.1, width: 1.3, height: 1.8, floor: s * storey + 0.15, part: 'win-iron', sill: 'sill', head: 'head-arch', kind: 'store', group: 'office' });
    }
    wall.part('downpipe', 0.6, 0, 0, { height: eaves });
    wall.part('downpipe', depth - 0.6, 0, 0, { height: eaves });
    wall.finish();
  }
  const back = d.back(0, eaves);
  for (let i = 0; i < bays; i++) for (let s = 0; s < storeys; s++) d.window(back, { x: (i + 0.5) * bay, y: s * storey + 1.1, width: 1.3, height: 1.8, floor: s * storey, part: 'win-iron', sill: 'sill', head: 'head-arch', kind: 'store', group: 'office' });
  back.finish();
  gabledToStreet(d, { eaves, rise, wall: 'wall', over: 0.2 });
  solids(d, eaves, rise);
}

function solids(d: Design, eaves: number, rise: number): void {
  const { width: w, depth, b } = d;
  b.solidBox([0, -d.drop, -depth], [w, eaves, 0]);
  b.solids.push({ shape: 'hull', points: [0, eaves, 0, w, eaves, 0, 0, eaves, -depth, w, eaves, -depth, w / 2, eaves + rise, 0, w / 2, eaves + rise, -depth] });
}

/** A steel shed on a low block wall: the docks, the steelworks and every trading estate. */
export function industrialShed(d: Design): void {
  const { width, depth, random, b, wear } = d;
  const eaves = d.plot.storeys ? d.plot.storeys * 3.4 : random.between(5.2, 8);
  const rise = width * 0.09;
  const base = random.pick([1.0, 1.6, 2.4]);
  const rusty = wear > 0.55 && random.chance(wear);
  const colour = random.pick(['#5f7480', '#7d8a86', '#8f9290', '#4c6152', '#857a63', '#6d7f92']);
  d.note('skin', rusty ? 'rusty' : colour);
  d.set('wall', d.aged(rusty ? surface('corrugated-rusty') : surface(random.pick(['corrugated-steel', 'steel-cladding'] as const), colour)));
  d.set('rear', d.look.wall ?? surface('corrugated-steel', colour));
  d.set('plinth', d.aged(surface(random.pick(['concrete-block', 'red-brick-modern'] as const))));
  d.set('roof', d.aged(surface(rusty ? 'corrugated-rusty' : 'corrugated-steel', rusty ? undefined : '#7b8082')));
  d.set('ridge', surface('painted-metal', '#6f7577'));
  const trim = random.pick(['#2f4558', '#6a2824', '#33433f', '#3a3d40', '#a08a3a']);
  d.set('frame', surface('painted-metal', trim));
  d.set('gutter', surface('painted-metal', trim));
  d.set('fascia', surface('painted-metal', trim));
  d.set('door', surface('painted-metal', trim));
  d.set('shutter', surface('roller-shutter', random.pick(['#7b8082', '#4f6473', '#6f6a5c'])));
  d.set('stone', surface('concrete-cast'));
  d.note('trim', trim);
  d.note('height', Math.round(eaves));
  d.note('base', base);

  const plinth = (f: ReturnType<Design['front']>, length: number, gaps: readonly (readonly [number, number])[]): void => {
    let from = 0;
    for (const [a, c] of [...gaps, [length, length] as const]) {
      if (a - from > 0.05) b.box(f.frame, 'plinth', [from, a], [-d.drop, base], [0, 0.12], 0.5);
      from = c;
    }
  };
  const shutter = (f: ReturnType<Design['front']>, x: number, w: number, h: number): void => {
    f.open({ x, y: 0, width: w, height: h, depth: 0.2, fill: 'shutter', streaks: 0, reveal: 'frame' });
    b.quad(f.frame, 'shutter', [[x, 0, -0.18], [x + w, 0, -0.18], [x + w, h, -0.18], [x, h, -0.18]], { grime: [0.7, 0.7, 0.2, 0.2], shade: [1, 1, 0.7, 0.7] });
    b.box(f.frame, 'frame', [x - 0.18, x], [0, h + 0.18], [0, 0.16], 0.4);
    b.box(f.frame, 'frame', [x + w, x + w + 0.18], [0, h + 0.18], [0, 0.16], 0.4);
    b.box(f.frame, 'frame', [x, x + w], [h, h + 0.18], [0, 0.16], 0.4);
  };

  const f = d.front(0, eaves, { group: 'office' });
  const doors = Math.max(1, Math.round(width / 11));
  const gaps: [number, number][] = [];
  const h = Math.min(4.4, eaves - 0.9);
  for (let i = 0; i < doors; i++) {
    const x = ((i + 0.62) * width) / doors - 1.9;
    shutter(f, x, 3.8, h);
    gaps.push([x - 0.18, x + 3.98]);
  }
  const doorX = Math.max(0.9, (gaps[0]?.[0] ?? 3) - 1.3);
  d.door(f, { x: doorX, y: 0.05, part: 'door-upvc', height: 2.1, step: false });
  plinth(f, width, [[doorX - 0.5, doorX + 0.5] as const, ...gaps].toSorted((p, q) => p[0] - q[0]));
  if (doorX > 3.2) {
    const opening = { x: doorX - 2.6, y: Math.max(1.0, base), width: 1.6, height: 1.1 };
    f.open({ ...opening, reveal: 'frame', glass: room(random, opening, 0, 'office', 'office') });
    f.part('win-office', opening.x + 0.8, opening.y, 0.02, { width: 1.6, height: 1.1 });
  }
  const sign = d.sign(d.plot.trade ?? 'trade', d.plot.sign);
  d.note('sign', sign.id);
  const tall = Math.min(1.5, (width * 0.5) / sign.aspect, eaves + rise * 0.4 - h - 0.4);
  if (tall > 0.4) {
    const w = tall * sign.aspect;
    const y = h + 0.35;
    b.box(f.frame, 'fascia', [width / 2 - w / 2 - 0.3, width / 2 + w / 2 + 0.3], [y, y + tall], [0, 0.07], 0.4);
    b.picture(f.frame, 'sign', [width / 2 - w * 0.46, y + tall * 0.04, w * 0.92, tall * 0.92], 0.08, sign.uv, hex('#d0cdbf'), 0.5);
  }
  if (wear > 0.4) b.decal(f.frame, random.pick(['tag-1', 'tag-3', 'rust-run']), 0.9, 1.4, 0.12, 1.3);
  f.finish();
  for (const side of ['left', 'right'] as const) {
    const end = d.end(side, 0, eaves);
    plinth(end, depth, []);
    for (let x = 0.4; x < depth; x += 6) end.part('downpipe', x, 0, 0.12, { height: eaves });
    if (!rusty && b.level < 2) b.box(end.frame, 'glazing', [2, depth - 2], [eaves - 1.4, eaves - 0.5], [0, 0.02], 0.4);
    end.finish();
  }
  const back = d.back(0, eaves);
  shutter(back, width / 2 - 2, 4, h);
  plinth(back, width, [[width / 2 - 2.18, width / 2 + 2.18]]);
  back.finish();
  gabledToStreet(d, { eaves, rise, wall: 'wall', over: 0.12 });
  if (b.level < 3) {
    // Clear sheets let into the roof, and ventilators along the ridge.
    const m = width / 2;
    const slope = Math.hypot(m, rise);
    for (let z = 4; z + 1.2 < depth; z += 6) {
      for (const s of [-1, 1]) {
        const frame = s < 0
          ? { origin: [0, eaves + 0.09, -z - 1] as Point, right: [0, 0, 1] as Point, up: [m / slope, rise / slope, 0] as Point, out: [-rise / slope, m / slope, 0] as Point }
          : { origin: [width, eaves + 0.09, -z] as Point, right: [0, 0, -1] as Point, up: [-m / slope, rise / slope, 0] as Point, out: [rise / slope, m / slope, 0] as Point };
        b.quad(frame, 'glazing', [[0, slope * 0.25, 0], [1, slope * 0.25, 0], [1, slope * 0.85, 0], [0, slope * 0.85, 0]], { grime: [0.5, 0.5, 0.5, 0.5] });
      }
      b.part(wallFrame([m, eaves + rise, -z - 3], [1, 0, 0]), 'cowl', 0, 0);
    }
  }
  solids(d, eaves, rise);
}
