/** The city as the interface needs it, made once from `data/map/`. World metres throughout. */
import dockJson from '../../../data/terrain/quays.json';
import districtsJson from '../../../data/map/districts.json';
import landmarksJson from '../../../data/map/landmarks.json';
import railJson from '../../../data/map/rail.json';
import riverJson from '../../../data/map/river.json';
import roadsJson from '../../../data/map/roads.json';
import {
  banks,
  borderPoints,
  contains,
  length,
  roadPoints,
  roundaboutSize,
  water,
} from '../../../tools/map/geometry.ts';
import type { MapData, Point, Road } from '../../../tools/map/types.ts';
import { newName } from '../../../tools/map/names.ts';
import { welshName } from './welsh.ts';

export type { Point } from '../../../tools/map/types.ts';

export interface Name {
  readonly english: string;
  readonly welsh: string | undefined;
}

export interface Street extends Name {
  readonly id: string;
  /** Such as `M4` or `B4591`. */
  readonly number: string | undefined;
  readonly class: Road['class'];
  readonly points: readonly Point[];
  readonly length: number;
  readonly width: number;
  readonly tunnel: boolean;
  /** Higher streets are on top. */
  readonly level: number;
  readonly overRail: boolean;
  readonly from: string;
  readonly to: string;
  /** Whether traffic may go from `from` to `to`, and back. */
  readonly forward: boolean;
  readonly backward: boolean;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface Place extends Name {
  readonly id: string;
  /** What one can do there. */
  readonly description: string;
  readonly x: number;
  readonly z: number;
}

export interface Area extends Name {
  readonly border: readonly Point[];
}

export interface Roundabout {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** Radius of the island in the middle. */
  readonly island: number;
  /** Class of the biggest street that meets it. */
  readonly class: Road['class'];
}

export interface City {
  readonly streets: readonly Street[];
  readonly roundabouts: readonly Roundabout[];
  readonly landmarks: readonly Place[];
  readonly areas: readonly Area[];
  readonly water: readonly Point[];
  /** Docks beside the river. */
  readonly docks: readonly (readonly Point[])[];
  readonly banks: readonly (readonly Point[])[];
  readonly rail: readonly (readonly Point[])[];
}

/** Splits "B4591 Newport Bridge" into its number and name. The M4 has only a number. */
export function splitName(full: string): { number: string | undefined; english: string } {
  const match = /^([MAB]\d+)(?: (.+))?$/.exec(full);
  return { number: match?.[1], english: match ? (match[2] ?? '') : full };
}

/** What the player reads for a name in `data/map/`. */
function nameOf(real: string): Name {
  const name = newName(real) ?? { english: real, welsh: welshName(real) };
  return { english: name.english, welsh: name.welsh };
}

function toStreet(road: Road, map: MapData): Street {
  const points = roadPoints(road, map.roads);
  if (!points) throw new Error(`The road ${road.id} has no nodes`);
  const { number, english } = splitName(road.name);
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  return {
    id: road.id,
    number,
    ...nameOf(english),
    class: road.class,
    points,
    length: length(points),
    width: road.width,
    tunnel: road.tunnel ?? false,
    level: road.level ?? 0,
    overRail: road.rail === 'over',
    from: road.from,
    to: road.to,
    forward: road.lanes.forward > 0,
    backward: road.lanes.backward > 0,
    minX: Math.min(...xs) - road.width,
    maxX: Math.max(...xs) + road.width,
    minZ: Math.min(...zs) - road.width,
    maxZ: Math.max(...zs) + road.width,
  };
}

const BIGGEST_FIRST: readonly Road['class'][] = ['motorway', 'trunk', 'primary', 'secondary', 'residential', 'service', 'pedestrian'];

function roundabouts({ nodes, roads }: MapData['roads']): Roundabout[] {
  return nodes.flatMap((node) => {
    const arms = roads.filter(({ from, to }) => from === node.id || to === node.id);
    const { radius, island } = roundaboutSize(node, arms);
    const biggest = BIGGEST_FIRST.find((name) => arms.some((road) => road.class === name));
    return radius > 0 && biggest ? [{ x: node.x, z: node.z, radius, island, class: biggest }] : [];
  });
}

const descriptions = new Map(landmarksJson.landmarks.map(({ id, description }) => [id, description]));

function build(map: MapData): City {
  const { west, east } = banks(map.river);
  return {
    // Lowest first, which is the order to draw them in.
    streets: map.roads.roads
      .map((road) => toStreet(road, map))
      .sort((a, b) => (a.tunnel ? -1 : a.level) - (b.tunnel ? -1 : b.level)),
    roundabouts: roundabouts(map.roads),
    landmarks: map.landmarks.map(({ id, name, x, z }) => {
      return { id, ...nameOf(name), description: descriptions.get(id) ?? '', x, z };
    }),
    areas: map.districts.districts.map(({ name, border }) => {
      return { ...nameOf(name), border: borderPoints(border, map) };
    }),
    water: water(map.river),
    docks: dockJson.basins.map(({ outline }) => outline.map(([x = 0, z = 0]): Point => [x, z])),
    banks: [west, east],
    rail: map.rail.lines.map(({ points }) => points),
  };
}

// The files are checked by `npm run map:validate`, so their types can be trusted.
export const city = build({
  landmarks: landmarksJson.landmarks,
  river: riverJson,
  districts: districtsJson,
  roads: roadsJson,
  rail: railJson,
} as unknown as MapData);

export function areaAt(x: number, z: number): Area | undefined {
  return city.areas.find(({ border }) => contains(border, [x, z]));
}

/** The closest point of a street. Reuse one object, because this is filled in often. */
export interface StreetSpot {
  street: Street | undefined;
  x: number;
  z: number;
  /** From the point asked about, in metres. */
  distance: number;
  /** From the start of the street, in metres. */
  along: number;
  /** Index of the point that starts the segment. */
  segment: number;
}

export function streetSpot(): StreetSpot {
  return { street: undefined, x: 0, z: 0, distance: Infinity, along: 0, segment: 0 };
}

/** Improves `best` if part of this street is closer to the point. Allocates nothing. */
export function measureStreet(street: Street, x: number, z: number, best: StreetSpot): void {
  const { points } = street;
  let along = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const size = Math.hypot(dx, dz);
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (size * size || 1)));
    const px = a[0] + t * dx;
    const pz = a[1] + t * dz;
    const distance = Math.hypot(x - px, z - pz);
    if (distance < best.distance) {
      best.street = street;
      best.x = px;
      best.z = pz;
      best.distance = distance;
      best.along = along + t * size;
      best.segment = i - 1;
    }
    along += size;
  }
}

/** Finds the closest street of any kind, or the closest one for cars. */
export function closestStreet(x: number, z: number, best: StreetSpot, carsOnly = false): void {
  best.street = undefined;
  best.distance = Infinity;
  for (const street of city.streets) {
    if (carsOnly && street.class === 'pedestrian') continue;
    measureStreet(street, x, z, best);
  }
}
