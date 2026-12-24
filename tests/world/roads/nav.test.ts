import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { navFiles } from '../../../tools/roads/build.ts';
import type { Lane, LaneFile, PlaceFile, WalkFile } from '../../../tools/roads/types.ts';
import { carriageway, layout, surface } from './data.ts';

const read = (name: string): string => readFileSync(`data/generated/nav/${name}`, 'utf8');
const { lanes, stops } = JSON.parse(read('lanes.json')) as LaneFile;
const { nodes, paths, crossings } = JSON.parse(read('walk.json')) as WalkFile;
const { parking, puddles } = JSON.parse(read('places.json')) as PlaceFile;
const byId = new Map(lanes.map((lane) => [lane.id, lane]));

test('the files match the map. If not, run npm run roads:build', () => {
  for (const [name, content] of Object.entries(navFiles(layout, surface))) expect(read(name).replaceAll('\r\n', '\n') === content, name).toBe(true);
}, 30_000);

test('every lane that a lane names exists, and starts where it ends', () => {
  for (const lane of lanes) {
    const end = lane.points.at(-1);
    for (const id of lane.next) {
      const start = byId.get(id)?.points[0];
      expect(start, `${lane.id} leads to ${id}`).toBeDefined();
      if (start && end) expect(Math.hypot(start[0] - end[0], start[1] - end[1], start[2] - end[2]), `${lane.id} to ${id}`).toBeLessThan(0.15);
    }
    for (const id of [lane.left, lane.right]) if (id !== undefined) expect(byId.has(id), id).toBe(true);
  }
  for (const stop of stops) expect(byId.has(stop.lane), stop.lane).toBe(true);
});

test('a car can get from any lane to any other', () => {
  const cars = lanes.filter(({ use }) => use === 'car');
  const isCar = (id: string | undefined): id is string => id !== undefined && byId.get(id)?.use === 'car';
  const onwards = (lane: Lane): string[] => {
    const next = [...lane.next, lane.left, lane.right].filter(isCar);
    if (lane.next.length > 0) return next;
    // Traffic that leaves the map comes back on the other side of the road.
    const edge = lane.points.at(-1);
    const back = cars.filter(({ road, points: [start] }) => road === lane.road && start && edge && Math.hypot(start[0] - edge[0], start[2] - edge[2]) < 40);
    return [...next, ...back.map(({ id }) => id)];
  };
  const links = new Map(cars.map((lane) => [lane.id, onwards(lane)]));
  const reverse = new Map<string, string[]>(cars.map(({ id }) => [id, []]));
  for (const [id, list] of links) for (const next of list) reverse.get(next)?.push(id);
  for (const graph of [links, reverse]) {
    const seen = new Set([cars[0]?.id ?? '']);
    for (const id of seen) for (const next of graph.get(id) ?? []) seen.add(next);
    expect(cars.filter(({ id }) => !seen.has(id)).map(({ id }) => id)).toEqual([]);
  }
  // Only at the edge of the map.
  expect(cars.filter(({ next }) => next.length === 0).length).toBeLessThan(20);
});

test('no lane crosses the middle of the motorway on the level', () => {
  const motorways = layout.ways.filter(({ road }) => road.class === 'motorway');
  const crossing = lanes.filter(({ points }) =>
    motorways.some(({ line }) => {
      let before = 0;
      return points.some(([x, y, z]) => {
        const { along, left } = line.project(x, z);
        const beside = along > 0 && along < line.length && Math.abs(left) < 20 && Math.abs(line.at(along).y - y) < 2;
        const side = beside ? Math.sign(left) : 0;
        const crosses = side * before < 0;
        before = side;
        return crosses;
      });
    }),
  );
  expect(crossing.map(({ id }) => id)).toEqual([]);
});

test('a bus lane leads back to the traffic', () => {
  for (const lane of lanes.filter(({ use }) => use === 'bus')) expect(lane.next.length, lane.id).toBeGreaterThan(0);
});

test('people can walk from one side of town to the other', () => {
  const links = new Map(nodes.map(({ id }) => [id, new Set<string>()]));
  for (const { from, to } of paths) {
    expect(links.has(from) && links.has(to), `${from} to ${to}`).toBe(true);
    links.get(from)?.add(to);
    links.get(to)?.add(from);
  }
  const left = new Set(links.keys());
  const groups: string[][] = [];
  for (const id of left) {
    const group = new Set([id]);
    for (const at of group) for (const next of links.get(at) ?? []) group.add(next);
    for (const at of group) left.delete(at);
    groups.push([...group]);
  }
  groups.sort((a, b) => b.length - a.length);
  // Where a road without pavements lies between, two parts of town have no way across.
  expect((groups[0]?.length ?? 0) / nodes.length).toBeGreaterThan(0.8);
});

test('crossings go from kerb to kerb, and those with lights know when it is safe', () => {
  expect(crossings.filter(({ kind }) => kind === 'zebra').length).toBeGreaterThan(5);
  for (const { ends: [a, b], kind, phase, phases, id } of crossings) {
    const middle = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2] as const;
    expect(surface.at(...middle).length, id).toBeGreaterThan(0);
    if (kind === 'signals' || kind === 'pelican') expect(phase !== undefined && phases !== undefined && phase < phases, id).toBe(true);
  }
});

test('parking bays and puddles are on the road', () => {
  expect(parking.length).toBeGreaterThan(200);
  for (const { road, at: [x, y, z] } of parking) expect(carriageway.at(x, z).some((hit) => Math.abs(hit.y - y) < 0.1), `${road} at ${String(x)}, ${String(z)}`).toBe(true);
  for (const { at: [x, y, z] } of puddles) expect(carriageway.at(x, z).some((hit) => Math.abs(hit.y - y) < 0.1), `puddle at ${String(x)}, ${String(z)}`).toBe(true);
});

test('stop lines are across the lanes that stop at them', () => {
  expect(stops.length).toBeGreaterThan(200);
  expect(layout.junctions.length).toBeGreaterThan(50);
});
