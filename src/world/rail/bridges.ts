/** The railway's own bridges: over the A48, Cardiff Road, Queensway and the river. Those of Maindee are landmarks. */
import { Builder, type P2, places } from './builder.ts';
import type { Railway, RailPlace } from './line.ts';

/** A wall that holds the bank at one end: where its face crosses the middle, and how far that moves for each metre to the right. */
interface Abutment {
  readonly at: number;
  readonly skew: number;
}

export interface Bridge {
  readonly id: string;
  /** Metres from the southern edge of the map. */
  readonly from: Abutment;
  readonly to: Abutment;
  /** Where piers stand. */
  readonly piers: readonly number[];
  readonly paint: string;
  /** Top of its girders above the rails' bed, at the ends of a span and in its middle. */
  readonly high: readonly [end: number, middle: number];
}

/** How deep the deck is. */
const DECK = 1.15;
const GIRDER = 0.42;
/** Bottom of the river piers and of the walls, below the line. */
const DEEP = 16;

export const BRIDGES: readonly Bridge[] = [
  { id: 'docks-way', from: { at: 472, skew: -0.35 }, to: { at: 493.4, skew: -0.35 }, piers: [], paint: '#4d6b73', high: [1.25, 1.25] },
  { id: 'cardiff-road', from: { at: 543.6, skew: 0.95 }, to: { at: 566.6, skew: 0.95 }, piers: [], paint: '#5b3d35', high: [1.25, 1.25] },
  { id: 'queensway', from: { at: 1905.4, skew: 0.3 }, to: { at: 1927, skew: 0.35 }, piers: [], paint: '#33524a', high: [1.25, 1.25] },
  { id: 'river', from: { at: 2047, skew: 0 }, to: { at: 2178, skew: 0 }, piers: [2073.2, 2099.4, 2125.6, 2151.8], paint: '#6f7d80', high: [1.15, 2.5] },
];

/** From the south edge of the map to distances along the middle. */
const reach = (bridge: Bridge, railway: Railway): { from: number; to: number } => {
  const start = railway.map.from;
  const end = (wall: Abutment, side: 1 | -1): number => {
    const [left, right] = railway.edges(start + wall.at);
    return start + wall.at + side * Math.max(side * wall.skew * (left - 1), side * wall.skew * (right + 1)) + side;
  };
  return { from: end(bridge.from, -1), to: end(bridge.to, 1) };
};

