import { wallFrame } from '../builder.ts';
import type { Design } from '../design.ts';
import { surface } from '../looks.ts';
import { DOORS, GUTTERS, WALLS } from '../palettes.ts';
import { chimney, hippedRoof } from '../roof.ts';
import { gardenWall, gatePost } from './house.ts';
import { bay } from './terrace.ts';

/** A pair of houses from the 1930s to the 1950s under one hipped roof. The plot holds both. */
export function semiDetached(d: Design): void {
  const { width, depth, random, street, b } = d;
  const storey = 2.65;
  const floor = 0.2;
  const eaves = floor + 2 * storey + 0.1;
  const upper = street.pick(['pebbledash', 'render-rough', 'render', 'red-brick-modern'] as const);
  const brick = surface('red-brick-modern');
  d.set('roof', d.aged(surface(street.chance(0.55) ? 'concrete-tile-roof' : 'clay-roof')));
  d.set('stack', brick);
  d.set('band', surface('red-brick-modern', '#6d4a3d'));
  d.set('stone', surface('concrete-cast'));
  d.set('ridge', surface('painted-metal', '#5a4238'));
  d.paint('gutter', GUTTERS, street);
  const bays = street.chance(0.7);
  const half = width / 2;
  const split = floor + storey - 0.1;

  // Each owner has gone their own way.
  for (const side of [0, 1] as const) {
    const x0 = side * half;
    const from = (x: number): number => (side === 0 ? half - x : half + x);
    d.set('wall', d.aged(brick));
    const [frame, door] = [random.pick(['#cbc9c2', '#cbc9c2', '#c6c4bb', '#4a3428']), random.pick(DOORS)];
    d.set('frame', surface('painted-metal', frame));
    d.set('door', surface('painted-metal', door));
    d.note(`frame ${String(side)}`, frame);
    d.note(`door ${String(side)}`, door);
    const colour = random.pick(WALLS);
    d.note(`upper ${String(side)}`, `${upper} ${colour}`);
    const lower = d.front(0, split, { x: [x0, x0 + half] });
    const local = (x: number): number => from(x) - x0;
    const doorX = half - 1.15;
    const windowX = 1.95;
    d.door(lower, { x: local(doorX), y: floor, part: random.pick(['door-upvc', 'door-half-glass']), height: 2.1 });
    if (random.chance(0.6)) lower.part('door-hood', local(doorX), floor + 2.42);
    if (!bays) d.window(lower, { x: local(windowX), y: floor + 0.8, width: 2.0, height: 1.3, floor, part: 'win-upvc-pair', sill: 'sill-brick' });
    lower.part('meter-box', local(doorX + 0.8), 0.5);
    lower.finish();

    d.set('wall', upper === 'red-brick-modern' ? d.aged(brick) : d.aged(surface(upper, colour), 0.08));
    const first = d.front(split, eaves, { x: [x0, x0 + half], eaves: true, raised: true });
    const level = floor + storey;
    if (!bays) d.window(first, { x: local(windowX), y: level + 0.8, width: 1.9, height: 1.2, floor: level, part: 'win-upvc-pair', sill: 'sill-brick', upstairs: true });
    d.window(first, { x: local(doorX), y: level + 0.9, width: 0.8, height: 1.1, floor: level, part: 'win-upvc', sill: 'sill-brick', upstairs: true });
    if (random.chance(0.4)) first.part('dish', local(doorX - 0.9), eaves - 0.9);
    first.finish();
    b.box(first.frame, 'band', [0, half], [split - 0.04, split + 0.1], [0, 0.04], 0.3);
    if (bays) {
      bay(d, { x: from(windowX), width: 2.6, floor, storey, storeys: 2, windows: 'win-upvc' });
      d.note('bays', 1);
    }

    const end = d.end(side === 0 ? 'left' : 'right', 0, eaves, { slot: 'wall', eaves: true });
    d.window(end, { x: depth * 0.5, y: level + 0.6, width: 0.8, height: 1.3, floor: level, part: 'win-upvc', sill: 'sill-brick', kind: 'nets' });
    d.door(end, { x: side === 0 ? depth * 0.3 : depth * 0.7, y: floor, part: 'door-upvc', height: 2.1 });
    end.part('downpipe', side === 0 ? depth - 0.3 : 0.3, 0, 0, { height: eaves });
    end.finish();

    const back = d.back(0, eaves, { slot: 'wall', x: [x0, x0 + half], eaves: true });
    d.window(back, { x: half * 0.3, y: 1.1, width: 1.7, height: 1.2, floor, part: 'win-upvc-pair', sill: 'sill-brick' });
    d.window(back, { x: half * 0.3, y: level + 0.8, width: 1.6, height: 1.2, floor: level, part: 'win-upvc-pair', sill: 'sill-brick', upstairs: true });
    d.window(back, { x: half * 0.75, y: level + 0.8, width: 1.0, height: 1.2, floor: level, part: 'win-upvc', sill: 'sill-brick', upstairs: true });
    back.finish();

    // The front garden, half of them turned into a drive.
    d.set('wall', d.aged(brick));
    const garden = 4.5;
    const drive = random.chance(0.5);
    d.note(`drive ${String(side)}`, String(drive));
    const gap = [from(half - 0.3), from(half - (drive ? 3.1 : 1.5))].toSorted((a, c) => a - c) as [number, number];
    gardenWall(d, x0 + (side === 1 ? 0.12 : 0), gap[0], garden, 0.7);
    gardenWall(d, gap[1], x0 + half - (side === 0 ? 0.12 : 0), garden, 0.7);
    for (const x of gap) gatePost(d, x, garden, 0.95);
    // As deep as the walls, so that it stands on the ground where that falls away.
    if (b.level < 3) b.box(wallFrame([0, 0, 0], [1, 0, 0]), 'yard', gap, [-d.drop, 0.03], [0, garden]);
  }

  const rise = street.between(2.5, 3.1);
  hippedRoof(b, { x: [0, width], z: [0, -depth], eaves, rise, wear: d.wear });
  chimney(b, 'chimney-wide', [half, eaves + rise - 0.1, -depth / 2]);
  if (street.chance(0.6)) for (const x of [1.1, width - 1.1]) chimney(b, 'chimney-small', [x, eaves + 1.0, -depth * 0.62], true);
  b.part(wallFrame([half + 0.4, eaves + rise + 0.9, -depth / 2], [1, 0, 0]), 'aerial', 0, 0);
  b.solidBox([0, -d.drop, -depth], [width, eaves, 0]);
  b.solids.push({ shape: 'hull', points: [0, eaves, 0, width, eaves, 0, 0, eaves, -depth, width, eaves, -depth, depth / 2, eaves + rise, -depth / 2, width - depth / 2, eaves + rise, -depth / 2] });
}
