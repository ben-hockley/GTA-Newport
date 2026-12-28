import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { HIGH_WATER, LOW_WATER } from '../../../src/world/terrain/format.ts';
import { bounds, contains, riverAt } from '../../../tools/map/geometry.ts';
import { loadMap } from '../../../tools/map/load.ts';
import type { Basin } from '../../../tools/terrain/basin.ts';
import { bankFinder } from '../../../tools/terrain/river.ts';
import { floorAt, type Underpass } from '../../../tools/terrain/underpass.ts';
import { createWarp } from '../../../tools/terrain/warp.ts';
import { wayHeight } from '../../../src/world/roads/layout.ts';
import { layout } from '../../world/roads/data.ts';
import { ground, lines } from '../../world/terrain/data.ts';

const map = loadMap();

const { underpasses, basins } = JSON.parse(readFileSync('data/terrain/terrain.json', 'utf8')) as { underpasses: Underpass[]; basins: Basin[] };
/** Whether a subway is dug out here. Its own tests are in `tests/world/landmarks/`. */
const inTrench = (x: number, z: number): boolean => underpasses.some((underpass) => {
  const { from: [x0, z0], to: [x1, z1] } = underpass;
  const length = Math.hypot(x1 - x0, z1 - z0);
  const along = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / length;
  const aside = Math.abs((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / length;
  return aside < 4 && floorAt(underpass, along) !== undefined;
});

/** Whether it is dug out for a dock or its way in, or is a step of the grid from there. */
const inDock = (x: number, z: number): boolean => basins.some(({ outline, approach }) =>
  (approach && x > approach.minX - 3 && x < approach.maxX + 15 && z > approach.minZ - 15 && z < approach.maxZ + 15) ||
  [[-2, -2], [2, -2], [2, 2], [-2, 2]].some(([dx = 0, dz = 0]) => contains(outline, [x + dx, z + dz])));

test('the ground lies just under the road at every node', () => {
  for (const { id, x, z } of map.roads.nodes) {
    const below = layout.junction(id).height(x, z) - ground.heightAt(x, z);
    expect(below, id).toBeGreaterThan(0);
    expect(below, id).toBeLessThan(0.7);
  }
});

test('the ground follows just under every road and railway that lies on it', () => {
  const roads = new Map(layout.ways.map((way) => [way.road.id, way]));
  const top = (id: string, x: number, z: number, y: number): number => {
    const way = roads.get(id);
    if (!way) return y;
    const { along } = way.line.project(x, z);
    // Its ends lie inside junctions, which have a shape of their own.
    return along < way.start || along > way.end ? ground.heightAt(x, z) : wayHeight(way, along, 0);
  };
  const worst = lines.flatMap(({ id, samples }) =>
    samples.flatMap(([x, z, y, support], i) =>
      // The ground lies below the edges of the road, which are lower than its middle.
      // Next to a bridge or tunnel the ground is already falling away.
      [samples[i - 1], samples[i + 1]].every((next) => !next || next[3] === 'ground') && support === 'ground' && !inTrench(x, z) && !inDock(x, z)
        ? [{ id, x, z, off: top(id, x, z, y) - ground.heightAt(x, z) }]
        : [],
    ),
  );
  expect(worst.length).toBeGreaterThan(3000);
  expect(worst.filter(({ off }) => off < -0.02 || off > 0.7)).toEqual([]);
});

test('no road is too steep to drive', () => {
  for (const { id, kind, samples } of lines) {
    samples.forEach(([x, z, y], i) => {
      const next = samples[i + 1];
      if (!next) return;
      const grade = Math.abs(next[2] - y) / Math.hypot(next[0] - x, next[1] - z);
      expect(grade, id).toBeLessThan(kind === 'rail' ? 0.035 : 0.14);
    });
  }
});

test('dry land is above high water and the river bed is below low water', () => {
  const findBank = bankFinder(map.river);
  for (let x = bounds.minX; x <= bounds.maxX; x += 10) {
    for (let z = bounds.minZ; z <= bounds.maxZ; z += 10) {
      if (findBank(x, z).inside < -6 && !inTrench(x, z) && !inDock(x, z)) expect(ground.heightAt(x, z)).toBeGreaterThan(HIGH_WATER + 0.5);
    }
  }
  for (let z = bounds.minZ + 40; z < bounds.maxZ - 40; z += 10) {
    expect(ground.heightAt(riverAt(map.river, z).x, z)).toBeLessThan(LOW_WATER - 1.5);
  }
});

test('Celtic Manor is the highest landmark, and the hills look down on the centre', () => {
  const height = (id: string): number => {
    const place = map.landmarks.find((landmark) => landmark.id === id);
    return ground.heightAt(place?.x ?? NaN, place?.z ?? NaN);
  };
  for (const { id } of map.landmarks) {
    if (id !== 'celtic-manor') expect(height(id)).toBeLessThan(height('celtic-manor'));
  }
  expect(height('st-woolos-cathedral') - height('westgate-square')).toBeGreaterThan(25);
  expect(height('civic-centre') - height('old-green')).toBeGreaterThan(25);
});

test('a warp without slack passes through its points and is even between them', () => {
  const points = [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x = 0, z = 0]) => ({
    id: '',
    x,
    z,
    easting: 5000 + 2 * x,
    northing: 7000 - 3 * z,
  }));
  const [easting, northing] = createWarp(points, 0)(50, 25);
  expect(easting).toBeCloseTo(5100);
  expect(northing).toBeCloseTo(6925);
});
