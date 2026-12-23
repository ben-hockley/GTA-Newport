import { type Point, wallFrame } from '../builder.ts';
import { hex } from '../colour.ts';
import type { Design } from '../design.ts';
import { room } from '../facade.ts';
import { surface } from '../looks.ts';
import { flatRoof, FLAT, roofClutter } from '../roof.ts';
import { shopfront } from './shopfront.ts';

/** Offices and flats of the 1960s and 1970s. */
export function concreteBlock(d: Design): void {
  const { width, depth, random, b, wear } = d;
  const kind = random.weighted([['ribbon', 0.4], ['frame', 0.35], ['flats', 0.25]] as const);
  d.note('kind', kind);
  const storeys = Math.max(2, d.plot.storeys ?? random.whole(4, 7));
  const storey = kind === 'flats' ? 2.75 : 3.15;
  const ground = 3.6;
  const roof = ground + (storeys - 1) * storey + 0.35;
  const parapet = 0.75;
  const top = roof + parapet;
  const panel = random.pick(['concrete-ribbed', 'concrete-cast', 'brown-brick', 'concrete-board'] as const);
  d.note('panel', panel);
  d.set('wall', d.aged(surface(kind === 'flats' ? random.pick(['brown-brick', 'red-brick-modern'] as const) : panel)));
  d.set('rear', d.aged(surface(kind === 'flats' ? 'brown-brick' : 'concrete-board')));
  d.set('stone', d.aged(surface('concrete-cast')));
  d.set('plinth', d.aged(surface('concrete-board')));
  d.set('frame', surface('painted-metal', random.pick(['#7e8384', '#b9b8b0', '#3a3d40', '#54483c'])));
  const accent = random.pick(['#3f6470', '#7a4a33', '#6b7a52', '#8a7a3a', '#5a5f66']);
  d.set('cladding', surface('painted-metal', accent));
  d.note('accent', accent);

  const bays = Math.max(2, Math.round(width / 3.6));
  const bay = width / bays;
  const shops = d.plot.shopfront ?? random.chance(0.6);
  const group = kind === 'flats' ? 'home' : 'office';
  const low = d.front(0, ground, { slot: 'plinth', z: shops ? -0.02 : 0 });
  if (shops) {
    const units = Math.max(1, Math.round(width / 7));
    for (let i = 0; i < units; i++) shopfront(d, low, { x: [(i * width) / units + 0.15, ((i + 1) * width) / units - 0.15], head: 2.55, old: false, trade: d.plot.trade });
  } else {
    for (let i = 0; i < bays; i++) {
      const entrance = i === Math.floor(bays / 2);
      const opening = { x: i * bay + 0.35, y: entrance ? 0.05 : 0.9, width: bay - 0.7, height: entrance ? 2.55 : 1.7 };
      low.open({ ...opening, reveal: 'stone', glass: room(random, opening, 0, 'office', 'office', [bay, 3, 6]) });
      if (entrance) for (const x of [0, 0.33, 0.67, 1]) low.part('mullion-shop', opening.x + 0.03 + (opening.width - 0.06) * x, 0.05, 0, { height: 2.55 });
      else low.part('win-office', opening.x + opening.width / 2, opening.y, 0, { width: opening.width, height: opening.height });
    }
  }
  low.finish();
  // A concrete canopy over the pavement.
  b.box(low.frame, 'stone', [-0.0, width], [ground - 0.18, ground + 0.12], [0, shops ? 1.15 : 0.25], 0.5);

  for (const face of ['front', 'back'] as const) {
    const f = face === 'front' ? d.front(ground, top, { raised: true, group }) : d.back(0, top, { slot: 'wall', group });
    for (let s = 1; s < storeys; s++) {
      const level = ground + (s - 1) * storey + 0.1;
      if (kind === 'ribbon') {
        for (let i = 0; i < bays; i++) {
          const opening = { x: i * bay + 0.07, y: level + 0.95, width: bay - 0.14, height: 1.6 };
          f.open({ ...opening, reveal: 'stone', glass: room(random, opening, level, random.chance(0.4) ? 'slats' : 'office', 'office', [bay * 1.02, storey - 0.2, 7]) });
          for (const side of [0.25, 0.75]) f.part('win-office', opening.x + opening.width * side, opening.y, 0, { width: opening.width / 2, height: 1.6 });
        }
        if (b.level < 3) b.box(f.frame, 'stone', [0, width], [level + 0.82, level + 0.95], [0, 0.1], 0.5);
      } else if (kind === 'frame') {
        for (let i = 0; i < bays; i++) {
          const opening = { x: i * bay + 0.4, y: level + 0.85, width: bay - 0.8, height: 1.75 };
          f.open({ ...opening, glass: room(random, opening, level, random.chance(0.35) ? 'slats' : 'office', 'office', [bay, storey - 0.2, 6]) });
          f.part('win-steel', opening.x + opening.width / 2, opening.y, 0, { width: opening.width, height: 1.75 });
          if (b.level < 3) b.quad(f.frame, 'cladding', [[opening.x, level + 0.12, 0.012], [opening.x + opening.width, level + 0.12, 0.012], [opening.x + opening.width, level + 0.84, 0.012], [opening.x, level + 0.84, 0.012]], { grime: [0.2, 0.2, 0.7, 0.7] });
        }
      } else {
        for (let i = 0; i < bays; i++) {
          const x = (i + 0.5) * bay;
          if (face === 'front') {
            const slab = [x - bay * 0.42, x + bay * 0.42] as const;
            d.door(f, { x: x - bay * 0.22, y: level + 0.05, part: 'door-shop', height: 2.15, width: 0.9, glazed: true, step: false });
            if (b.level < 3) b.box(f.frame, 'stone', slab, [level - 0.12, level + 0.05], [0, 1.25], 0.6);
            const rail = wallFrame([0, 0, 1.2], [1, 0, 0]);
            const mid = (slab[0] + slab[1]) / 2;
            if (random.chance(0.6)) b.part(rail, 'railing', mid, level + 0.05, 0, { width: slab[1] - slab[0] });
            else b.box(rail, 'cladding', slab, [level + 0.05, level + 1.1], [-0.04, 0], 0.4);
            for (const end of slab) b.part(wallFrame([end, 0, 0.6], [0, 0, 1]), 'railing', 0, level + 0.05, 0, { width: 1.2 });
            if (random.chance(0.3)) f.part('dish', x + bay * 0.36, level + 1.7);
          }
          d.window(f, { x: x + bay * 0.17, y: level + 0.95, width: Math.min(1.7, bay * 0.5), height: 1.25, floor: level, part: 'win-upvc-pair', sill: 'sill', upstairs: true });
        }
      }
    }
    if (kind === 'frame' && b.level < 3) {
      for (let i = 0; i <= bays; i++) {
        const x = Math.min(Math.max(i * bay, 0.2), width - 0.2);
        b.box(f.frame, 'stone', [x - 0.2, x + 0.2], [face === 'front' ? ground : 0, roof], [0, 0.22], 0.35);
      }
      for (let s = 1; s <= storeys; s++) b.box(f.frame, 'stone', [0, width], [ground + (s - 1) * storey - 0.12, ground + (s - 1) * storey + 0.14], [0, 0.16], 0.55);
    }
    if (wear > 0.3 && face === 'front') for (let i = 0; i < 3; i++) f.decal(random.pick(['streaks', 'leak', 'rust-run']), random.between(1, width - 1), roof - 0.35, 0, 1.4);
    f.finish();
  }
  for (const side of ['left', 'right'] as const) {
    const end = d.end(side, 0, top, { slot: 'rear', group });
    for (let s = 1; s < storeys; s++) {
      const level = ground + (s - 1) * storey;
      d.window(end, { x: depth / 2, y: level + 0.9, width: 0.9, height: 1.6, floor: level, part: 'win-steel', kind: 'nets', group });
    }
    end.finish();
  }
  flatRoof(b, { x: [0, width], z: [0, -depth], y: roof, parapet, slot: 'rear' });
  roofClutter(b, random, [0, width], [-1, -depth], roof);
  // The lift housing.
  const [w, h] = [Math.min(5, width * 0.3), 2.6];
  const x = random.between(1.5, width - w - 1.5);
  block(d, [x, x + w], [-depth * 0.35, -depth * 0.35 - Math.min(4.5, depth * 0.4)], roof, h, 'rear');
  b.solidBox([0, -d.drop, -depth], [width, top, 0]);
}

