/** What hangs over the tracks: masts, the wires that trains take their power from, and the signals. */
import type { Line, Point } from '../landmarks/transporter/cables.ts';
import { Builder, type Frame } from './builder.ts';
import { beside } from './halts.ts';
import { archAt, mouths } from './tunnel.ts';
import type { Railway, RailPlace } from './line.ts';
import { running } from './track.ts';
import { signUv } from './signs.ts';

/** Heights above the line: the wire that trains touch, the one that carries it, and that where a bridge leaves little room. */
export const CONTACT = 4.78;
const CARRIER = 6.05;
const LOW = 5.25;
const BEAM = 6.75;
const SPAN = 50;

/** Metres from the south edge of the map where roads and footbridges cross above. No mast stands there, and the wires hang low. */
const OVERHEAD = [[662, 682], [990, 1050], [1444, 1472], [3028, 3046], [3142, 3162], [3256, 3274]] as const;
/** Those that leave so little room that they hold the wires themselves. */
const HOLDERS = [672, 3037, 3152, 3264] as const;
/** The two footbridges of the station hold the wires, so no mast stands on a platform. */
const FOOTBRIDGES = [1791, 1822] as const;
const PLATFORMS = [1728, 1880] as const;
/** Masts keep off the bridges, except the one over the river, where they stand on the piers. */
const RIVER = [2047, 2073.2, 2125.6, 2178] as const;

export interface Support {
  readonly along: number;
  /** `none` for what holds the wires without a mast of its own. */
  readonly kind: 'mast' | 'none';
  readonly low: boolean;
}

/** Everything that holds the wires, from south to east. */
export function supportsOf(railway: Railway): Support[] {
  const start = railway.map.from;
  const [south, north] = mouths(railway).map((at) => at - start) as [number, number];
  const blocked: { from: number; to: number }[] = [
    ...railway.bridges.map(({ from, to }) => ({ from: from - start - 6, to: to - start + 6 })),
    ...OVERHEAD.map(([from, to]) => ({ from, to })),
    { from: south - 4, to: north + 4 },
    { from: PLATFORMS[0], to: PLATFORMS[1] },
  ].sort((a, b) => a.from - b.from);
  const stops: Support[] = [];
  const add = (along: number, kind: Support['kind'] = 'mast', low = false): void => { stops.push({ along: start + along, kind, low }); };
  // Between two obstacles the masts stand evenly.
  let from = -1100;
  for (const { from: next, to } of [...blocked, { from: railway.middle.length - start - 30, to: Infinity }]) {
    if (next > from) {
      const parts = Math.max(1, Math.ceil((next - from) / SPAN));
      for (let i = 0; i <= parts; i++) add(from + ((next - from) * i) / parts);
    }
    if (next === south - 4) for (let s = south + 8; s < north; s += 20) add(s, 'none', true);
    for (const at of HOLDERS) if (at > next && at < to) add(at, 'none', true);
    if (next === PLATFORMS[0]) for (const at of FOOTBRIDGES) add(at, 'none', true);
    if (to > RIVER[0] && next < RIVER[0]) for (const at of RIVER) add(at);
    from = Math.max(from, to);
  }
  return stops.sort((a, b) => a.along - b.along).filter(({ along }, i, all) => i === 0 || along - (all[i - 1]?.along ?? 0) > 4);
}

