/** What the map says about how a place sounds. Made once from `data/map/`. World metres throughout. */
import districtsJson from '../../data/map/districts.json';
import landmarksJson from '../../data/map/landmarks.json';
import railJson from '../../data/map/rail.json';
import riverJson from '../../data/map/river.json';
import roadsJson from '../../data/map/roads.json';
import { borderPoints, contains, roadPoints } from '../../tools/map/geometry.ts';
import type { MapData, Point, Road } from '../../tools/map/types.ts';
import { clamp } from './hearing.ts';

/** How much of each sound belongs to a district, from 0 to 1. */
export interface Character {
  readonly gulls: number;
  readonly crowd: number;
  /** Of the traffic that is always somewhere in the distance. */
  readonly traffic: number;
  /** Open to the wind. */
  readonly wind: number;
}

const DISTRICTS: Readonly<Record<string, Character>> = {
  centre: { gulls: 0.35, crowd: 1, traffic: 0.55, wind: 0.2 },
  riverfront: { gulls: 0.6, crowd: 0.6, traffic: 0.5, wind: 0.35 },
  stowhill: { gulls: 0.15, crowd: 0.12, traffic: 0.35, wind: 0.35 },
  pill: { gulls: 0.45, crowd: 0.25, traffic: 0.4, wind: 0.3 },
  docks: { gulls: 1, crowd: 0, traffic: 0.25, wind: 0.65 },
  maindee: { gulls: 0.15, crowd: 0.45, traffic: 0.5, wind: 0.2 },
  ring: { gulls: 0.05, crowd: 0, traffic: 0.8, wind: 0.4 },
  spytty: { gulls: 0.2, crowd: 0.15, traffic: 0.5, wind: 0.4 },
  steelworks: { gulls: 0.35, crowd: 0, traffic: 0.35, wind: 0.6 },
  caerleon: { gulls: 0.05, crowd: 0.1, traffic: 0.15, wind: 0.45 },
  celtic: { gulls: 0, crowd: 0, traffic: 0.2, wind: 0.55 },
  tredegar: { gulls: 0.1, crowd: 0, traffic: 0.35, wind: 0.4 },
};
const ELSEWHERE: Character = { gulls: 0.1, crowd: 0, traffic: 0.2, wind: 0.5 };

/** How far the noise of a road carries: loudness next to it, and metres over which it halves. */
const ROADS: Readonly<Partial<Record<Road['class'], readonly [loud: number, half: number]>>> = {
  motorway: [1, 110], trunk: [0.8, 80], primary: [0.45, 50],
};

interface Line {
  readonly points: readonly Point[];
}

/** The nearest place on a line, and how far away it is. */
export interface Nearest {
  x: number;
  z: number;
  distance: number;
  /** Which part of the line: between this point and the next. */
  index: number;
  /** How far along that part, from 0 to 1. */
  along: number;
}

export const createNearest = (): Nearest => ({ x: 0, z: 0, distance: Infinity, index: 0, along: 0 });

export function nearestOn({ points }: Line, x: number, z: number, out: Nearest): Nearest {
  out.distance = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (!a || !b) continue;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const along = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / Math.max(dx * dx + dz * dz, 1e-6), 0, 1);
    const [px, pz] = [a[0] + dx * along, a[1] + dz * along];
    const distance = Math.hypot(x - px, z - pz);
    if (distance < out.distance) Object.assign(out, { x: px, z: pz, distance, index: i, along });
  }
  return out;
}

export class City {
  // The JSON's strings and pairs are wider than the types in `tools/map/types.ts`, which its tests check.
  readonly #map = { landmarks: landmarksJson.landmarks, river: riverJson, districts: districtsJson, roads: roadsJson, rail: railJson } as unknown as MapData;
  readonly #districts = this.#map.districts.districts.map(({ id, border }) => ({ character: DISTRICTS[id] ?? ELSEWHERE, border: borderPoints(border, this.#map) }));
  readonly #roads = this.#map.roads.roads.flatMap((road) => {
    const noise = ROADS[road.class];
    const points = noise && road.tunnel !== true ? roadPoints(road, this.#map.roads) : undefined;
    return noise && points ? [{ points, loud: noise[0], half: noise[1] }] : [];
  });
  readonly #river = this.#map.river.centreline;
  readonly #riverLine: Line = { points: this.#river.map(({ x, z }): Point => [x, z]) };
  readonly #rail = this.#map.rail.lines.flatMap(({ points, tunnels = [] }) => {
    // Without the parts in tunnels.
    const at = (end: Point): number => points.findIndex(([x, z]) => x === end[0] && z === end[1]);
    const lines: Line[] = [];
    let from = 0;
    for (const tunnel of tunnels) {
      lines.push({ points: points.slice(from, at(tunnel.from) + 1) });
      from = at(tunnel.to);
    }
    lines.push({ points: points.slice(from) });
    return lines;
  });
  readonly #near = createNearest();

  /** Where the bells hang. */
  readonly cathedral: { readonly x: number; readonly z: number };

  constructor() {
    const cathedral = this.#map.landmarks.find(({ id }) => id === 'st-woolos-cathedral');
    if (!cathedral) throw new Error('data/map/landmarks.json has no st-woolos-cathedral');
    this.cathedral = cathedral;
  }

  characterAt(x: number, z: number): Character {
    return this.#districts.find(({ border }) => contains(border, [x, z]))?.character ?? ELSEWHERE;
  }

  /** From 0 to about 1: how loud the main roads are, all together. */
  roadNoiseAt(x: number, z: number): number {
    let power = 0;
    for (const road of this.#roads) {
      const { distance } = nearestOn(road, x, z, this.#near);
      power += (road.loud / (1 + distance / road.half)) ** 2;
    }
    return Math.min(1, Math.sqrt(power) * 0.8);
  }

  /** The nearest place at the water's edge. `distance` is 0 on the river. */
  riverFrom(x: number, z: number, out: Nearest): Nearest {
    nearestOn(this.#riverLine, x, z, out);
    const [from, to] = [this.#river[out.index], this.#river[out.index + 1]];
    const half = from && to ? (from.width + (to.width - from.width) * out.along) / 2 : 0;
    const share = Math.min(1, half / Math.max(out.distance, 1e-6));
    out.x += (x - out.x) * share;
    out.z += (z - out.z) * share;
    out.distance = Math.max(0, out.distance - half);
    return out;
  }

  /** The nearest place on the railway that is not in a tunnel. */
  railFrom(x: number, z: number, out: Nearest): Nearest {
    let best = Infinity;
    for (const line of this.#rail) {
      const { distance, x: px, z: pz } = nearestOn(line, x, z, this.#near);
      if (distance < best) {
        best = distance;
        Object.assign(out, { x: px, z: pz, distance });
      }
    }
    return out;
  }
}