/** A plain box standing on a roof. */
function block(d: Design, [x0, x1]: readonly [number, number], [front, back]: readonly [number, number], y: number, height: number, slot: 'rear' | 'cladding'): void {
  const { b } = d;
  const sides: readonly (readonly [Point, Point, number])[] = [
    [[x0, y, front], [1, 0, 0], x1 - x0],
    [[x1, y, back], [-1, 0, 0], x1 - x0],
    [[x0, y, back], [0, 0, 1], front - back],
    [[x1, y, front], [0, 0, -1], front - back],
  ];
  for (const [at, right, width] of sides) b.quad(wallFrame(at, right), slot, [[0, 0, 0], [width, 0, 0], [width, height, 0], [0, height, 0]], { grime: [0.3, 0.3, 0.6, 0.6] });
  b.polygon(FLAT, 'flat', [[x0, y + height, front], [x1, y + height, front], [x1, y + height, back], [x0, y + height, back]]);
}

/** Glass and panels from the 1990s on: Friars Walk, retail parks and offices. */
export function modernRetail(d: Design): void {
  const { width, depth, random, b, wear } = d;
  const storeys = d.plot.storeys ?? random.weighted([[1, 0.5], [2, 0.35], [3, 0.15]] as const);
  const first = storeys === 1 ? random.between(5.4, 7) : 4.6;
  const roof = first + (storeys - 1) * 3.9;
  const parapet = 0.8;
  const top = roof + parapet;
  const skin = random.pick(['steel-cladding', 'bath-stone', 'red-brick-modern', 'concrete-cast', 'steel-cladding'] as const);
  const colour = random.pick(['#7d858a', '#a9aba6', '#565d63', '#8c8a80']);
  d.note('skin', `${skin} ${colour}`);
  d.set('wall', d.aged(skin === 'steel-cladding' ? surface(skin, colour) : surface(skin), 0.06));
  d.set('rear', d.aged(surface('steel-cladding', '#8a9093'), 0.06));
  d.set('plinth', surface('red-brick-modern'));
  d.set('stone', surface('painted-metal', '#8b9092'));
  d.set('shopfront', surface('painted-metal', random.pick(['#2c3033', '#7f8587', '#a9aca9'])));
  const brand = random.pick(['#20466a', '#7a2622', '#2f5a45', '#b07a2a', '#4a3560', '#2b2e31']);
  d.set('fascia', surface('painted-metal', brand));
  d.note('brand', brand);
  d.note('storeys', storeys);
  d.note('height', Math.round(top * 2));

  const f = d.front(0, top, { group: 'shop' });
  const units = Math.max(1, Math.round(width / 14));
  const unit = width / units;
  for (let u = 0; u < units; u++) {
    const [x0, x1] = [u * unit + 0.7, (u + 1) * unit - 0.7];
    const wide = x1 - x0;
    const head = 3.25;
    const inside = room(random, { x: x0, y: 0, width: wide, height: head }, 0, 'shop', 'shop', [wide + 0.6, 4.2, 9]);
    const panes = Math.max(2, Math.round(wide / 1.7));
    f.open({ x: x0, y: 0, width: wide, height: head, depth: 0.2, reveal: 'stone', streaks: 0, glass: { ...inside, at: [0.3, 0.02] } });
    b.box(f.frame, 'shopfront', [x0, x1], [0, 0.14], [-0.2, -0.05], 0.4);
    const pair = Math.floor(panes / 2);
    for (let i = 0; i <= panes; i++) f.part('mullion-shop', x0 + 0.03 + ((wide - 0.06) * i) / panes, 0, -0.05, { height: head });
    f.part('transom-shop', (x0 + x1) / 2, 2.35, -0.05, { width: wide });
    f.part('transom-shop', (x0 + x1) / 2, head - 0.03, -0.05, { width: wide });
    // Sliding doors in a portal.
    const at = x0 + (wide * (pair + 0.5)) / panes;
    b.box(f.frame, 'fascia', [at - 1.5, at - 1.25], [0, head + 0.25], [0, 0.45], 0.2);
    b.box(f.frame, 'fascia', [at + 1.25, at + 1.5], [0, head + 0.25], [0, 0.45], 0.2);
    b.box(f.frame, 'fascia', [at - 1.25, at + 1.25], [head, head + 0.25], [0, 0.45], 0.2);
    const sign = d.sign(d.plot.trade ?? random.pick(['retail', 'retail', 'fashion', 'shop']), units === 1 ? d.plot.sign : undefined);
    const tall = Math.min(1.7, (wide * 0.7) / sign.aspect);
    const w = tall * sign.aspect;
    const y = head + 0.45;
    const board = Math.min(tall + 0.3, first - y - 0.1 + (storeys === 1 ? 0.5 : 0));
    d.note(`sign ${String(u)}`, sign.id);
    b.box(f.frame, 'fascia', [at - w / 2 - 0.6, at + w / 2 + 0.6], [y, y + board], [0, 0.16], 0.2);
    b.picture(f.frame, 'sign', [at - (board * 0.86 * sign.aspect) / 2, y + board * 0.07, board * 0.86 * sign.aspect, board * 0.86], 0.18, sign.uv, hex('#dcd9ce'), 1.2);
    for (let s = 1; s < storeys; s++) {
      const level = first + (s - 1) * 3.9;
      const count = Math.max(2, Math.round(wide / 2.6));
      for (let i = 0; i < count; i++) {
        const opening = { x: x0 + (wide * i) / count + 0.06, y: level + 0.5, width: wide / count - 0.12, height: 2.7 };
        f.open({ ...opening, reveal: 'stone', glass: room(random, opening, level, random.chance(0.5) ? 'office' : 'shop', 'office', [wide / count + 0.3, 3.5, 8]) });
        f.part('win-office', opening.x + opening.width / 2, opening.y, 0, { width: opening.width, height: 2.7 });
      }
    }
  }
  for (let u = 0; u <= units; u++) {
    const x = Math.min(Math.max(u * unit, 0.3), width - 0.3);
    b.box(f.frame, 'stone', [x - 0.3, x + 0.3], [0, top], [0, 0.18], 0.3);
  }
  if (b.level < 3) b.box(f.frame, 'stone', [0, width], [top - 0.28, top + 0.02], [0, 0.24], 0.3);
  f.finish();
  for (const side of ['left', 'right'] as const) {
    const end = d.end(side, 0, top, { slot: 'wall' });
    b.box(end.frame, 'plinth', [0, depth], [-d.drop, 0.9], [0, 0.03], 0.4);
    end.part('downpipe', depth * 0.5, 0, 0, { height: roof });
    end.finish();
  }
  const back = d.back(0, top);
  for (let x = 3; x + 3 < width; x += 9) {
    back.open({ x, y: 0, width: 3, height: 3.4, depth: 0.2, fill: 'shutter', streaks: 0 });
    b.quad(back.frame, 'shutter', [[x, 0, -0.18], [x + 3, 0, -0.18], [x + 3, 3.4, -0.18], [x, 3.4, -0.18]], { grime: [0.6, 0.6, 0.2, 0.2] });
    back.part('shutter-box', x + 1.5, 3.4, 0, { width: 3.2 });
  }
  if (wear > 0.4 && width > 8) b.decal(back.frame, random.pick(['tag-1', 'tag-3']), width * 0.8, 1.4, 0, 1.4);
  back.part('air-con', 1.4, 2.6);
  back.finish();
  flatRoof(b, { x: [0, width], z: [0, -depth], y: roof, parapet, coping: false });
  roofClutter(b, random, [0, width], [-1, -depth], roof);
  b.solidBox([0, -d.drop, -depth], [width, top, 0]);
}
