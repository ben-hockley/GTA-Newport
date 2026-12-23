import { type Point, wallFrame } from '../builder.ts';
import { hex } from '../colour.ts';
import type { Design } from '../design.ts';
import { surface } from '../looks.ts';
import { flatRoof, FLAT, hippedRoof } from '../roof.ts';

/** Banks, halls, libraries and offices in Bath stone. */
export function civicStone(d: Design): void {
  const { width, depth, random, b } = d;
  const storeys = Math.max(2, d.plot.storeys ?? random.weighted([[2, 0.6], [3, 0.4]] as const));
  const ground = 4.6;
  const upper = 4.1;
  const roof = ground + (storeys - 1) * upper + 0.3;
  const parapet = 1.15;
  const stone = random.pick(['bath-stone', 'bath-stone', 'bath-stone-weathered'] as const);
  d.note('stone', stone);
  const wall = d.aged(surface(stone));
  d.set('wall', wall);
  d.set('rear', d.aged(surface(random.chance(0.6) ? 'red-brick-old' : 'yellow-brick')));
  d.set('stone', d.aged(surface('bath-stone'), 0.08));
  d.set('plinth', d.aged(surface('bath-stone-rough')));
  const frame = random.pick(['#c6c4bb', '#3a3431', '#2c3a34']);
  d.set('frame', surface('painted-metal', frame));
  d.note('frame', frame);
  d.set('planks', surface('timber-painted', random.pick(['#4a2f22', '#24382f', '#22314a'])));
  d.set('door', surface('painted-metal', random.pick(['#4a2f22', '#24382f', '#22314a'])));

  const bays = Math.max(3, Math.round(width / 3.2) | 1);
  const bay = width / bays;
  const middle = Math.floor(bays / 2);
  const portico = width > 13 && random.chance(0.6);
  const order = random.chance(0.6);
  const round = random.chance(0.55);
  d.note('portico', String(portico));
  d.note('round', String(round));
  d.note('order', String(order));
  d.note('storeys', storeys);
  const floor = portico ? 0.9 : 0.45;

  // A rusticated ground floor, whose courses stand out as bands.
  const low = d.front(0, ground, { slot: 'wall' });
  if (b.level < 2) {
    for (let y = 0.95; y + 0.42 < ground - 0.3; y += 0.46) {
      for (let i = 0; i < bays; i++) {
        const half = i === middle ? 0.95 : 0.85;
        const x = (i + 0.5) * bay;
        const clear = y > floor + 3.4;
        if (clear) {
          b.box(low.frame, 'wall', [i * bay, (i + 1) * bay], [y, y + 0.41], [0, 0.05], 0.25);
          continue;
        }
        b.box(low.frame, 'wall', [i * bay, x - half], [y, y + 0.41], [0, 0.05], 0.25);
        b.box(low.frame, 'wall', [x + half, (i + 1) * bay], [y, y + 0.41], [0, 0.05], 0.25);
      }
    }
    const doorway = (middle + 0.5) * bay;
    b.box(low.frame, 'plinth', [0, doorway - 0.95], [-d.drop, 0.85], [0, 0.12], 0.6);
    b.box(low.frame, 'plinth', [doorway + 0.95, width], [-d.drop, 0.85], [0, 0.12], 0.6);
  }
  for (let i = 0; i < bays; i++) {
    const x = (i + 0.5) * bay;
    if (i === middle) {
      d.door(low, { x, y: floor, part: 'door-half-glass', width: 1.5, height: 3.0, glazed: true, step: false });
      if (!portico) low.part('architrave', x, floor, 0, { width: 1.5, height: 3.0 });
      continue;
    }
    const height = 1.9;
    d.window(low, { x, y: floor + 0.75, width: 1.2, height, floor, part: 'win-sash-two', sill: 'sill', head: round ? 'head-round' : 'lintel-wedge', kind: random.chance(0.4) ? 'slats' : 'office', group: 'office' });
    if (round && b.level < 2) {
      // Glass in the half-round light.
      const n = 8;
      const arch = Array.from({ length: n + 1 }, (_, k): Point => [x + 0.6 * Math.cos((Math.PI * k) / n), floor + 0.75 + height + 0.5 * Math.sin((Math.PI * k) / n), 0.004]);
      b.polygon(low.frame, 'glazing', arch);
    }
  }
  low.part('string', width / 2, ground - 0.12, 0.02, { width });
  low.finish();
  b.box(low.frame, 'stone', [0, width], [ground, ground + 0.3], [0, 0.1], 0.35);

  const high = d.front(ground, roof + parapet, { raised: true, group: 'office' });
  for (let s = 1; s < storeys; s++) {
    const level = ground + (s - 1) * upper + 0.3;
    for (let i = 0; i < bays; i++) {
      const head = s > 1 ? 'architrave' : i % 2 === 0 ? 'pediment' : 'pediment-round';
      d.window(high, { x: (i + 0.5) * bay, y: level + 0.8, width: 1.25, height: s > 1 ? 1.8 : 2.15, floor: level, part: 'win-sash-many', sill: 'sill', head, kind: random.chance(0.4) ? 'slats' : 'office', group: 'office' });
    }
  }
  const tall = roof - ground - 0.75;
  if (order) {
    for (let i = 0; i <= bays; i++) high.part('pilaster', Math.min(Math.max(i * bay, 0.34), width - 0.34), ground + 0.3, 0, { height: tall });
  } else {
    for (let y = ground + 0.32, i = 0; y < roof - 0.8; y += 0.29, i++) {
      const w = i % 2 === 0 ? 0.6 : 0.4;
      high.part('quoin', w / 2, y, 0, { width: w });
      high.part('quoin', width - w / 2, y, 0, { width: w });
    }
  }
  if (b.level < 3) b.box(high.frame, 'stone', [0, width], [roof - 0.45, roof - 0.15], [0, order ? 0.2 : 0.06], 0.3);
  high.part('cornice', width / 2, roof - 0.15, order ? 0.16 : 0, { width: width + (order ? 0.3 : 0) });
  for (let x = 0.25; x < width; x += 0.5) high.part('modillion', x, roof - 0.03, order ? 0.2 : 0.05);
  const name = d.sign('civic', d.plot.sign);
  d.note('name', name.id);
  high.finish();

  // Balusters would need holes in the parapet, so they stand on its front as a blind arcade.
  if (b.level < 2) {
    for (let x = 0.3; x < width - 0.2; x += 0.24) {
      if (Math.abs((x / bay) % 1) < 0.12) continue;
      b.part(high.frame, 'baluster', x, roof + 0.42, 0.02);
    }
    for (let i = 0; i <= bays; i++) {
      const x = Math.min(Math.max(i * bay, 0.3), width - 0.3);
      b.box(high.frame, 'stone', [x - 0.3, x + 0.3], [roof + 0.38, roof + parapet], [0, 0.12], 0.3);
      if (i % bays === 0) b.part(wallFrame([x, roof + parapet + 0.08, -0.1], [1, 0, 0]), 'urn', 0, 0);
    }
  }
  flatRoof(b, { x: [0, width], z: [0, -depth], y: roof, parapet });
  hippedRoof(b, { x: [1.5, width - 1.5], z: [-1.8, -depth + 1.5], eaves: roof + 0.35, rise: 1.9, over: 0.2, gutters: false });

  const x = (middle + 0.5) * bay;
  if (portico) {
    const wide = Math.min(bay * 3 - 0.6, width * 0.6);
    const [l, r, out] = [x - wide / 2, x + wide / 2, 2.6];
    const columnTop = ground + 0.1;
    b.box(low.frame, 'stone', [l, r], [-d.drop, floor], [0, out], 0.3);
    for (let i = 0; i < 4; i++) {
      const at = l + 0.5 + ((wide - 1) * i) / 3;
      b.part(wallFrame([at, floor, out - 0.45], [1, 0, 0]), 'column', 0, 0, 0, { height: columnTop - floor });
      if (b.level > 1) b.box(low.frame, 'stone', [at - 0.28, at + 0.28], [floor, columnTop], [out - 0.75, out - 0.15]);
    }
    b.box(low.frame, 'stone', [l, r], [columnTop, columnTop + 0.95], [0, out], 0.35);
    // Carries the entablature up to the edges of the roof.
    b.box(low.frame, 'stone', [l, r], [columnTop + 0.95, columnTop + 1.32], [0, out - 0.12], 0.2);
    const lettering = Math.min(0.62, (wide - 0.6) / name.aspect);
    b.picture(low.frame, 'sign', [x - (lettering * name.aspect) / 2, columnTop + 0.42 - lettering / 2, lettering * name.aspect, lettering], out + 0.006, name.uv, hex('#3a3428'));
    b.part(wallFrame([x, columnTop + 0.9, out], [1, 0, 0]), 'cornice-small', 0, 0, 0, { width: wide + 0.3 });
    // The pediment.
    const [y, rise] = [columnTop + 1.14, wide * 0.16];
    b.polygon(FLAT, 'stone', [[l, y, out - 0.1], [r, y, out - 0.1], [x, y + rise, out - 0.1]], { shade: [0.7, 0.7, 0.8] });
    for (const s of [-1, 1]) {
      const [a, c] = s < 0 ? [l - 0.2, x] : [x, r + 0.2];
      const h = (at: number): number => y + rise * (1 - Math.abs(at - x) / (wide / 2));
      b.polygon(FLAT, 'stone', [[a, h(a) - 0.05, out + 0.14], [c, h(c) - 0.05, out + 0.14], [c, h(c) + 0.2, out + 0.14], [a, h(a) + 0.2, out + 0.14]]);
      b.polygon(FLAT, 'lead', [[a, h(a) + 0.2, out + 0.14], [c, h(c) + 0.2, out + 0.14], [c, h(c) + 0.2, -0.05], [a, h(a) + 0.2, -0.05]]);
      // Its underside, and the edge along the eaves.
      b.polygon(FLAT, 'stone', [[a, h(a) + 0.12, -0.05], [c, h(c) + 0.12, -0.05], [c, h(c) + 0.12, out + 0.14], [a, h(a) + 0.12, out + 0.14]], { shade: [0.5, 0.5, 0.5, 0.5] });
      const [edge, y1] = [s < 0 ? a : c, h(s < 0 ? a : c)];
      const side: Point[] = [[edge, y1 - 0.05, -0.05], [edge, y1 - 0.05, out + 0.14], [edge, y1 + 0.2, out + 0.14], [edge, y1 + 0.2, -0.05]];
      b.polygon(FLAT, 'stone', s < 0 ? side : side.toReversed());
    }
    const steps = 5;
    for (let i = 0; i < steps && b.level < 3; i++) b.box(low.frame, 'stone', [l + 0.2, r - 0.2], [i === 0 ? -d.drop : 0, floor - (floor * (i + 0.0)) / steps - floor / steps], [out, out + 0.32 * (i + 1)], 0.35);
    b.solidBox([l, -d.drop, 0], [r, floor, out]);
    b.solidBox([l, columnTop, 0], [r, columnTop + 1.2 + rise * 0.5, out]);
    for (let i = 0; i < 4; i++) {
      const at = l + 0.5 + ((wide - 1) * i) / 3;
      b.solidBox([at - 0.3, floor, out - 0.75], [at + 0.3, columnTop, out - 0.15]);
    }
  } else {
    const lettering = Math.min(0.55, (width - 2) / name.aspect);
    b.picture(low.frame, 'sign', [x - (lettering * name.aspect) / 2, roof - 0.3 - lettering / 2, lettering * name.aspect, lettering], order ? 0.206 : 0.066, name.uv, hex('#3a3428'));
    for (let i = 0; i < 3; i++) b.box(low.frame, 'stone', [x - 1.3 - i * 0.1, x + 1.3 + i * 0.1], [-d.drop, floor - (floor * (i + 0)) / 3], [0, 0.35 * (i + 1)], 0.35);
  }

  for (const side of ['left', 'right'] as const) {
    const end = d.end(side, 0, roof + parapet, { slot: 'rear', group: 'office' });
    const joined = side === 'left' ? d.plot.joinedLeft : d.plot.joinedRight;
    const n = Math.max(2, Math.round(depth / 3.8));
    if (!joined) {
      for (let s = 0; s < storeys; s++) {
        const level = s === 0 ? floor : ground + (s - 1) * upper + 0.3;
        for (let i = 0; i < n; i++) d.window(end, { x: ((i + 0.5) * depth) / n, y: level + 0.9, width: 1.2, height: 2.0, floor: level, part: 'win-sash-two', sill: 'sill', head: 'lintel-wedge', kind: 'office', group: 'office' });
      }
      end.part('downpipe', 0.4, 0, 0, { height: roof });
    }
    end.finish();
  }
  const back = d.back(0, roof + parapet, { group: 'office' });
  for (let s = 1; s < storeys; s++) for (let i = 0; i < bays; i++) d.window(back, { x: (i + 0.5) * bay, y: ground + (s - 1) * upper + 1.1, width: 1.1, height: 1.9, floor: ground + (s - 1) * upper + 0.3, part: 'win-sash', sill: 'sill', kind: 'office', group: 'office' });
  back.finish();
  b.solidBox([0, -d.drop, -depth], [width, roof + parapet, 0]);
}
