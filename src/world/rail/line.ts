/**
 * The middle of the main line, and the tracks beside it. It follows the map's railway, but rounds the map's corners, and
 * goes on past both edges of the map, where trains come from. Metres, plain numbers, no three.js.
 */
export type Support = 'ground' | 'bridge' | 'tunnel';

export interface RailPlace {
  x: number;
  y: number;
  z: number;
  /** Unit vector the way the line goes: from the south edge of the map to the east one. */
  tx: number;
  tz: number;
}

export interface Platform {
  readonly id: string;
  /** Metres along `line` below. */
  readonly from: number;
  readonly to: number;
  /** Metres to the right of `line`. */
  readonly edge: number;
  readonly track: number;
}

/** `data/districts/station/platforms.json` */
export interface Station {
  readonly rail: number;
  readonly platform: number;
  readonly step: number;
  readonly line: readonly (readonly number[])[];
  readonly platforms: readonly Platform[];
}

type Sample = readonly (number | string)[];

/** Between two samples of a path. */
const STEP = 2;
/** How far the railway goes on outside the map at each end. */
export const BEYOND = 950;
const COARSE = 5;
const ROUNDS = 2500;

/** Height of the top of the rails above the ballast, as at the station. */
export const RAIL_TOP = 0.28;

/** A smooth way through the world, looked up by distance. */
export class Path {
  readonly length: number;
  /** Five numbers for each sample: x, y, z, and how far along the middle of the railway it is, and its curvature. */
  readonly #data: Float64Array;
  readonly #step: number;
  readonly #count: number;

  /** `points` are x, y, z and the distance along the middle, evenly enough spread to be joined by straight pieces. */
  constructor(points: readonly (readonly [number, number, number, number])[]) {
    let length = 0;
    const stops = points.map((p, i) => {
      const before = points[i - 1];
      if (before) length += Math.hypot(p[0] - before[0], p[2] - before[2]);
      return length;
    });
    this.length = length;
    this.#count = Math.ceil(length / STEP) + 1;
    this.#step = length / (this.#count - 1);
    this.#data = new Float64Array(this.#count * 5);
    let k = 0;
    for (let i = 0; i < this.#count; i++) {
      const s = i * this.#step;
      while (k < points.length - 2 && (stops[k + 1] ?? 0) < s) k++;
      const [a = [0, 0, 0, 0], b = [0, 0, 0, 0]] = [points[k], points[k + 1]];
      const t = Math.min(1, (s - (stops[k] ?? 0)) / Math.max(1e-9, (stops[k + 1] ?? 0) - (stops[k] ?? 0)));
      for (let n = 0; n < 4; n++) this.#data[i * 5 + n] = (a[n] ?? 0) + ((b[n] ?? 0) - (a[n] ?? 0)) * t;
    }
    const heading = (i: number, j: number): number => Math.atan2(this.#get(j, 2) - this.#get(i, 2), this.#get(j, 0) - this.#get(i, 0));
    const reach = 4;
    for (let i = reach; i < this.#count - reach; i++) {
      const turn = heading(i, i + reach) - heading(i - reach, i);
      this.#data[i * 5 + 4] = Math.atan2(Math.sin(turn), Math.cos(turn)) / (reach * this.#step);
    }
  }

  #get(i: number, n: number): number {
    return this.#data[Math.min(this.#count - 1, Math.max(0, i)) * 5 + n] ?? 0;
  }