/** `detail` adds what is too small to walk into. */
export function buildBridge(railway: Railway, bridge: Bridge, detail = true): Builder {
  const builder = new Builder();
  const start = railway.map.from;
  const { from, to } = reach(bridge, railway);
  const spots = places(railway.middle, from, to, 3);
  const along = (i: number): number => from + ((to - from) * i) / (spots.length - 1);
  const edges = spots.map((_, i) => railway.edges(along(i)));
  const wet = bridge.piers.length > 0;

  // The deck, seen from below.
  builder.paint({ colour: wet ? '#5a5f5c' : '#6a665e', rough: 0.9, dirt: 0.9 });
  builder.sweep(spots, (i): P2[] => {
    const [left, right] = edges[i] ?? [0, 0];
    return [[left - 0.1, -DECK + 0.25], [right + 0.1, -DECK + 0.25]];
  });
  if (detail) {
    for (let s = from + 1; s < to - 0.5; s += 2.2) {
      const place = railway.middle.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
      const [left, right] = railway.edges(s);
      builder.frame = place;
      builder.box([left, -DECK - 0.02, -0.12], [right, -DECK + 0.26, 0.12], 'ulr');
    }
  }

  // The girders at the edges. They rise in the middle of a long span.
  const stops = [from, ...bridge.piers.map((at) => start + at), to];
  const height = (s: number): number => {
    const k = Math.max(1, stops.findIndex((stop) => stop >= s));
    const [a = 0, b = 1] = [stops[k - 1], stops[k]];
    const t = (s - a) / (b - a);
    const [end, middle] = bridge.high;
    return end + (middle - end) * (1 - (2 * t - 1) ** 2) ** 0.8;
  };
  const steel = { colour: bridge.paint, rough: 0.55, metal: 0.15, dirt: 0.75 };
  const girder = (centre: (i: number) => number, low: number, scale: number, lip: number): void => {
    builder.paint(steel);
    builder.sweep(spots, (i): P2[] => {
      const [c, top] = [centre(i), height(along(i)) * scale];
      return [
        [c - lip, low], [c + lip, low], [c + lip, low + 0.09], [c + 0.07, low + 0.09], [c + 0.07, top - 0.08], [c + lip, top - 0.08],
        [c + lip, top], [c - lip, top], [c - lip, top - 0.08], [c - 0.07, top - 0.08], [c - 0.07, low + 0.09], [c - lip, low + 0.09], [c - lip, low],
      ];
    });
    for (const [end, front] of [[0, false], [spots.length - 1, true]] as const) {
      const c = centre(end);
      const top = height(along(end)) * scale;
      const spot = spots[end];
      if (spot) builder.cap(spot, [[c - lip, low], [c + lip, low], [c + lip, top], [c - lip, top]], front);
    }
    if (!detail) return;
    const count = Math.round((to - from) / 1.55);
    for (let k = 0; k <= count; k++) {
      const s = from + 0.1 + ((to - from - 0.2) * k) / count;
      const i = Math.round(((s - from) / (to - from)) * (spots.length - 1));
      builder.frame = railway.middle.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
      const c = centre(i);
      const top = height(s) * scale - 0.08;
      builder.box([c - lip + 0.03, low + 0.09, -0.035], [c + lip - 0.03, top, 0.035], 'ud');
    }
  };
  girder((i) => (edges[i]?.[0] ?? 0) - GIRDER / 2, -DECK, 1, 0.24);
  girder((i) => (edges[i]?.[1] ?? 0) + GIRDER / 2, -DECK, 1, 0.24);

  // Walls that hold the banks, with a stone under the girders.
  builder.frame = STILL_FRAME;
  for (const [wall, side] of [[bridge.from, 1], [bridge.to, -1]] as const) {
    const centre = start + wall.at;
    const [left, right] = railway.edges(centre);
    const [l, r] = [left - 1.1, right + 1.1];
    const spot = (n: number, back: number): RailPlace => railway.middle.at(centre + wall.skew * n - side * back, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    const point = (n: number, back: number, y: number): readonly [number, number, number] => {
      const p = spot(n, back);
      return [p.x - p.tz * n, p.y + y, p.z + p.tx * n];
    };
    const face = (a: number, b: number, back0: number, back1: number, low: number, ya: number, yb: number): void => {
      const length = Math.hypot(b - a, wall.skew * (b - a) + back1 - back0);
      const corners = [point(a, back0, low), point(b, back1, low), point(b, back1, yb), point(a, back0, ya)] as const;
      const u = a;
      const uv = [[u, low + 9], [u + length, low + 9], [u + length, yb + 9], [u, ya + 9]] as const;
      if (side < 0) builder.quad(...corners, uv);
      else builder.quad(corners[1], corners[0], corners[3], corners[2], [uv[1], uv[0], uv[3], uv[2]].map(([p, q]): P2 => [-p, q]) as [P2, P2, P2, P2]);
    };
    const top = -DECK - 0.02;
    const low = wet ? -DEEP : -10;
    builder.use(wet ? 'dressed-stone' : 'blue-brick');
    face(l, r, 0, 0, low, top, top);
    // Its sides reach back into the bank.
    const [backwards, deep] = [9, 0.5];
    for (const [n, out] of [[l, -1], [r, 1]] as const) {
      const [a, b] = [point(n, 0, low), point(n, backwards, low)];
      const [c, d] = [point(n, backwards, -deep), point(n, 0, top + 0.9)];
      const uv = [[0, low + 9], [backwards, low + 9], [backwards, 9 - deep], [0, top + 9.9]] as const;
      if (out * side > 0) builder.quad(b, a, d, c, [uv[1], uv[0], uv[3], uv[2]]);
      else builder.quad(a, b, c, d, [...uv]);
      // Wings that step down with the slope beside it.
      const wide = 5.5;
      if (out < 0) face(n - wide, n, 4, 0.25, low, -5, top + 0.4);
      else face(n, n + wide, 0.25, 4, low, top + 0.4, -5);
    }
    builder.use('concrete-cast');
    const stone = (n0: number, n1: number, y0: number, y1: number, front: number, back: number): void => {
      const corner = (n: number, b: number, y: number): readonly [number, number, number] => point(n, b, y);
      const [a, b] = side < 0 ? [n0, n1] : [n1, n0];
      builder.quad(corner(a, front, y0), corner(b, front, y0), corner(b, front, y1), corner(a, front, y1));
      builder.quad(corner(a, front, y1), corner(b, front, y1), corner(b, back, y1), corner(a, back, y1));
      builder.quad(corner(b, front, y0), corner(a, front, y0), corner(a, back, y0), corner(b, back, y0));
      builder.quad(corner(b, front, y0), corner(b, back, y0), corner(b, back, y1), corner(b, front, y1));
      builder.quad(corner(a, back, y0), corner(a, front, y0), corner(a, front, y1), corner(a, back, y1));
    };
    stone(l - 0.1, r + 0.1, top - 0.45, top, -0.16, 0.6);
    for (const [n0, n1] of [[l - 0.15, l + 0.75], [r - 0.75, r + 0.15]] as const) stone(n0, n1, top, 0.95, 0.1, 1.5);
  }

  // Piers with rounded ends, as wide as the bridge.
  for (const at of bridge.piers) {
    const s = start + at;
    const [left, right] = railway.edges(s);
    builder.frame = railway.middle.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    const ring = (grow: number, thick: number): P2[] => {
      const half = thick / 2;
      const points: P2[] = [];
      for (let i = 0; i <= 6; i++) points.push([right + grow + Math.sin((i / 6) * Math.PI) * half * 1.15, Math.cos((i / 6) * Math.PI) * half]);
      for (let i = 0; i <= 6; i++) points.push([left - grow - Math.sin((i / 6) * Math.PI) * half * 1.15, -Math.cos((i / 6) * Math.PI) * half]);
      return points;
    };
    const drum = (grow: readonly [number, number], thick: readonly [number, number], y0: number, y1: number): void => {
      const [low, high] = [ring(grow[0], thick[0]), ring(grow[1], thick[1])];
      let u = 0;
      low.forEach(([x, z], i) => {
        const j = (i + 1) % low.length;
        const [q = [0, 0], a = [0, 0], b = [0, 0]] = [low[j], high[i], high[j]];
        const next = u + Math.hypot(q[0] - x, q[1] - z);
        builder.quad([q[0], y0, q[1]], [x, y0, z], [a[0], y1, a[1]], [b[0], y1, b[1]], [[-next, y0], [-u, y0], [-u, y1], [-next, y1]]);
        u = next;
      });
    };
    const lid = (grow: number, thick: number, y: number): void => {
      const points = ring(grow, thick);
      for (let i = 1; i + 1 < points.length; i++) {
        const [a = [0, 0], b = [0, 0], c = [0, 0]] = [points[0], points[i], points[i + 1]];
        builder.quad([a[0], y, a[1]], [c[0], y, c[1]], [b[0], y, b[1]], [b[0], y, b[1]], [a, c, b, b]);
      }
    };
    const top = -DECK - 0.35;
    builder.use('dressed-stone');
    drum([1.1, 0.5], [4.6, 3.1], -DEEP, top - 0.7);
    builder.use('concrete-cast');
    drum([0.75, 0.75], [3.6, 3.6], top - 0.7, top - 0.1);
    lid(0.75, 3.6, top - 0.1);
    builder.paint({ colour: '#3a3f42', rough: 0.6, metal: 0.4, dirt: 0.6 });
    for (const n of [left - GIRDER / 2, right + GIRDER / 2]) builder.box([n - 0.4, top - 0.1, -0.6], [n + 0.4, -DECK + 0.02, 0.6], 'd');
  }
  builder.frame = STILL_FRAME;
  return builder;
}

const STILL_FRAME = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
