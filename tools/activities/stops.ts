/**
 * node tools/activities/stops.ts
 *
 * Finds where people wait for a taxi, or want to be taken: on the pavement beside a road, near each of the places that
 * the dragons are hidden at. Writes `data/activities/stops.json`. Run it again when roads or pavements move.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../assets/manifest.ts';
import type { LaneFile } from '../roads/types.ts';

type Point = readonly [x: number, y: number, z: number];
const read = (file: string): unknown => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

const places = read('data/activities/dragons.json') as readonly { id: string; place: string; x: number; z: number }[];
const { paths } = read('data/generated/nav/walk.json') as { paths: readonly { points: readonly Point[] }[] };
const { lanes } = read('data/generated/nav/lanes.json') as LaneFile;

/** Metres from a place in which its stop may lie, and from the middle of the lane to someone on the kerb. */
const REACH = 190;
const [KERB, BACK] = [2.6, 6];
/** Metres a second above which nobody stops on that road. */
const FAST = 18;

const middles = lanes.filter(({ use, speed }) => use === 'car' && speed < FAST).flatMap(({ points }) => points);
const nearest = ([x, y, z]: Point): { point: Point; away: number } | undefined => {
  let found: { point: Point; away: number } | undefined;
  for (const point of middles) {
    const away = Math.hypot(point[0] - x, point[2] - z);
    if (Math.abs(point[1] - y) < 1 && away < (found?.away ?? Infinity)) found = { point, away };
  }
  return found;
};

const round = (value: number): number => Math.round(value * 100) / 100;
const stops = places.flatMap(({ id, place, x, z }) => {
  const near = paths.flatMap(({ points }) => points).filter((point) => Math.hypot(point[0] - x, point[2] - z) < REACH)
    .toSorted((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z));
  for (const point of near) {
    const road = nearest(point);
    if (!road || road.away < KERB || road.away > BACK) continue;
    return [{ id, place, at: point.map(round), road: road.point.map(round) }];
  }
  console.log(`No road near ${place}`);
  return [];
});
console.log(`${String(stops.length)} stops`);
writeFileSync(path.join(ROOT, 'data/activities/stops.json'), `[\n${stops.map((stop) => JSON.stringify(stop)).join(',\n')}\n]\n`);
