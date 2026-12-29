/** The tunnel under Stow Hill: two arched bores between stone walls. `portals.ts` opens the ground for them. */
import { Builder, type P2, places, STILL } from './builder.ts';
import type { Railway, RailPlace } from './line.ts';

/** Half the wall between the bores, and the inner face of the outer walls. */
const PIER = 0.34;
const SIDE = 7.7;
const MIDDLE = (PIER + SIDE) / 2;
const HALF = (SIDE - PIER) / 2;
/** Where the arches begin, and how high they rise. */
const SPRING = 3;
const CROWN = 6.4;
/** Metres from the south edge of the map to the faces of the two walls. */
const MOUTHS = [1104.6, 1362] as const;
/** Half as wide as the walls at the mouths, and how thick they are, to hide the ragged edge of the hole in the ground: see `portals.ts`. */
const FACE = 10.8;
const THICK = 4.6;

/** The faces of the two walls, along the middle. */
export function mouths(railway: Railway): readonly [south: number, north: number] {
  return [railway.map.from + MOUTHS[0], railway.map.from + MOUTHS[1]];
}

/** Height of the arch above the line, at a distance from the middle of a bore. */
export const archAt = (aside: number): number => SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - (aside / HALF) ** 2));

/** `ground` is the height of the hill. */
export function buildTunnel(railway: Railway, ground: (x: number, z: number) => number, detail = true): Builder {
  const builder = new Builder();
  const [south, north] = mouths(railway);
  const spots = places(railway.middle, south, north, detail ? 5 : 10);
  const steps = detail ? 14 : 8;
  /** From the foot of the right wall over the top to that of the left one, or the other way round. */
  const arch = (side: number, turned = false): P2[] => {
    const points: P2[] = [[side * MIDDLE + HALF, -0.3], [side * MIDDLE + HALF, SPRING]];
    for (let i = 1; i < steps; i++) {
      const angle = (i / steps) * Math.PI;
      points.push([side * MIDDLE + Math.cos(angle) * HALF, SPRING + Math.sin(angle) * (CROWN - SPRING)]);
    }
    points.push([side * MIDDLE - HALF, SPRING], [side * MIDDLE - HALF, -0.3]);
    return turned ? points.reverse() : points;
  };
  builder.use('red-brick-old');
  // Seen from inside, so the way round is the other one.
  for (const side of [-1, 1]) builder.sweep(spots, () => arch(side, true), { round: true });
  if (detail) {
    // Dark refuges in the outer walls, for whoever works there.
    for (let s = south + 20; s < north - 10; s += 24) {
      builder.frame = railway.middle.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
      for (const side of [-1, 1]) {
        builder.paint({ colour: '#cfcbbd', rough: 0.95, dirt: 1 }).box([side * (SIDE - 0.015) - 0.015, 0.1, -0.62], [side * (SIDE - 0.015) + 0.015, 2.3, 0.62]);
        builder.paint({ colour: '#0c0b0a', rough: 1, dirt: 0.5 }).box([side * (SIDE - 0.03) - 0.02, 0.1, -0.5], [side * (SIDE - 0.03) + 0.02, 2.15, 0.5]);
      }
    }
    builder.frame = STILL;
  }

  const at = (s: number, n: number): RailPlace & { px: number; pz: number } => {
    const place = railway.middle.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    return { ...place, px: place.x - place.tz * n, pz: place.z + place.tx * n };
  };
  for (const [face, out] of [[south, -1], [north, 1]] as const) {
    // `u` runs to the right for someone who stands outside and looks at the wall.
    const [front, back] = [face, face - out * THICK];
    const wall = (points: readonly P2[], s: number): readonly [number, number, number][] => points.map(([n, y]) => {
      const p = at(s, -out * n);
      return [p.px, p.y + y, p.pz];
    });
    const quad = (points: readonly P2[], s: number, turned = false): void => {
      const corners = wall(points, s);
      const order = turned ? [3, 2, 1, 0] : [0, 1, 2, 3];
      const [a, b, c, d] = order.map((i) => corners[i]) as unknown as [P3, P3, P3, P3];
      builder.quad(a, b, c, d, order.map((i): P2 => [(turned ? -1 : 1) * (points[i]?.[0] ?? 0), points[i]?.[1] ?? 0]) as [P2, P2, P2, P2]);
    };
    type P3 = readonly [number, number, number];
    const top = Math.max(...[-FACE, 0, FACE].map((n) => {
      const p = at(back, n);
      return ground(p.px, p.pz) - p.y;
    }), CROWN + 1.2) + 0.7;
    builder.use('dressed-stone');
    // Around the two arches in upright strips.
    for (const side of [-1, 1]) {
      const half = arch(side).slice(1, -1);
      for (let i = 0; i + 1 < half.length; i++) {
        const [p = [0, 0], q = [0, 0]] = [half[i], half[i + 1]];
        quad([[q[0], q[1]], [p[0], p[1]], [p[0], top], [q[0], top]], front);
      }
    }
    quad([[-PIER, -0.4], [PIER, -0.4], [PIER, top], [-PIER, top]], front);
    for (const side of [-1, 1]) {
      const [a, b] = [side * SIDE, side * FACE].sort((p, q) => p - q) as [number, number];
      quad([[a, -0.4], [b, -0.4], [b, top], [a, top]], front);
    }
    // Above the arches only: the lining is all that anyone inside may meet.
    quad([[-FACE, CROWN + 0.1], [FACE, CROWN + 0.1], [FACE, top], [-FACE, top]], back, true);
    // Its top and ends.
    builder.use('concrete-cast');
    const slab = (n0: number, n1: number, y0: number, y1: number, s0: number, s1: number): void => {
      quad([[n0, y0], [n1, y0], [n1, y1], [n0, y1]], s0);
      quad([[n0, y0], [n1, y0], [n1, y1], [n0, y1]], s1, true);
      const [a, b, c, d] = [...wall([[n0, y1], [n1, y1]], s0), ...wall([[n1, y1], [n0, y1]], s1)] as unknown as [P3, P3, P3, P3];
      builder.quad(a, b, c, d);
      const [e, f, g, h] = [...wall([[n1, y0], [n0, y0]], s0), ...wall([[n0, y0], [n1, y0]], s1)] as unknown as [P3, P3, P3, P3];
      builder.quad(e, f, g, h);
      for (const n of [n0, n1]) {
        const [i, j, k, l] = [...wall([[n, y0], [n, y1]], s0), ...wall([[n, y1], [n, y0]], s1)] as unknown as [P3, P3, P3, P3];
        if (n === n0) builder.quad(i, j, k, l);
        else builder.quad(l, k, j, i);
      }
    };
    slab(-FACE - 0.25, FACE + 0.25, top, top + 0.35, front + out * 0.22, back - out * 0.1);
    slab(-FACE, FACE, top - 1.1, top - 0.8, front + out * 0.16, front - out * 0.2);
    // Rings of stones round the arches, a little in front of the wall.
    builder.use('bath-stone-weathered');
    for (const side of [-1, 1]) {
      const inner = arch(side);
      for (let i = 0; i + 1 < inner.length; i++) {
        const [p = [0, 0], q = [0, 0]] = [inner[i], inner[i + 1]];
        const wide = 0.62;
        const outwards = ([n, y]: P2): P2 => {
          if (y <= SPRING) return [n + Math.sign(n - side * MIDDLE) * (Math.abs(n) < 1 ? PIER : wide), y];
          const [dn, dy] = [n - side * MIDDLE, y - SPRING];
          const size = Math.hypot(dn, dy) || 1;
          return [n + (dn / size) * wide, y + (dy / size) * wide];
        };
        const [po, qo] = [outwards(p), outwards(q)];
        const s = front + out * 0.12;
        quad([q, p, po, qo], s);
        const strip = (a: P2, b: P2): void => {
          const [e, f] = wall([a, b], s) as unknown as [P3, P3];
          const [g, h] = wall([b, a], front - out * 0.05) as unknown as [P3, P3];
          builder.quad(e, f, g, h);
        };
        strip(p, q);
        strip(qo, po);
      }
    }
    // Buttresses at the ends, and between the bores.
    builder.use('dressed-stone');
    for (const n of [-FACE + 0.7, FACE - 0.7]) slab(n - 0.7, n + 0.7, -0.4, top - 1.1, front + out * 0.45, front);
    // Walls that hold the bank beside the cutting. They follow its slope.
    const length = 21;
    for (const side of [-1, 1]) {
      const run = Array.from({ length: 8 }, (_, i) => front + (out * length * i) / 7);
      const cap = run.map((s, i) => {
        const p = at(s, side * (SIDE + 2.6));
        const hill = ground(p.px, p.pz) - p.y;
        return i === 0 ? Math.max(hill + 0.7, top - 1.4) : Math.max(hill + 0.55, 0.55);
      });
      for (let i = 0; i + 1 < run.length; i++) {
        const [s0 = 0, s1 = 0, y0 = 0, y1 = 0] = [run[i], run[i + 1], cap[i], cap[i + 1]];
        const [inner, outer] = [side * (SIDE - 0.02), side * (SIDE + 2.7)];
        const corner = (s: number, n: number, y: number): P3 => {
          const p = at(s, n);
          return [p.px, p.y + y, p.pz];
        };
        // Whether the face runs from left to right as seen from the tracks.
        const right = side * out > 0;
        const [a, b, ya, yb] = right ? [s1, s0, y1, y0] : [s0, s1, y0, y1];
        const u = (s: number): number => (right ? -out : out) * (s - front);
        builder.use('dressed-stone');
        builder.quad(corner(a, inner, -0.4), corner(b, inner, -0.4), corner(b, inner, yb), corner(a, inner, ya), [[u(a), 0], [u(b), 0], [u(b), yb], [u(a), ya]]);
        builder.use('concrete-cast');
        const lip = side * (SIDE - 0.2);
        builder.quad(corner(a, lip, ya - 0.22), corner(b, lip, yb - 0.22), corner(b, lip, yb + 0.1), corner(a, lip, ya + 0.1));
        builder.quad(corner(b, lip, yb + 0.1), corner(a, lip, ya + 0.1), corner(a, outer, ya + 0.1), corner(b, outer, yb + 0.1), [[u(b), 0], [u(a), 0], [u(a), 3], [u(b), 3]]);
        builder.quad(corner(a, outer, ya - 2.5), corner(b, outer, yb - 2.5), corner(b, outer, yb + 0.1), corner(a, outer, ya + 0.1));
        if (i === run.length - 2) {
          const s = run.at(-1) ?? 0;
          const y = cap.at(-1) ?? 0;
          const [p, q] = side * out > 0 ? [outer, lip] : [lip, outer];
          // Its far end.
          if (out < 0) builder.quad(corner(s, p, -0.4), corner(s, q, -0.4), corner(s, q, y + 0.1), corner(s, p, y + 0.1));
          else builder.quad(corner(s, p, -0.4), corner(s, q, -0.4), corner(s, q, y + 0.1), corner(s, p, y + 0.1));
        }
      }
    }
  }
  return builder;
}