const point = (railway: Railway, along: number, right: number, y: number): Point => {
  const { x, y: level, z, tx, tz } = railway.middle.at(along, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
  return [x - tz * right, level + y, z + tx * right];
};

/** Metres to each side that the wire zigzags, so that it wears the trains evenly. */
const zigzag = (i: number): number => (i % 2 === 0 ? 0.2 : -0.2);

/** The wires between supports `first` and `last`. */
export function wireLines(railway: Railway, supports: readonly Support[], first: number, last: number): Line[] {
  const lines: Line[] = [];
  const add = (from: Point, to: Point, width: number): void => { lines.push({ from, to, width, colour: 'rope' }); };
  for (let i = first; i < last; i++) {
    const [a, b] = [supports[i], supports[i + 1]];
    if (!a || !b) continue;
    const length = b.along - a.along;
    for (const track of running(railway, Math.max(a.along, b.along))) {
      const parts = Math.max(2, Math.ceil(length / 8));
      const carrier = (t: number): number => {
        const [ya, yb] = [a.low ? LOW : CARRIER, b.low ? LOW : CARRIER];
        return Math.max(CONTACT + 0.14, ya + (yb - ya) * t - 4 * t * (1 - t) * Math.min(0.95, (length / SPAN) ** 2 * 0.85));
      };
      const at = (t: number, y: number, aside: number): Point => {
        const along = a.along + length * t;
        return point(railway, along, railway.offset(track, along) + aside, y);
      };
      const aside = (t: number): number => zigzag(i) + (zigzag(i + 1) - zigzag(i)) * t;
      for (let k = 0; k < parts; k++) {
        const [t, u] = [k / parts, (k + 1) / parts];
        add(at(t, CONTACT, aside(t)), at(u, CONTACT, aside(u)), 0.022);
        add(at(t, carrier(t), 0), at(u, carrier(u), 0), 0.026);
        if (k > 0) add(at(t, carrier(t), 0), at(t, CONTACT, aside(t)), 0.012);
      }
    }
    if (a.kind === 'mast' && b.kind === 'mast') {
      // The wire that takes the current back, high on the masts.
      const [left] = railway.edges(a.along);
      const [other] = railway.edges(b.along);
      for (let k = 0; k < 5; k++) {
        const sag = (t: number): number => BEAM + 0.75 - 4 * t * (1 - t) * 0.6;
        const place = (t: number): Point => point(railway, a.along + length * t, left + (other - left) * t - 0.95, sag(t));
        add(place(k / 5), place((k + 1) / 5), 0.024);
      }
    }
  }
  return lines;
}

const STEEL = { colour: '#8d9493', rough: 0.55, metal: 0.55, dirt: 0.45 };
const GLASS = { colour: '#5b3427', rough: 0.25, dirt: 0.2 };

/** An H-shaped post. */
function post(builder: Builder, x: number, low: number, high: number): void {
  builder.box([x - 0.13, low, -0.13], [x - 0.11, high, 0.13], 'd').box([x + 0.11, low, -0.13], [x + 0.13, high, 0.13], 'd').box([x - 0.11, low, -0.012], [x + 0.11, high, 0.012], 'dlr');
}

/** The masts and what holds the wires. */
export function buildMasts(railway: Railway, supports: readonly Support[], from: number, to: number): Builder {
  const builder = new Builder();
  supports.forEach(({ along, kind, low }, i) => {
    if (along < from || along >= to) return;
    const frame = railway.middle.at(along, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    builder.frame = frame;
    const [left, right] = railway.edges(along);
    const tracks = running(railway, along);
    const top = kind === 'mast' ? BEAM : LOW + 0.2;
    if (kind === 'mast') {
      // Behind the platforms, if there are any.
      const out = beside(along - railway.map.from) ? 3.9 : 0.55;
      const [l, r] = [left - out, right + out];
      builder.paint(STEEL);
      post(builder, l, -1.4, BEAM + 1);
      post(builder, r, -1.4, BEAM + 0.35);
      // A light lattice beam from post to post.
      for (const [y, z] of [[BEAM - 0.22, -0.2], [BEAM - 0.22, 0.2], [BEAM + 0.25, -0.2], [BEAM + 0.25, 0.2]] as const) builder.box([l, y - 0.035, z - 0.035], [r, y + 0.035, z + 0.035]);
      const parts = Math.round((r - l) / 1.1);
      for (let k = 0; k < parts; k++) {
        const [a, b] = [l + ((r - l) * k) / parts, l + ((r - l) * (k + 1)) / parts];
        const [y0, y1] = k % 2 === 0 ? [BEAM - 0.22, BEAM + 0.25] : [BEAM + 0.25, BEAM - 0.22];
        for (const z of [-0.2, 0.2]) builder.bar([a, y0, z], [b, y1, z], 0.035);
      }
      builder.bar([l, BEAM + 0.72, 0], [l - 0.42, BEAM + 0.8, 0], 0.05);
      builder.paint(GLASS).bar([l - 0.4, BEAM + 0.8, 0], [l - 0.4, BEAM + 0.76, 0], 0.12, 6);
      builder.paint({ colour: '#9a968b', rough: 0.95, dirt: 0.7 });
      for (const x of [l, r]) builder.box([x - 0.32, -1.5, -0.32], [x + 0.32, 0.22, 0.32], 'd');
      if (i % 3 === 0) {
        builder.paint({ colour: '#ffffff', rough: 0.5, dirt: 0.2 });
        builder.quad([l - 0.2, 1.7, 0.14], [l + 0.4, 1.7, 0.14], [l + 0.4, 1.88, 0.14], [l - 0.2, 1.88, 0.14], signUv('danger'));
        builder.quad([l + 0.4, 1.7, -0.14], [l - 0.2, 1.7, -0.14], [l - 0.2, 1.88, -0.14], [l + 0.4, 1.88, -0.14], signUv('danger'));
      }
    }
    for (const track of tracks) {
      const x = railway.offset(track, along);
      const way = track < 2 ? 1 : -1;
      const wire = x + zigzag(i);
      const carrier = low ? LOW : CARRIER;
      builder.paint(STEEL);
      if (kind === 'mast') builder.bar([x + way * 0.75, top - 0.2, 0], [x + way * 0.75, CONTACT + 0.15, 0], 0.06, 6);
      else {
        // Short irons in the roof of the tunnel, or below a footbridge.
        const roof = Math.min(5.7, archAt(Math.min(3.4, Math.abs(x) - 4)));
        builder.bar([x + way * 0.45, roof, 0], [x + way * 0.45, CONTACT + 0.1, 0], 0.05, 6);
      }
      const side = kind === 'mast' ? 0.75 : 0.45;
      builder.bar([x + way * side, carrier, 0], [x, carrier, 0], 0.035, 4);
      builder.bar([x + way * side, CONTACT + 0.28, 0], [wire, CONTACT + 0.02, 0], 0.03, 4);
      builder.paint(GLASS);
      for (const [y, a, b] of [[carrier, 0.55, 0.25], [CONTACT + 0.2, 0.6, 0.35]] as const) builder.bar([x + way * a * (side / 0.75), y, 0], [x + way * b * (side / 0.75), y - 0.02, 0], 0.11, 6);
    }
  });
  builder.frame = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
  return builder;
}

/** One signal: its track, which way trains pass it, and where it stands. */
export interface Signal {
  readonly track: number;
  readonly along: number;
  /** 1 for trains to the east. */
  readonly way: 1 | -1;
  /** Its post, without the height of the ground. */
  readonly frame: Frame;
  /** The middle of its head above the frame. */
  readonly high: number;
}

/** Metres from the south edge of the map. */
const EASTWARDS = [60, 590, 1040, 1420, 1715, 1886, 2310, 2860, 3300] as const;
const WESTWARDS = [3420, 3000, 2420, 1895, 1722, 1415, 1075, 740, 120] as const;

export function signalsOf(railway: Railway): Signal[] {
  const list: Signal[] = [];
  const place = (track: number, at: number, way: 1 | -1): void => {
    const along = railway.map.from + at;
    if (!running(railway, along).includes(track)) return;
    const spot: RailPlace = railway.middle.at(along, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    // To the left of its track for the driver, as far as there is room; else to the right.
    const centre = railway.offset(track, along);
    const outer = track === 0 || track === 3 || along > railway.merge.to;
    const x = centre + (outer ? (track < 2 ? 2.25 : -2.25) : 0);
    const [tx, tz] = [spot.tx * way, spot.tz * way];
    list.push({ track, along, way, frame: { x: spot.x - spot.tz * x, y: spot.y, z: spot.z + spot.tx * x, tx, tz }, high: outer ? 3.9 : 6.05 });
  };
  for (const at of EASTWARDS) for (const track of [2, 3]) place(track, at, 1);
  for (const at of WESTWARDS) for (const track of [0, 1]) place(track, at, -1);
  return list;
}

/** The post and the head of a signal. Inner tracks have theirs on a bracket from the side. The head looks back at the driver. */
export function buildSignal(railway: Railway, signal: Signal): Builder {
  const builder = new Builder();
  const { frame, high, along, track, way } = signal;
  builder.frame = frame;
  const inner = high > 5;
  builder.paint({ colour: '#a2a5a3', rough: 0.6, metal: 0.4, dirt: 0.4 });
  if (inner) {
    // The post stands at the edge of the ballast, and an arm reaches over the outer track.
    const [left, right] = railway.edges(along);
    const middle = railway.offset(track, along);
    const side = (track < 2 ? right + 0.35 - middle : left - 0.35 - middle) * way;
    builder.bar([side, -1, 0], [side, 7.2, 0], 0.2, 8);
    builder.bar([side, 7.1, 0], [0, 7.1, 0], 0.16);
    builder.bar([side, 5.9, 0], [side * 0.55, 7.1, 0], 0.1);
    builder.bar([0, 7.1, 0], [0, high + 0.5, 0], 0.1);
  } else builder.bar([0, -1, 0], [0, high + 0.5, 0], 0.16, 8);
  builder.paint({ colour: '#17191a', rough: 0.7, dirt: 0.2 });
  builder.box([-0.28, high - 0.75, 0.06], [0.28, high + 0.75, 0.16]);
  for (const y of [-0.5, 0, 0.5]) {
    builder.box([-0.13, high + y + 0.1, 0.16], [0.13, high + y + 0.125, 0.42]);
    for (const x of [-0.13, 0.13]) builder.box([x - 0.01, high + y - 0.02, 0.16], [x + 0.01, high + y + 0.11, 0.38]);
  }
  if (!inner) {
    builder.paint({ colour: '#ffffff', rough: 0.5, dirt: 0.2 });
    builder.quad([-0.2, 2.2, 0.1], [0.2, 2.2, 0.1], [0.2, 2.4, 0.1], [-0.2, 2.4, 0.1], signUv('signal'));
    builder.paint({ colour: '#9da2a1', rough: 0.6, metal: 0.4, dirt: 0.4 });
    for (let y = 0.4; y < high - 0.8; y += 0.32) builder.box([-0.2, y, -0.12], [0.2, y + 0.025, -0.09]);
    for (const x of [-0.2, 0.2]) builder.box([x - 0.015, 0.2, -0.12], [x + 0.015, high - 0.5, -0.09]);
  }
  builder.frame = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
  return builder;
}
