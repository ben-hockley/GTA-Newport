import { place, wallFrame } from '../builder.ts';
import { hex } from '../colour.ts';
import type { Design } from '../design.ts';
import { type Facade, room } from '../facade.ts';
import { surface } from '../looks.ts';
import { SHOPFRONTS } from '../palettes.ts';
import type { Trade } from '../plot.ts';
import { chooseSign, SIGNS } from '../signs.ts';

export interface ShopfrontOptions {
  /** Left and right ends on the wall. */
  x: readonly [number, number];
  /** Height of the fascia's lower edge. */
  head: number;
  /** Old fronts are timber with pilasters and brackets; new ones are plain, with a lit box sign. */
  old: boolean;
  trade?: Trade | undefined;
  sign?: string | undefined;
}

const TRADES: readonly (readonly [Trade, number])[] = [['food', 26], ['shop', 30], ['service', 20], ['cafe', 10], ['fashion', 8], ['pub', 6]];

/** Fills part of a ground floor with a shop: glass or shutters, a door, and a sign above. */
export function shopfront(d: Design, f: Facade, { x: [x0, x1], head, old, trade: wanted, sign: named }: ShopfrontOptions): void {
  const { random, b, wear } = d;
  const trade = wanted ?? random.weighted(TRADES);
  const [front, fascia, ink] = random.pick(SHOPFRONTS);
  const sign = chooseSign(random, trade, named);
  const bare = random.chance(0.35);
  d.set('shopfront', surface('painted-metal', old ? front : random.pick(['#6c7274', '#33373a', '#aeada6', front])));
  d.set('fascia', surface('painted-metal', fascia));
  d.set('signboard', surface('painted-metal', fascia));
  d.set('awning', surface('painted-metal', random.pick(['#6d2826', '#2c4a3a', '#2f4560', fascia])));
  d.set('shutter', surface('roller-shutter', random.pick(['#7b8082', '#6f7577', '#4b5a63', '#5d4038', '#8d8a80'])));
  d.note('shop', `${sign.id} ${fascia}`);

  const state = random.weighted([['open', 1], ['shutter', wear * 0.55], ['boarded', wear > 0.6 ? wear * 0.3 : 0]] as const);
  d.note('shop state', state);
  const width = x1 - x0;
  const side = old ? 0.26 : 0.12;
  const [a, c] = [x0 + side, x1 - side];
  const doorWidth = Math.min(1.05, (c - a) * 0.4);
  const layout = random.pick(width > 5 ? (['left', 'middle', 'right'] as const) : (['left', 'right'] as const));
  const doorX = layout === 'left' ? a + doorWidth / 2 : layout === 'right' ? c - doorWidth / 2 : (a + c) / 2;
  const inside = [Math.max(width, 3), head + 0.25, 6] as const;
  const kind = trade === 'office' ? 'office' : 'shop';
  const shared = room(random, { x: a, y: 0, width, height: head }, 0, kind, 'shop', inside);
  const riser = old ? 0.55 : random.pick([0.12, 0.4]);

  for (const [from, to] of [[a, doorX - doorWidth / 2], [doorX + doorWidth / 2, c]] as const) {
    const wide = to - from;
    if (wide < 0.35) {
      if (wide > 0.02) f.part('mullion-shop', (from + to) / 2, 0, 0, { height: head });
      continue;
    }
    const middle = (from + to) / 2;
    if (state === 'open') {
      f.open({ x: from, y: 0, width: wide, height: head, reveal: 'shopfront', streaks: 0, glass: { ...shared, at: [from - x0, 0.02] } });
      if (old) f.part('stallriser', middle, 0, 0, { width: wide });
      else b.box(f.frame, 'shopfront', [from, to], [0, riser], [-0.16, -0.03], 0.4);
      const panes = Math.max(1, Math.round(wide / (old ? 1.25 : 2.1)));
      for (let i = 0; i <= panes; i++) f.part('mullion-shop', from + 0.03 + ((wide - 0.06) * i) / panes, riser, 0, { height: head - riser });
      if (old) f.part('transom-shop', middle, head - 0.55, 0, { width: wide });
      f.part('transom-shop', middle, head - 0.03, 0, { width: wide });
      if (random.chance(0.45)) {
        const notice = SIGNS.get(random.pick(trade === 'cafe' || trade === 'food' ? ['menu', 'open'] : trade === 'fashion' ? ['sale', 'sale', 'open'] : ['open', 'sale']));
        if (notice) b.picture(f.frame, 'sign', [from + random.between(0.12, Math.max(0.13, wide - 0.7)), riser + random.between(0.35, 0.8), 0.42, 0.57], -0.14, notice.uv);
      }
    } else {
      const slot = state === 'shutter' ? 'shutter' : 'boards';
      f.open({ x: from, y: 0, width: wide, height: head, depth: 0.05, streaks: 0, fill: slot });
      b.quad(f.frame, slot, [[from, 0, -0.04], [to, 0, -0.04], [to, head, -0.04], [from, head, -0.04]], { grime: [0.7, 0.7, 0.2, 0.2], shade: [0.9, 0.9, 0.7, 0.7] });
      if (random.chance(0.35 + wear * 0.5)) b.decal(f.frame, random.pick(['tag-1', 'tag-2', 'tag-3', 'tag-4']), middle, 1.35, -0.04, Math.min(1.1, wide / 2));
      if (state === 'boarded') for (const name of ['poster-1', 'poster-2', 'poster-3', 'poster-4'] as const) if (random.chance(0.5)) b.decal(f.frame, name, from + 0.4 + random.next() * Math.max(0, wide - 0.8), 1.6 + random.between(-0.25, 0.25), -0.038, 1);
    }
  }
  const doorSlot = state === 'open' ? undefined : state === 'shutter' ? 'shutter' : 'boards';
  f.open({ x: doorX - doorWidth / 2, y: 0, width: doorWidth, height: head, depth: doorSlot ? 0.08 : 0.19, reveal: 'shopfront', streaks: 0, ...(doorSlot ? { fill: doorSlot } : { glass: { ...shared, at: [doorX - doorWidth / 2 - x0, 0.02] } }) });
  if (doorSlot) {
    const [l, r] = [doorX - doorWidth / 2, doorX + doorWidth / 2];
    b.quad(f.frame, doorSlot, [[l, 0, -0.07], [r, 0, -0.07], [r, head, -0.07], [l, head, -0.07]], { grime: [0.7, 0.7, 0.2, 0.2] });
  } else {
    f.part('door-shop', doorX, 0, 0, { width: doorWidth, height: head });
  }

  // The sign. Lettering stands just off its board.
  const tall = old ? 0.62 : random.pick([0.62, 0.8]);
  const out = old ? 0.09 : 0.2;
  b.box(f.frame, 'fascia', [x0 + (old ? 0.12 : 0), x1 - (old ? 0.12 : 0)], [head, head + tall], [0, out], wear * 0.4);
  const lettering = Math.min(tall * 0.86, (width - 0.8) / sign.aspect);
  const colour = !old && bare ? '#d9d6ca' : ink;
  const w = lettering * sign.aspect;
  const sx = random.chance(0.75) ? (x0 + x1) / 2 - w / 2 : x0 + 0.35;
  const lit = !old && state === 'open';
  b.picture(f.frame, 'sign', [sx, head + (tall - lettering) / 2, w, lettering], out + 0.012, sign.uv, hex(colour), lit ? 1 : 0.25);
  if (old) {
    for (const at of [x0 + 0.13, x1 - 0.13]) {
      f.part('pilaster-shop', at, 0, 0, { height: head });
      f.part('console', at, head, 0);
    }
    f.part('shop-cornice', (x0 + x1) / 2, head + tall, 0, { width: width + 0.1 });
    if (random.chance(0.35)) for (const share of [0.25, 0.5, 0.75]) f.part('lamp', x0 + width * share, head + tall + 0.16, 0.05);
  }
  if (state === 'shutter' || random.chance(0.4)) f.part('shutter-box', (a + c) / 2, head - 0.24, -0.02, { width: c - a });
  if (state === 'open' && old && random.chance(trade === 'food' || trade === 'cafe' ? 0.4 : 0.12)) {
    f.part('awning', (a + c) / 2, head - 0.6, 0.02, { width: c - a - 0.1 });
    d.note('awning', 1);
  }
  if (trade === 'pub' || random.chance(0.18)) {
    const at = random.chance(0.5) ? x0 + 0.35 : x1 - 0.35;
    const y = head + tall + 0.75;
    f.part('bracket-sign', at, y, 0);
    const right = place(f.frame, at, y, 0);
    const { out: o } = f.frame;
    for (const s of [1, -1]) {
      const board = wallFrame(right, [o[0] * s, 0, o[2] * s]);
      const h = 0.66 / sign.aspect;
      b.picture(board, 'sign', [s > 0 ? 0.2 : -0.86, 0.38 - h / 2, 0.66, h], 0.028, sign.uv, hex(ink), 0.2);
    }
  }
}
