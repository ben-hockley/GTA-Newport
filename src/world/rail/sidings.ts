/** The two sidings beside the line in the east, with buffers at their ends and wagons that wait there. */
import { Builder, type Frame, type P2, places } from './builder.ts';
import { type Path, RAIL_TOP, type Railway, type RailPlace, smooth } from './line.ts';
import { SLEEPERS } from './sizes.ts';
import { BED } from './track.ts';

/** Metres from the south edge of the map: where they leave the line, and where they end. */
const FROM = 3296;
const TO = 3515;
const CURVE = 75;
/** Metres to the right of the middle, and the track that each one leaves. */
export const SIDINGS = [{ right: 9.6, leaves: 1.7 }, { right: 13.6, leaves: 9.6 }] as const;

const start = (i: number): number => FROM + i * 28;

/** How far to the right of the middle a siding is. */
export function sidingAt(railway: Railway, siding: number, along: number): number {
  const { right, leaves } = SIDINGS[siding] ?? SIDINGS[0];
  const from = railway.map.from + start(siding);
  return leaves + (right - leaves) * smooth(from, from + (siding === 0 ? CURVE : 55), along);
}

export const sidingEnd = (railway: Railway): number => railway.map.from + TO;

export function sidingSleepers(railway: Railway, from: number, to: number): Frame[] {
  const frames: Frame[] = [];
  const spot: RailPlace = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
  for (let i = Math.ceil(from / SLEEPERS - 0.5); (i + 0.5) * SLEEPERS < to; i++) {
    const along = (i + 0.5) * SLEEPERS;
    railway.middle.at(along, spot);
    SIDINGS.forEach(({ leaves }, siding) => {
      const right = sidingAt(railway, siding, along);
      if (along < railway.map.from + start(siding) || along > railway.map.from + TO || right - leaves < 0.2) return;
      frames.push({ x: spot.x - spot.tz * right, y: spot.y, z: spot.z + spot.tx * right, tx: spot.tx, tz: spot.tz });
    });
  }
  return frames;
}

/** `solid` leaves only what one can walk into. */
export function buildSidings(railway: Railway, solid = false): Builder {
  const builder = new Builder();
  const from = railway.map.from + FROM;
  const to = railway.map.from + TO;
  const middle: Path = railway.middle;
  const spots = places(middle, from, to + 4, 4);
  const along = (i: number): number => from + ((to + 4 - from) * i) / (spots.length - 1);
  // One bed for both.
  builder.use('bed');
  const point = (i: number, right: number, y: number): readonly [number, number, number] => {
    const { x, y: level, z, tx, tz } = spots[i] as RailPlace;
    return [x - tz * right, level + y, z + tx * right];
  };
  for (let i = 0; i + 1 < spots.length; i++) {
    const [a, b] = [along(i), along(i + 1)];
    const [a0, b0, a1, b1] = [sidingAt(railway, 0, a), sidingAt(railway, 0, b), sidingAt(railway, 1, a), sidingAt(railway, 1, b)];
    const first = railway.edges(a)[1] - 0.02;
    const y = solid ? BED + 0.03 : BED;
    const strip = (l0: number, r0: number, l1: number, r1: number, c0: number, c1: number, y0 = y, y1 = y): void => {
      if (r0 - l0 < 0.01 && r1 - l1 < 0.01) return;
      builder.quad(point(i, l0, y0), point(i, r0, y1), point(i + 1, r1, y1), point(i + 1, l1, y0), [[a, l0 - c0], [a, r0 - c0], [b, r1 - c1], [b, l1 - c1]]);
    };
    const [m0, m1] = [Math.max((a0 + a1) / 2, first), Math.max((b0 + b1) / 2, first)];
    const [r0, r1] = [Math.max(a1 + 2.3, first), Math.max(b1 + 2.3, first)];
    strip(first, m0, first, m1, a0, b0);
    strip(m0, r0, m1, r1, a1, b1);
    strip(r0, r0 + 0.6, r1, r1 + 0.6, a1 - 9, b1 - 9, y, -0.25);
  }
  SIDINGS.forEach((_, siding) => {
    const run = places(middle, railway.map.from + start(siding) + 14, to, 4);
    const length = to - railway.map.from - start(siding) - 14;
    const right = (i: number): number => sidingAt(railway, siding, railway.map.from + start(siding) + 14 + (length * i) / (run.length - 1));
    if (!solid) {
      for (const side of [-0.7525, 0.7525]) {
        builder.paint({ colour: '#6b4128', rough: 0.85, metal: 0.2, dirt: 0.5 });
        builder.sweep(run, (i): P2[] => [[right(i) + side + 0.034, BED - 0.02], [right(i) + side + 0.034, RAIL_TOP], [right(i) + side - 0.034, RAIL_TOP], [right(i) + side - 0.034, BED - 0.02]]);
      }
    }
    // Buffers.
    const stop = middle.at(to, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    const x = sidingAt(railway, siding, to);
    builder.frame = { ...stop, x: stop.x - stop.tz * x, z: stop.z + stop.tx * x };
    if (solid) builder.box([-1.35, 0, -0.5], [1.35, 1.5, 0.3], 'd');
    else {
      builder.paint({ colour: '#a8291c', rough: 0.6, dirt: 0.6 });
      builder.box([-1.35, 0.95, -0.1], [1.35, 1.35, 0.12]);
      builder.paint({ colour: '#3b3a37', rough: 0.7, metal: 0.4, dirt: 0.7 });
      for (const side of [-0.75, 0.75]) {
        builder.bar([side, 0.1, 0], [side, 1.3, 0], 0.14).bar([side, 0.2, -1.9], [side, 1.15, -0.1], 0.13).bar([side, 1.15, 0.1], [side, 1.15, 0.42], 0.16, 8);
        builder.bar([side, 1.15, 0.42], [side, 1.15, 0.47], 0.42, 10);
      }
      builder.paint({ colour: '#ff3a22', glow: 2.4, lit: 'night' }).box([-0.09, 1.38, -0.05], [0.09, 1.58, 0.13]);
    }
    builder.frame = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
  });
  return builder;
}