  /** Past either end it goes straight on. */
  at(along: number, out: RailPlace): RailPlace {
    const u = along / this.#step;
    const i = Math.min(this.#count - 2, Math.max(0, Math.floor(u)));
    const t = u - i;
    // Catmull-Rom, so that neither place nor direction jumps from one sample to the next.
    const c = Math.min(1, Math.max(0, t));
    const curve = (n: number): number => {
      const [p, a, b, q] = [this.#get(i - 1, n), this.#get(i, n), this.#get(i + 1, n), this.#get(i + 2, n)];
      const [ga, gb] = [i === 0 ? b - a : (b - p) / 2, i === this.#count - 2 ? b - a : (q - a) / 2];
      return a + c * (ga + c * (3 * (b - a) - 2 * ga - gb + c * (2 * (a - b) + ga + gb)));
    };
    const slope = (n: number): number => {
      const [p, a, b, q] = [this.#get(i - 1, n), this.#get(i, n), this.#get(i + 1, n), this.#get(i + 2, n)];
      const [ga, gb] = [i === 0 ? b - a : (b - p) / 2, i === this.#count - 2 ? b - a : (q - a) / 2];
      return ga + c * (2 * (3 * (b - a) - 2 * ga - gb) + 3 * c * (2 * (a - b) + ga + gb));
    };
    const [dx, dz] = [slope(0), slope(2)];
    const size = Math.hypot(dx, dz) || 1;
    out.tx = dx / size;
    out.tz = dz / size;
    const past = (t - c) * this.#step;
    out.x = curve(0) + out.tx * past;
    out.y = curve(1);
    out.z = curve(2) + out.tz * past;
    return out;
  }

  /** How far along the middle of the railway this is. */
  middle(along: number): number {
    const u = Math.min(this.#count - 1, Math.max(0, along / this.#step));
    const i = Math.min(this.#count - 2, Math.floor(u));
    return this.#get(i, 3) + (this.#get(i + 1, 3) - this.#get(i, 3)) * (u - i);
  }

  /** The other way round. */
  fromMiddle(s: number): number {
    let [low, high] = [0, this.#count - 1];
    const up = this.#get(high, 3) > this.#get(0, 3);
    while (high - low > 1) {
      const half = (low + high) >> 1;
      if (this.#get(half, 3) < s === up) low = half;
      else high = half;
    }
    const [a, b] = [this.#get(low, 3), this.#get(high, 3)];
    return (low + Math.min(1, Math.max(0, (s - a) / (b - a || 1)))) * this.#step;
  }

  /** One over the radius: positive to the right. */
  bend(along: number): number {
    return this.#get(Math.round(along / this.#step), 4);
  }

  /** The nearest place: how far along, and how far to its right. */
  project(x: number, z: number, from = 0, to = this.length): { along: number; right: number } {
    let [best, along, right] = [Infinity, 0, 0];
    const last = Math.min(this.#count - 2, Math.floor(to / this.#step));
    // Most of the railway is far away, so it is not looked at closely.
    for (let i = Math.max(0, Math.floor(from / this.#step)); i <= last; i++) {
      const [ax, az] = [this.#get(i, 0), this.#get(i, 2)];
      const rough = Math.abs(x - ax) + Math.abs(z - az);
      if (rough > best * 1.5 + 200) {
        i += Math.floor((rough / 1.5 - best) / this.#step / 1.5);
        continue;
      }
      const [dx, dz] = [this.#get(i + 1, 0) - ax, this.#get(i + 1, 2) - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const away = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (away >= best) continue;
      best = away;
      along = (i + t) * this.#step;
      right = Math.sign(dx * (z - az) - dz * (x - ax)) * away;
    }
    return { along, right };
  }
}

/** Metres to the right of the middle, from the southern track of the station to its northern one. */
const WIDE = [5.4, 2.1, -2.1, -5.4] as const;
const NARROW = [1.7, 1.7, -1.7, -1.7] as const;
/** Over how many metres the tracks spread out for the island platform. */
const EASE = 95;
/** Where four tracks become two, seen from the middle of the bridge over the river to Maindee. */
export const MERGE = { from: 2208, to: 2296 } as const;

export const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export interface Stretch {
  readonly from: number;
  readonly to: number;
}

export class Railway {
  /** Where the middle runs. Its distances count from `BEYOND` metres south of the map. */
  readonly middle: Path;
  readonly bridges: readonly Stretch[];
  readonly tunnel: Stretch;
  /** The parts of the line on the map. */
  readonly map: Stretch;
  /** The platforms, along the middle. */
  readonly platforms: Stretch;
  readonly merge: Stretch;
  /** Each goes on for the whole line. From `merge` on, 0 is the same as 1, and 3 as 2. */
  readonly tracks: readonly Path[];
  readonly #offsets: readonly number[];

  constructor(samples: readonly Sample[], station: Station) {
    const { points, supports } = shape(samples, station);
    const first = points[0] ?? [0, 0, 0];
    const second = points[1] ?? [0, 0, 1];
    const last = points.at(-1) ?? [0, 0, 0];
    const beforeLast = points.at(-2) ?? [0, 0, 1];
    const beyond = (from: readonly number[], to: readonly number[]): [number, number, number][] => {
      const [dx, dz] = [(to[0] ?? 0) - (from[0] ?? 0), (to[2] ?? 0) - (from[2] ?? 0)];
      const size = Math.hypot(dx, dz);
      return Array.from({ length: BEYOND / COARSE }, (_, i) => {
        const far = (i + 1) * COARSE;
        return [(to[0] ?? 0) + (dx / size) * far, to[1] ?? 0, (to[2] ?? 0) + (dz / size) * far];
      });
    };
    const whole = [...beyond(second, first).reverse(), ...points, ...beyond(beforeLast, last)];
    let s = 0;
    const stops: number[] = [];
    this.middle = new Path(whole.map(([x, y, z], i) => {
      const before = whole[i - 1];
      if (before) s += Math.hypot(x - before[0], z - before[2]);
      stops.push(s);
      return [x, y, z, s];
    }));
    const extra = BEYOND / COARSE;
    this.map = { from: stops[extra] ?? 0, to: stops[extra + points.length - 1] ?? 0 };
    const spans = (kind: Support): Stretch[] => {
      const found: Stretch[] = [];
      supports.forEach((support, i) => {
        const at = stops[extra + i] ?? 0;
        if (support !== kind) return;
        const open = found.at(-1);
        if (open && supports[i - 1] === kind) found[found.length - 1] = { from: open.from, to: at };
        else found.push({ from: at, to: at });
      });
      return found;
    };
    this.bridges = spans('bridge');
    this.tunnel = spans('tunnel')[0] ?? { from: 0, to: 0 };
    const { from, to } = station.platforms[0] ?? { from: 0, to: 0 };
    const stop = (along: number): number => {
      const [x = 0, z = 0] = station.line[Math.round(along / station.step)] ?? [];
      return this.middle.project(x, z).along;
    };
    this.platforms = { from: stop(from), to: stop(to) };
    this.merge = { from: this.map.from + MERGE.from, to: this.map.from + MERGE.to };
    this.#offsets = station.platforms.map(({ track }) => track);
    this.tracks = [0, 1, 2, 3].map((track) => {
      const end = this.middle.length;
      const spot: RailPlace = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
      const count = Math.ceil(end / STEP);
      return new Path(Array.from({ length: count + 1 }, (_, i) => {
        const along = (end * i) / count;
        this.middle.at(along, spot);
        const right = this.offset(track, along);
        return [spot.x - spot.tz * right, spot.y, spot.z + spot.tx * right, along];
      }));
    });
  }

  /** How far to the right of the middle a track is. 0 is the southern one, beside platform 1. */
  offset(track: number, along: number): number {
    const { from, to } = this.platforms;
    const wide = WIDE[track] ?? 0;
    const spread = ((this.#offsets[track] ?? 0) - wide) * smooth(from - EASE, from, along) * (1 - smooth(to, to + EASE, along));
    const merged = smooth(this.merge.from, this.merge.to, along);
    return wide + spread + ((NARROW[track] ?? 0) - wide) * merged;
  }

  /** The edges of the ballast: its left and right end across the line. */
  edges(along: number): readonly [left: number, right: number] {
    const side = 2.35;
    return along > this.merge.to ? [-NARROW[0] - side, NARROW[0] + side] : [this.offset(3, along) - side, this.offset(0, along) + side];
  }

  support(along: number): Support {
    if (along >= this.tunnel.from && along <= this.tunnel.to) return 'tunnel';
    return this.bridges.some(({ from, to }) => along >= from && along <= to) ? 'bridge' : 'ground';
  }
}

/** Rounds the map's corners, so that a train can take them. */
function shape(samples: readonly Sample[], station: Station): { points: [number, number, number][]; supports: Support[] } {
  const map = samples.map((sample): [number, number, number, Support] => [Number(sample[0]), Number(sample[2]), Number(sample[1]), sample[3] as Support]);
  const count = map.length;
  const line = station.line;
  const [firstX = 0, firstZ = 0] = line[0] ?? [];
  const [lastX = 0, lastZ = 0] = line.at(-1) ?? [];
  const nearest = (x: number, z: number): number => {
    let [best, at] = [Infinity, 0];
    map.forEach(([mx, , mz], i) => {
      const away = Math.hypot(mx - x, mz - z);
      if (away < best) [best, at] = [away, i];
    });
    return at;
  };
  const [start, end] = [nearest(firstX, firstZ), nearest(lastX, lastZ)];
  // The station's models stand along their own line.
  const goal = map.map(([x, y, z], i): [number, number, number] => {
    if (i < start || i > end) return [x, y, z];
    const u = ((i - start) / (end - start)) * (line.length - 1);
    const k = Math.min(line.length - 2, Math.floor(u));
    const [a = [], b = []] = [line[k], line[k + 1]];
    const mix = (n: number): number => (a[n] ?? 0) + ((b[n] ?? 0) - (a[n] ?? 0)) * (u - k);
    return [mix(0), mix(2), mix(1)];
  });
  const slack = goal.map((_, i) => {
    if (i < 2 || i > count - 3 || (i >= start && i <= end)) return 0;
    const [x, , z] = map[i] ?? [0, 0, 0];
    if (map[i]?.[3] === 'tunnel') return 0.35;
    // The bridges of Maindee stand already, and are just wide enough.
    const bridge = map.some(([bx, , bz, support], k) => k * COARSE > 2300 && support === 'bridge' && Math.hypot(bx - x, bz - z) < 4);
    if (bridge) return 0.3;
    return i * COARSE > MERGE.to ? 3.6 : 2;
  });
  const [px, pz] = [Float64Array.from(goal, ([x]) => x), Float64Array.from(goal, ([, , z]) => z)];
  // Bends as little as it can within its slack.
  for (let round = 0; round < ROUNDS; round++) {
    for (let k = 2; k < count - 2; k++) {
      const i = round & 1 ? count - 1 - k : k;
      const room = slack[i] ?? 0;
      if (room === 0) continue;
      const relax = (p: Float64Array): number => (4 * ((p[i - 1] ?? 0) + (p[i + 1] ?? 0)) - (p[i - 2] ?? 0) - (p[i + 2] ?? 0)) / 6;
      const [gx, , gz] = goal[i] ?? [0, 0, 0];
      // A little further than asked for each time gets there sooner.
      let dx = (px[i] ?? 0) + 1.6 * (relax(px) - (px[i] ?? 0)) - gx;
      let dz = (pz[i] ?? 0) + 1.6 * (relax(pz) - (pz[i] ?? 0)) - gz;
      const away = Math.hypot(dx, dz);
      if (away > room) [dx, dz] = [(dx / away) * room, (dz / away) * room];
      px[i] = gx + dx;
      pz[i] = gz + dz;
    }
  }
  return { points: goal.map(([, y], i) => [px[i] ?? 0, y, pz[i] ?? 0]), supports: map.map(([, , , support]) => support) };
}
