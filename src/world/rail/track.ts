/** Ballast, rails and sleepers. Heights are above the railway's own line, which is where the ground under the ballast is. */
import { Builder, type Frame, type P2, places } from './builder.ts';
import { SLEEPERS } from './sizes.ts';
import { RAIL_TOP, type Railway, type RailPlace } from './line.ts';

/** Top of the ballast. */
export const BED = 0.13;
const HALF_GAUGE = 0.7525;
/** Two tracks closer than this share one bed. */
const SHARED = 4.75;
/** Metres along the platforms' own line that the station's models bring their own ballast for, before and after the platforms. */
const STATION_BALLAST = [30, 22] as const;

/** Tracks 0 and 3 end where they join their neighbours. */
export const lastOf = (railway: Railway, track: number): number => (track === 0 || track === 3 ? railway.merge.to : Infinity);
export const running = (railway: Railway, along: number): number[] => [0, 1, 2, 3].filter((track) => along <= lastOf(railway, track));

/** Where the ballast lies across the line: from the right end to the left one. */
function beds(railway: Railway, along: number): { track: number; centre: number; right: number; left: number }[] {
  const all = along >= railway.merge.to ? [1, 2] : [0, 1, 2, 3];
  const [low, high] = railway.edges(along);
  return all.map((track, i) => {
    const centre = railway.offset(track, along);
    const before = all[i - 1];
    const after = all[i + 1];
    const between = (other: number): number => (railway.offset(other, along) + centre) / 2;
    return {
      track,
      centre,
      right: before === undefined ? high : Math.min(centre + SHARED / 2, between(before)),
      left: after === undefined ? low : Math.max(centre - SHARED / 2, between(after)),
    };
  });
}

/** Ballast and rails of one part of the line. */
export function buildTrack(railway: Railway, from: number, to: number): Builder {
  const { middle } = railway;
  const builder = new Builder();
  const spots = places(middle, from, to, 4);
  const at = spots.map((_, i) => from + ((to - from) * i) / (spots.length - 1));
  builder.use('bed');
  const rows = at.map((along) => beds(railway, along));
  const point = (i: number, right: number, y: number): readonly [number, number, number] => {
    const { x, z, tx, tz, y: level } = spots[i] as RailPlace;
    return [x - tz * right, level + y, z + tx * right];
  };
  for (let i = 0; i + 1 < spots.length; i++) {
    const [a = 0, b = 0] = [at[i], at[i + 1]];
    const [near = [], far = []] = [rows[i], rows[i + 1]];
    const flat = (r0: number, l0: number, r1: number, l1: number, y0: readonly [number, number], y1 = y0, aside?: readonly [number, number, number, number]): void => {
      const [p, q, r, s] = aside ?? [9, 9, 9, 9];
      builder.quad(point(i, l0, y0[1]), point(i, r0, y0[0]), point(i + 1, r1, y1[0]), point(i + 1, l1, y1[1]), [[a, q], [a, p], [b, r], [b, s]]);
    };
    near.forEach((strip, k) => {
      const other = far.find(({ track }) => track === strip.track);
      if (!other) return;
      flat(strip.right, strip.left, other.right, other.left, [BED, BED], [BED, BED], [strip.right - strip.centre, strip.left - strip.centre, other.right - other.centre, other.left - other.centre]);
      const next = near[k + 1];
      const beyond = far.find(({ track }) => track === next?.track);
      // The gap that opens towards the island platform.
      const { from: start, to: end } = railway.platforms;
      const station = b > start - STATION_BALLAST[0] && a < end + STATION_BALLAST[1];
      if (next && beyond && (strip.left - next.right > 0.02 || other.left - beyond.right > 0.02) && !station) flat(strip.left, next.right, other.left, beyond.right, [BED - 0.01, BED - 0.01]);
    });
    if (railway.support((a + b) / 2) !== 'ground') continue;
    const [[l0, r0], [l1, r1]] = [railway.edges(a), railway.edges(b)];
    for (const [d0, y0, d1, y1] of [[0, BED, 0.55, -0.2], [0.55, -0.2, 3.4, -2]] as const) {
      flat(r0 + d1, r0 + d0, r1 + d1, r1 + d0, [y1, y0]);
      flat(l0 - d0, l0 - d1, l1 - d0, l1 - d1, [y0, y1]);
    }
  }
  for (const track of [0, 1, 2, 3]) {
    let end = to;
    const last = lastOf(railway, track);
    // Its rails end as thin tongues against those of the track that it joins.
    const beside = track === 0 ? 1 : 2;
    if (last < Infinity) while (end > from && (end > last || Math.abs(railway.offset(track, end) - railway.offset(beside, end)) < 0.09)) end -= 2;
    if (end <= from) continue;
    const run = places(middle, from, end, 4);
    const offsets = run.map((_, i) => railway.offset(track, from + ((end - from) * i) / (run.length - 1)));
    for (const side of [-HALF_GAUGE, HALF_GAUGE]) {
      const centre = (i: number): number => (offsets[i] ?? 0) + side;
      builder.paint({ colour: '#5d3a26', rough: 0.85, metal: 0.2, dirt: 0.5 });
      builder.sweep(run, (i): P2[] => [[centre(i) + 0.034, BED - 0.02], [centre(i) + 0.034, RAIL_TOP]]);
      builder.sweep(run, (i): P2[] => [[centre(i) - 0.034, RAIL_TOP], [centre(i) - 0.034, BED - 0.02]]);
      builder.paint({ colour: '#b9b6b0', rough: 0.24, metal: 0.95, dirt: 0 });
      builder.sweep(run, (i): P2[] => [[centre(i) + 0.034, RAIL_TOP], [centre(i) - 0.034, RAIL_TOP]]);
    }
  }
  return builder;
}

