import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { slopesOf, SLOPES } from '../../../tools/districts/heights.ts';
import { grow } from '../../../tools/districts/planting.ts';
import type { Point } from '../../../src/world/districts/types.ts';

const road: Point[] = [[0, 0], [0, 100]];
const roadLine = (): readonly Point[] => road;

test('a wood fills its outline, the same way each time, and leaves gaps where the plan says', () => {
  const corners: Point[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const plan = { woods: [{ id: 'wood', corners, spacing: 10, plants: [['tree-lime', 3], ['shrub', 1]] as [string, number][] }] };
  const trees = grow(plan, roadLine);
  expect(trees.length).toBeGreaterThan(80);
  expect(trees.every(({ x, z }) => x >= 0 && x <= 100 && z >= 0 && z <= 100)).toBe(true);
  expect(trees.filter(({ prop }) => prop === 'tree-lime').length).toBeGreaterThan(trees.filter(({ prop }) => prop === 'shrub').length);
  expect(grow(plan, roadLine)).toEqual(trees);
  const open: Point[][] = [[[0, 0], [50, 0], [50, 100], [0, 100]]];
  expect(grow({ ...plan, open }, roadLine)).toEqual(trees.filter(({ x }) => x >= 50));
});

test('a hedge follows a road at its side, in pieces that touch', () => {
  // The road runs south, so its right side is west.
  const pieces = grow({ hedges: [{ id: 'h', plant: 'hedge-tall', road: { id: 'lane', out: 5, from: 10, to: 60 }, trees: { prop: 'tree-lime', every: 20 } }] }, roadLine);
  const hedge = pieces.filter(({ prop }) => prop === 'hedge-tall');
  expect(hedge).toHaveLength(25);
  expect(hedge.every(({ x, z }) => x === -5 && z > 10 && z < 60)).toBe(true);
  hedge.slice(1).forEach(({ z }, i) => { expect(z - (hedge[i]?.z ?? 0)).toBeCloseTo(2, 1); });
  // Its length is along x at a turn of 0.
  expect(hedge.every(({ turn }) => Math.abs((turn % 180) - 90) <= 2)).toBe(true);
  expect(pieces.filter(({ prop }) => prop === 'tree-lime')).toHaveLength(2);
});

test.each(Object.entries(SLOPES))('%s has the heights of the terrain', (file, grids) => {
  expect(readFileSync(file, 'utf8').replaceAll('\r\n', '\n') === slopesOf(grids), 'run `node tools/districts/slopes.ts`, and then build the models that use it').toBe(true);
});
