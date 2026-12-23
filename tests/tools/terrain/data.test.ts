import { expect, test } from 'vitest';
import { HIGH_WATER, LOW_WATER } from '../../../src/world/terrain/format.ts';
import { bounds, riverAt } from '../../../tools/map/geometry.ts';
import { loadMap } from '../../../tools/map/load.ts';
import { bankFinder } from '../../../tools/terrain/river.ts';
import { createWarp } from '../../../tools/terrain/warp.ts';
import { ground, lines } from '../../world/terrain/data.ts';

const map = loadMap();

test('the ground is within 5 cm of the road at every node', () => {
  for (const { id, x, z } of map.roads.nodes) {
    const road = map.roads.roads.find(({ from, to }) => from === id || to === id);
    const samples = lines.find((line) => line.id === road?.id)?.samples;
    const end = road?.from === id ? samples?.[0] : samples?.at(-1);
    expect(end?.slice(0, 2), id).toEqual([x, z]);
    expect(Math.abs(ground.heightAt(x, z) - (end?.[2] ?? NaN)), id).toBeLessThan(0.05);
  }
});

test('the ground follows every road and railway that lies on it', () => {
  const worst = lines.flatMap(({ id, samples }) =>
    samples.flatMap(([x, z, y, support], i) =>
      // Up to 20 cm is allowed for a slip road that shares its ground with the road it joins.
      // Next to a bridge or tunnel the ground is already falling away.
      [samples[i - 1], samples[i + 1]].every((next) => !next || next[3] === 'ground') && support === 'ground'
        ? [{ id, x, z, off: Math.abs(ground.heightAt(x, z) - y) }]
        : [],
    ),
  );
  expect(worst.length).toBeGreaterThan(3000);
  expect(worst.filter(({ off }) => off > 0.2)).toEqual([]);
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
      if (findBank(x, z).inside < -6) expect(ground.heightAt(x, z)).toBeGreaterThan(HIGH_WATER + 0.5);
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
