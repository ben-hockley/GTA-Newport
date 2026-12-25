import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { NavMeshQuery } from 'recast-navigation';
import { beforeAll, expect, test } from 'vitest';
import { density, roleIn } from '../../../src/ai/crowd/demand.ts';
import { pack, unpack } from '../../../src/ai/crowd/grid.ts';
import { seeded } from '../../../src/ai/crowd/random.ts';
import { Router, type Waypoint } from '../../../src/ai/crowd/router.ts';
import type { Streets } from '../../../src/ai/crowd/streets.ts';
import { loadMesh, wayBetween } from '../../../tools/crowd/streets.ts';
import type { WalkFile } from '../../../tools/roads/types.ts';
import streets from '../../../data/generated/crowd/streets.json';

const newport = streets as unknown as Streets;
const AGAIN = 'Run `npm run crowd:build` and commit data/generated/crowd/.';
const data = new URL('../../../data/', import.meta.url);
const read = (name: string): unknown => JSON.parse(readFileSync(new URL(name, data), 'utf8'));
let mesh: NavMeshQuery;
beforeAll(async () => { mesh = await loadMesh(); });

test('the crowd knows the roads as they are now', () => {
  const walk = read('generated/nav/walk.json') as WalkFile;
  expect(newport.crossings.map(({ id }) => id), AGAIN).toEqual(walk.crossings.map(({ id }) => id));
  // Those of `walk.json` come first, and their places are the same.
  expect(newport.nodes.slice(0, walk.nodes.length), AGAIN).toEqual(walk.nodes.map(({ at }) => at));
});

test('the crowd knows the places to go to in every district', () => {
  const places = readdirSync(new URL('districts/', data)).filter((name) => existsSync(new URL(`districts/${name}/spots.json`, data))).flatMap((name) => {
    const { doors = [], activities = [] } = read(`districts/${name}/spots.json`) as Partial<Record<'doors' | 'activities', { x: number; z: number }[]>>;
    return [...doors, ...activities];
  });
  const known = places.filter(({ x, z }) => newport.spots.some(({ at }) => Math.hypot(at[0] - x, at[2] - z) < 2.5));
  // A few are out of reach.
  expect(known.length, AGAIN).toBeGreaterThan(places.length * 0.95);
});

test('every path is walkable on the navigation mesh, but for a few', () => {
  const blocked = newport.paths.filter(({ points, crossing }) => {
    const [a, b] = [points[0], points.at(-1)];
    return crossing === undefined && a && b && !wayBetween(mesh, a, b);
  });
  expect(blocked.length).toBeLessThan(newport.paths.length * 0.02);
});

test('tiles survive being packed', () => {
  const tiles = [{ x: 3, z: 4, data: new Uint8Array([1, 2, 3]) }, { x: 35, z: 0, data: new Uint8Array(0) }];
  expect(unpack(pack(tiles))).toEqual(tiles);
});

test('the way leads from door to door, and over roads only at crossings', () => {
  const router = new Router(newport);
  const from = router.nearest(-66, 7, 275);
  const to = newport.spots.find(({ kind, at }) => kind === 'door' && Math.hypot(at[0], at[2]) < 60);
  if (!from || !to) throw new Error('no such place');
  const way: Waypoint[] = [];
  expect(router.way(from, to.node, 0.5, seeded(1), way)).toBe(true);
  const end = newport.nodes[to.node];
  const last = way.at(-1);
  expect(Math.hypot((last?.x ?? 0) - (end?.[0] ?? 0), (last?.z ?? 0) - (end?.[2] ?? 0))).toBeLessThan(5);
  expect(way.some(({ crossing }) => crossing >= 0)).toBe(true);
  way.forEach(({ x, z }, i) => {
    const before = way[i - 1] ?? { x: from.at[0], z: from.at[2] };
    expect(Math.hypot(x - before.x, z - before.z)).toBeLessThan(40);
  });
});

test('more people are out at lunchtime than at night or in a storm', () => {
  expect(density('centre', 13, 'clear')).toBeGreaterThan(4 * density('centre', 4, 'clear'));
  expect(density('centre', 13, 'clear')).toBeGreaterThan(2 * density('centre', 13, 'storm'));
  expect(density('centre', 13, 'clear')).toBeGreaterThan(density('docks', 13, 'clear'));
  const random = seeded(3);
  const crowd = { dockers: 1 };
  expect(Array.from({ length: 5 }, () => roleIn(crowd, 12, random))).toEqual(Array(5).fill('dockWorker'));
  // A district without a crowd of its own has ordinary people.
  expect(roleIn({}, 12, random)).toBe('civilian');
});
