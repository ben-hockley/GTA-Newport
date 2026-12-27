/** What `npm run bench -- --play` does in the busy places of the city: where it starts, and the way that it drives. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Scene {
  place: string;
  /** `stand` turns the camera round once on foot. `drive` takes a car along `way`. */
  action: 'stand' | 'drive';
  at: Point;
  /** Where the car goes, over and over. Its first two points say where it starts. */
  way: Point[];
  /** Metres per second. */
  speed: number;
}

interface Lane {
  id: string;
  use: string;
  points: [number, number, number][];
  next: string[];
}

const [TOWN, WALK] = [9, 6];
/** Metres between two points of a way. */
const STEP = 4;

function inSteps(points: readonly Point[]): Point[] {
  return points.flatMap((b, i) => {
    const a = points[i - 1];
    if (!a) return [b];
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
    return Array.from({ length: count }, (_, k): Point => {
      const t = (k + 1) / count;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    });
  });
}

/** Lanes of `data/generated/nav/lanes.json`, joined to a loop by the shortest ways between them. */
export function joinLanes(lanes: ReadonlyMap<string, Lane>, ids: readonly string[]): Point[] {
  const way: string[] = [];
  for (const id of [...ids, ...ids.slice(0, 1)]) {
    const from = way.at(-1);
    if (from === undefined) {
      way.push(id);
      continue;
    }
    const before = new Map<string, string>();
    const queue = [from];
    for (let at = queue.shift(); at !== undefined && !before.has(id); at = queue.shift()) {
      for (const next of lanes.get(at)?.next ?? []) {
        if (before.has(next) || lanes.get(next)?.use !== 'car') continue;
        before.set(next, at);
        queue.push(next);
      }
    }
    if (!before.has(id)) throw new Error(`No way from lane ${from} to ${id}`);
    const part = [id];
    for (let at = before.get(id); at !== undefined && at !== from; at = before.get(at)) part.unshift(at);
    way.push(...part);
  }
  // The last one is the first again.
  return way.slice(0, -1).flatMap((id) => (lanes.get(id)?.points ?? []).map(([x, y, z]) => ({ x, y, z })));
}

export function readScenes(repo: string): Record<string, Scene> {
  const file = path.join(repo, 'data/generated/nav/lanes.json');
  const { lanes } = JSON.parse(readFileSync(file, 'utf8')) as { lanes: Lane[] };
  const byId = new Map(lanes.map((lane) => [lane.id, lane]));
  const round = joinLanes(byId, ['@old-green/0/2', '@old-green/0/5', '@old-green/0/0']);
  const dock = joinLanes(byId, ['upper-dock-street/f0', 'kingsway-1/b0']);
  // Commercial Street is for people on foot, so no lane leads down it. A player drives there anyway.
  const commercial = [
    [-90, 8.6, 200], [-81.6, 7.6, 227], [-71, 5.9, 263], [-59.7, 5.6, 299], [-50, 5.2, 330], [-41, 4.6, 372], [-31, 3.8, 425], [-24, 3.2, 462],
  ].map(([x = 0, y = 0, z = 0]) => ({ x, y, z }));
  const place = (name: string, at: Point, way: Point[], speed: number): [string, Scene][] => [
    [`${name}-stand`, { place: name, action: 'stand', at, way: inSteps(way), speed }],
    [`${name}-drive`, { place: name, action: 'drive', at, way: inSteps(way), speed }],
  ];
  return Object.fromEntries([
    ...place('old-green', { x: -0.7, y: 1.2, z: 30 }, round, TOWN),
    ...place('upper-dock', { x: -23.5, y: 1, z: 100 }, dock, TOWN),
    ...place('commercial', { x: -66, y: 6.5, z: 280 }, commercial, WALK),
  ]);
}
