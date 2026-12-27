/** How much traffic there is, and of what kind: by road, district and hour. Made once from `data/map/`. */
import { borderPoints, contains } from '../../../tools/map/geometry.ts';
import type { MapData, Point, Road } from '../../../tools/map/types.ts';
import { createSpot, type Network, type Track } from './network.ts';

/** Metres between the places where a car may appear. */
const EVERY = 18;

/** Cars on 100 m of one lane in the middle of the day. */
const BUSY: Readonly<Record<Road['class'], number>> = {
  motorway: 0.85, trunk: 0.9, primary: 0.85, secondary: 0.65, residential: 0.225, service: 0.125, pedestrian: 0,
};

/** Multiplies it. */
const DISTRICTS: Readonly<Record<string, number>> = {
  centre: 1.2, riverfront: 1.2, stowhill: 0.9, pill: 1, docks: 0.7, maindee: 1.2, ring: 1, spytty: 1.1, steelworks: 0.6, caerleon: 0.7, celtic: 0.5, tredegar: 0.9,
};

type Curve = readonly (readonly [hour: number, share: number])[];
/** Through roads are full when people drive to work and home. Streets are busiest in the afternoon. */
const THROUGH: Curve = [[0, 0.16], [3, 0.08], [5, 0.2], [7, 1.1], [8, 1.7], [9.2, 1.2], [11, 0.9], [15, 1.05], [16.5, 1.7], [17.8, 1.75], [19, 1], [21, 0.5], [24, 0.16]];
const STREETS: Curve = [[0, 0.14], [3, 0.05], [5.5, 0.12], [7.5, 0.9], [8.6, 1.3], [10, 0.95], [13, 1], [15.5, 1.3], [17.5, 1.25], [19, 0.85], [22, 0.4], [24, 0.14]];

const at = (curve: Curve, hour: number): number => {
  for (let i = 1; i < curve.length; i++) {
    const [a, b] = [curve[i - 1], curve[i]];
    if (a && b && hour <= b[0]) return a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
  }
  return 1;
};

const isThrough = (kind: string): boolean => kind === 'motorway' || kind === 'trunk' || kind === 'primary';

/** 1 in the middle of the day, and more in the rush hours. */
export function rush(kind: string, hour: number): number {
  return at(isThrough(kind) ? THROUGH : STREETS, ((hour % 24) + 24) % 24);
}

type Mix = readonly (readonly [kind: string, share: number])[];

/** A place where a car may appear. */
export interface Start {
  readonly track: Track;
  readonly s: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Cars that belong here in the middle of the day. */
  readonly busy: number;
  readonly through: boolean;
  readonly district: string;
}

export class Demand {
  readonly starts: readonly Start[];
  readonly #mixes: ReadonlyMap<string, Mix>;

  constructor(network: Network, map: MapData) {
    const districts = map.districts.districts.map(({ id, border }) => ({ id, border: borderPoints(border, map) }));
    this.#mixes = new Map(map.districts.districts.map(({ id, vehicles }) => [id, Object.entries(vehicles) as unknown as Mix]));
    const roads = new Map(map.roads.roads.map((road) => [road.id, road]));
    const spot = createSpot();
    this.starts = network.tracks.flatMap((track): Start[] => {
      const road = roads.get(track.road ?? '');
      if (!road || track.bus || track.isJunction) return [];
      const count = Math.max(1, Math.floor(track.length / EVERY));
      return Array.from({ length: count }, (_, i): Start => {
        const s = ((i + 0.5) * track.length) / count;
        const { x, y, z } = track.at(s, spot);
        const point: Point = [x, z];
        const district = districts.find(({ border }) => contains(border, point))?.id ?? '';
        const busy = (BUSY[road.class] * (DISTRICTS[district] ?? 0.8) * track.length) / count / 100;
        return { track, s, x, y, z, busy, through: isThrough(road.class), district };
      });
    });
  }

  /** Which kind of vehicle drives there. `pick` is from 0 to 1. */
  kindAt(district: string, pick: number): string {
    const mix = this.#mixes.get(district) ?? [];
    let left = pick * mix.reduce((sum, [, share]) => sum + share, 0);
    for (const [kind, share] of mix) if ((left -= share) <= 0) return kind;
    return 'small-car';
  }
}
