import { wallFrame } from '../builder.ts';
import type { Design } from '../design.ts';
import { room } from '../facade.ts';
import { type BuildingMaterial, surface } from '../looks.ts';
import { GUTTERS, WALLS } from '../palettes.ts';
import { chooseDoor, chooseRoof, chooseWindows, gardenWall, gatePost, houseClutter, rearWing, SASHES, terraceRoof } from './house.ts';

/** What the builder of the whole row chose. */
function builderChoices(d: Design): {
  brick: BuildingMaterial;
  head: string;
  sash: (typeof SASHES)[number];
  storey: number;
  rise: number;
  dentils: boolean;
  band: boolean;
  stack: 'chimney-wide' | 'chimney-tall';
} {
  const { street } = d;
  const brick = street.weighted<BuildingMaterial>([['red-brick', 5], ['red-brick-old', 3], ['yellow-brick', 1.2], ['rubble-stone', 1]]);
  const head = street.pick(['lintel', 'lintel-wedge', 'head-arch', 'head-arch']);
  const sash = street.pick(SASHES);
  const storey = street.between(2.75, 2.95);
  const rise = (d.depth / 2) * street.between(0.68, 0.82);
  const dentils = street.chance(0.6);
  const band = street.chance(0.55);
  const stack = street.pick(['chimney-wide', 'chimney-tall'] as const);
  d.set('band', brick === 'yellow-brick' ? surface('red-brick') : brick === 'rubble-stone' ? surface('red-brick') : surface('yellow-brick'));
  d.set('stack', surface(brick === 'rubble-stone' ? 'red-brick-old' : brick));
  return { brick, head, sash, storey, rise, dentils, band, stack };
}

/** What has been done to this front since. */
function chooseFront(d: Design, brick: BuildingMaterial): boolean {
  const { random } = d;
  const front = random.weighted([['brick', 0.52], ['painted', 0.17], ['render', 0.15], ['rough', 0.07], ['pebbledash', 0.09]] as const);
  d.note('front', front);
  if (front === 'brick') {
    d.set('wall', d.aged(surface(brick)));
    return true;
  }
  if (front === 'pebbledash') {
    d.set('wall', d.aged(surface('pebbledash'), 0.15));
    return false;
  }
  const colour = random.pick(WALLS);
  d.note('front colour', colour);
  d.set('wall', d.aged(surface(front === 'painted' ? 'painted-brick' : front === 'rough' ? 'render-rough' : 'render', colour), 0.06));
  return front === 'painted';
}

function paintStone(d: Design): void {
  const stone = d.random.weighted([['bare', 0.55], ['#bdb8a8', 0.25], ['#2a2c2e', 0.1], ['#8f8a7c', 0.1]] as const);
  d.note('stone', stone);
  d.set('stone', stone === 'bare' ? d.aged(surface('bath-stone')) : surface('render', stone));
}

/** Two storeys straight onto the pavement: most of Pill and Maindee. */
export function victorianTerrace(d: Design): void {
  const { width, depth, random, b } = d;
  const row = builderChoices(d);
  const original = chooseFront(d, row.brick);
  d.set('rear', d.aged(surface(random.chance(0.3) ? 'render-rough' : row.brick === 'rubble-stone' ? 'rubble-stone' : 'red-brick-old')));
  paintStone(d);
  d.paint('gutter', GUTTERS);
  chooseRoof(d, random);
  const windows = chooseWindows(d, row.sash);
  const door = chooseDoor(d);

  const storeys = d.plot.storeys ?? 2;
  const floor = 0.16;
  const eaves = floor + storeys * row.storey + 0.12;
  const f = d.front(0, eaves, { eaves: true });
  const doorX = d.at(0.95);
  const windowX = d.at(1.55 + (width - 1.55) / 2 - 0.05);
  const head = original || row.head !== 'head-arch' ? row.head : undefined;
  // Smooth replacements often lost their arches, so the tops there are square.
  d.door(f, { ...door, x: doorX, y: floor, head });
  const wide = Math.min(1.45, width - 2.9);
  d.window(f, { x: windowX, y: floor + 0.72, width: wide, height: 1.6, floor, part: wide > 1.3 && windows === 'win-upvc' ? 'win-upvc-pair' : windows, sill: 'sill', head });
  for (let storey = 1; storey < storeys; storey++) {
    const level = floor + storey * row.storey;
    const tall = storey === storeys - 1 && storeys > 2 ? 1.3 : 1.5;
    const pair = width > 4.2;
    for (const x of pair ? [doorX, windowX] : [width / 2]) {
      d.window(f, { x, y: level + 0.72, width: 1.0, height: tall, floor: level, part: windows, sill: 'sill', head, upstairs: true });
    }
  }
  if (row.band && original) f.part('string', width / 2, floor + row.storey - 0.12, 0, { width });
  if (row.dentils && original) {
    b.box(f.frame, 'band', [0, width], [eaves - 0.28, eaves - 0.2], [0, 0.05], 0.3);
    for (let x = 0.11; x < width; x += 0.22) f.part('dentil', x, eaves - 0.36);
  }
  if (!original || random.chance(0.35)) {
    // A painted plinth hides the damp.
    const colour = random.pick(['#3a3a3a', '#5b2a26', '#6a675e', '#2f3d4a']);
    d.set('plinth', surface('render', colour));
    const parts = [d.at(0.95) - 0.475, d.at(0.95) + 0.475] as const;
    if (parts[0] > 0.05) b.box(f.frame, 'plinth', [0, parts[0]], [-0.1, 0.42], [0, 0.02], 0.4);
    if (width - parts[1] > 0.05) b.box(f.frame, 'plinth', [parts[1], width], [-0.1, 0.42], [0, 0.02], 0.4);
    d.note('plinth', colour);
  }
  if (random.chance(0.1)) f.part('door-hood', doorX, floor + door.height + 0.42, 0, { swap: { roof: 'lead' } });
  // A pair of houses shares the pipe between them.
  if (!(d.plot.mirror && d.plot.joinedRight)) f.part('downpipe', d.at(0.1), 0, 0, { height: eaves - 0.02 });
  const between = (doorX + windowX) / 2;
  houseClutter(d, f, { free: [between, between + 0.05, d.at(width - 0.3)], top: eaves });
  f.finish();

  shell(d, eaves, windows, row.storey, storeys);
  terraceRoof(d, { eaves, rise: row.rise, stack: random.chance(0.12) ? 'chimney-bare' : row.stack });
  rearWing(d, { height: random.chance(0.7) ? Math.min(5.2, eaves - 0.4) : 2.7, window: 'win-upvc' });
  if (d.wear > 0.75 && random.chance(0.3)) b.decal(f.frame, random.pick(['tag-1', 'tag-2', 'tag-4']), between, 1.35, 0);
  b.solidBox([0, -d.drop, -depth], [width, eaves, 0]);
}