/** One concrete sleeper with the clips that hold the rails. */
export function sleeper(): Builder {
  const builder = new Builder();
  builder.paint({ colour: '#8d887c', rough: 0.92, dirt: 0.75 });
  builder.box([-1.25, BED - 0.1, -0.125], [1.25, BED + 0.035, 0.125], 'd');
  for (const side of [-1, 1]) builder.box([side * HALF_GAUGE - 0.23, BED + 0.03, -0.115], [side * HALF_GAUGE + 0.23, BED + 0.06, 0.115], 'd');
  builder.paint({ colour: '#4a3a2e', rough: 0.8, metal: 0.3, dirt: 0.5 });
  for (const side of [-1, 1]) for (const edge of [-0.1, 0.1]) builder.box([side * HALF_GAUGE + edge - 0.055, BED + 0.05, -0.06], [side * HALF_GAUGE + edge + 0.055, BED + 0.1, 0.06], 'd');
  return builder;
}

/** Where the sleepers lie. Those of tracks that join lie in one row, and look like one long timber. */
export function sleeperFrames(railway: Railway, from: number, to: number): Frame[] {
  const frames: Frame[] = [];
  const spot: RailPlace = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
  for (let i = Math.ceil(from / SLEEPERS - 0.5); (i + 0.5) * SLEEPERS < to; i++) {
    const along = (i + 0.5) * SLEEPERS;
    railway.middle.at(along, spot);
    for (const track of running(railway, along)) {
      const right = railway.offset(track, along);
      const beside = track === 0 ? 1 : track === 3 ? 2 : track;
      if (beside !== track && Math.abs(right - railway.offset(beside, along)) < 0.2) continue;
      frames.push({ x: spot.x - spot.tz * right, y: spot.y, z: spot.z + spot.tx * right, tx: spot.tx, tz: spot.tz });
    }
  }
  return frames;
}

/** What one walks and drives on: the ballast as high as the sleepers in it. */
export function buildTrackSolid(railway: Railway, from: number, to: number): Builder {
  const builder = new Builder().use('gravel');
  const spots = places(railway.middle, from, to, 4);
  const top = BED + 0.03;
  builder.sweep(spots, (i): P2[] => {
    const along = from + ((to - from) * i) / (spots.length - 1);
    const [left, right] = railway.edges(along);
    const { from: start, to: end } = railway.platforms;
    // The station's models are solid themselves.
    if (along > start - STATION_BALLAST[0] && along < end + STATION_BALLAST[1]) return [[railway.offset(0, along) + 1.4, top], [railway.offset(3, along) - 1.4, top]];
    return [[right, top], [left, top]];
  });
  for (const side of [0, 1]) {
    builder.sweep(spots, (i): P2[] => {
      const along = from + ((to - from) * i) / (spots.length - 1);
      const [left, right] = railway.edges(along);
      const ground = railway.support(along) === 'ground';
      const [near, low] = ground ? [0.6, -0.2] : [0.02, 0];
      const [far, deep] = ground ? [3.4, -2] : [0.04, -0.1];
      return side ? [[left, top], [left - near, low], [left - far, deep]] : [[right + far, deep], [right + near, low], [right, top]];
    });
  }
  return builder;
}