/** The end walls and the back. */
function shell(d: Design, eaves: number, window: string, storey: number, storeys: number): void {
  const { width } = d;
  for (const side of ['left', 'right'] as const) {
    const joined = side === 'left' ? d.plot.joinedLeft : d.plot.joinedRight;
    const wall = d.end(side, 0, eaves);
    if (!joined && d.random.chance(0.5)) {
      d.window(wall, { x: d.depth * 0.5, y: 0.16 + storey + 0.9, width: 0.7, height: 1.1, floor: 0.16 + storey, part: 'win-upvc', sill: 'sill', kind: 'nets' });
    }
    wall.finish();
  }
  const back = d.back(0, eaves, { eaves: true });
  for (let i = 1; i < storeys; i++) {
    const level = 0.16 + i * storey;
    d.window(back, { x: d.plot.mirror ? width * 0.75 : width * 0.25, y: level + 0.75, width: 1.0, height: 1.35, floor: level, part: window, sill: 'sill', upstairs: true });
  }
  d.window(back, { x: d.plot.mirror ? width * 0.78 : width * 0.22, y: 0.9, width: 1.1, height: 1.35, floor: 0.16, part: 'win-upvc', sill: 'sill' });
  back.finish();
}

/** Grander, behind a small front garden: Stow Hill and the better streets of Maindee. */
export function bayTerrace(d: Design): void {
  const { width, random, b } = d;
  const row = builderChoices(d);
  const tall = row.storey + 0.2;
  const original = chooseFront(d, row.brick);
  d.set('rear', d.aged(surface(random.chance(0.3) ? 'render-rough' : 'red-brick-old')));
  paintStone(d);
  d.paint('gutter', GUTTERS);
  chooseRoof(d, random);
  const windows = chooseWindows(d, row.sash);
  const door = chooseDoor(d);
  const storeys = d.plot.storeys ?? 2;
  const floor = 0.32;
  const eaves = floor + storeys * tall + 0.15;
  const bayStoreys = d.street.chance(0.55) ? storeys : 1;
  const f = d.front(0, eaves, { eaves: true });

  const doorX = d.at(1.0);
  const bayWidth = Math.min(2.7, width - 2.35);
  const bayX = d.at(2.0 + (width - 2.0) / 2);
  const head = row.head;
  d.door(f, { ...door, x: doorX, y: floor, head: door.part === 'door-upvc' ? 'lintel' : head });
  if (random.chance(0.3)) f.part('door-hood', doorX, floor + door.height + 0.45);
  for (let storey = 1; storey < storeys; storey++) {
    const level = floor + storey * tall;
    d.window(f, { x: doorX, y: level + 0.72, width: 0.95, height: 1.55, floor: level, part: windows, sill: 'sill', head, upstairs: true });
    if (storey >= bayStoreys) {
      for (const side of [-0.6, 0.6]) d.window(f, { x: bayX + side, y: level + 0.72, width: 0.95, height: 1.55, floor: level, part: windows, sill: 'sill', head, upstairs: true });
    }
  }
  if (row.band && original) {
    f.part('string', doorX, floor + tall - 0.12, 0, { width: 1.9 });
  }
  if (row.dentils) for (let x = 0.11; x < width; x += 0.22) f.part('dentil', x, eaves - 0.3);
  // A pair of houses shares the pipe between them.
  if (!(d.plot.mirror && d.plot.joinedRight)) f.part('downpipe', d.at(0.1), 0, 0, { height: eaves - 0.02 });
  houseClutter(d, f, { free: [d.at(1.75), d.at(0.3)], top: eaves });
  f.finish();

  bay(d, { x: bayX, width: bayWidth, floor, storey: tall, storeys: bayStoreys, windows });
  shell(d, eaves, windows, tall, storeys);
  terraceRoof(d, { eaves, rise: row.rise, stack: row.stack });
  rearWing(d, { height: Math.min(5.6, eaves - 0.4), window: 'win-upvc' });

  // The garden: a wall, a gate and a path.
  const garden = 1.9;
  const gate = [doorX - 0.5, doorX + 0.5] as const;
  const wallHeight = d.street.between(0.65, 0.95);
  if (random.chance(0.85)) {
    gardenWall(d, 0, gate[0] - 0.2, garden, wallHeight);
    gardenWall(d, gate[1] + 0.2, width, garden, wallHeight);
    gatePost(d, gate[0] - 0.17, garden, wallHeight + 0.35);
    gatePost(d, gate[1] + 0.17, garden, wallHeight + 0.35);
  } else {
    d.note('garden', 'open');
  }
  const ground = wallFrame([0, 0, 0], [1, 0, 0]);
  if (b.level < 3) b.polygon(ground, 'yard', [[0, 0.03, garden], [width, 0.03, garden], [width, 0.03, 0], [0, 0.03, 0]]);
}

/** A canted bay with its own small roof. */
export function bay(d: Design, { x, width, floor, storey, storeys, windows }: { x: number; width: number; floor: number; storey: number; storeys: number; windows: string }): void {
  const { b } = d;
  const deep = 0.78;
  const cant = 0.52;
  const [l, r] = [x - width / 2, x + width / 2];
  const top = floor + storeys * storey - 0.22;
  const corners = [[l, 0], [l + cant, deep], [r - cant, deep], [r, 0]] as const;
  for (let i = 0; i < 3; i++) {
    const [from, to] = [corners[i], corners[i + 1]];
    if (!from || !to) continue;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const wall = d.wall('wall', [from[0], 0, from[1]], [to[0] - from[0], 0, to[1] - from[1]], length, [0, top], { eaves: true });
    const glazed = length - (i === 1 ? 0.24 : 0.34);
    for (let k = 0; k < storeys; k++) {
      const level = floor + k * storey;
      const height = Math.min(1.75, storey - 1.0);
      const pair = i === 1 && glazed > 1.45;
      const opening = { x: length / 2 - glazed / 2, y: level + 0.62, width: glazed, height };
      // The three sides look into one room, so they share its size and its curtains.
      const inside = room(d.random, opening, level, k > 0 ? 'curtains' : 'nets', 'home', [glazed + 0.9, storey - 0.15, 4.2]);
      wall.open({ ...opening, reveal: 'stone', glass: inside });
      if (pair) {
        for (const side of [-1, 1]) wall.part(windows, length / 2 + (side * glazed) / 4, opening.y, 0, { width: glazed / 2, height });
      } else {
        wall.part(windows, length / 2, opening.y, 0, { width: glazed, height });
      }
      // Stone posts at the corners, and a sill and a head that run round.
      wall.part('sill', length / 2, opening.y, 0, { width: length + 0.05 });
      b.box(wall.frame, 'stone', [0, length], [opening.y + height, opening.y + height + 0.24], [0, 0.03], d.wear * 0.4);
      const post = (length - glazed) / 2;
      b.box(wall.frame, 'stone', [0, post], [opening.y, opening.y + height], [0, 0.02], d.wear * 0.3);
      b.box(wall.frame, 'stone', [length - post, length], [opening.y, opening.y + height], [0, 0.02], d.wear * 0.3);
    }
    wall.part('gutter', length / 2, top + 0.03, 0.06, { width: length + 0.12 });
    wall.finish();
  }
  // A hipped roof against the wall.
  const o = 0.16;
  const peak = top + 0.62;
  const eave = top;
  const plane = wallFrame([0, 0, 0], [1, 0, 0]);
  const outer = [[l - o, eave, 0], [l + cant - o * 0.6, eave, deep + o], [r - cant + o * 0.6, eave, deep + o], [r + o, eave, 0]] as const;
  const inner = [[l + cant * 0.9, peak, 0], [r - cant * 0.9, peak, 0]] as const;
  b.polygon(plane, 'roof', [outer[1], outer[2], inner[1], inner[0]]);
  b.polygon(plane, 'roof', [outer[0], outer[1], inner[0]]);
  b.polygon(plane, 'roof', [outer[2], outer[3], inner[1]]);
  b.solidBox([l + cant * 0.5, -d.drop, 0], [r - cant * 0.5, top, deep]);
}
