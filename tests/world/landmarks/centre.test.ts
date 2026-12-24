import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import { type LandmarkId, PLACES } from '../../../src/world/landmarks/centre/places.ts';
import { drawn, keyOf } from '../../../src/world/landmarks/centre/slots.ts';
import { countTriangles } from '../../../tools/assets/model.ts';
import { readManifest } from '../../../tools/assets/manifest.ts';
import type { CentreFiles } from '../../../tools/districts/centre-files.ts';
import { floorAt, type Underpass } from '../../../tools/terrain/underpass.ts';
import { lines } from '../terrain/data.ts';
import { terrain } from '../roads/data.ts';
import { type Area, buildSite, inWorld, placeOf, readLandmark, walkAll } from './site.ts';

let physics: PhysicsWorld;
let centre: CentreFiles;
beforeAll(async () => { ({ physics, centre } = await buildSite()); }, 90_000);

const { underpasses } = JSON.parse(readFileSync('data/terrain/terrain.json', 'utf8')) as { underpasses: Underpass[] };
const paramsOf = (id: string): Record<string, unknown> => {
  const source = readManifest().assets.find((asset) => asset.id === `landmark-${id}`)?.source;
  if (source?.type !== 'blender') throw new Error(`${id} is not made by a script`);
  return source.params ?? {};
};

describe.each(PLACES.map(({ id }) => id))('%s', (id) => {
  test('has three levels, each lighter than the last, within the budget', async () => {
    const counts = (await readLandmark(id)).levels.map(countTriangles);
    expect(counts).toHaveLength(3);
    expect(counts[0]).toBeLessThan(80_000);
    expect(counts[1]).toBeLessThan(counts[0] ?? 0);
    expect(counts[2]).toBeLessThan(counts[1] ?? 0);
  });

  test('is made only of materials that the game has', async () => {
    for (const [level, node] of (await readLandmark(id)).levels.entries()) {
      node.traverse((child) => {
        for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
          const slot = primitive.getMaterial()?.getName() ?? '';
          expect(keyOf(drawn(slot, level)), slot).toBeTruthy();
        }
      });
    }
  });
});

test('the bridge lies on the road that crosses it', () => {
  const place = placeOf('bridge');
  const deck = paramsOf('bridge').deck as [number, number][];
  const [first] = lines.filter(({ kind, samples }) => kind === 'road' && samples.some(([x, z, , support]) => support === 'bridge' && Math.abs(z) < 8 && x > 90 && x < 120));
  const heights = first?.samples ?? [];
  const over = deck.filter(([along]) => along > 40 && along < 190);
  expect(over.length).toBeGreaterThan(10);
  for (const [along, y] of over) {
    const { x, z } = inWorld(place, along, 0, 0);
    const [nearest] = [...heights].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
    expect(Math.abs((nearest?.[2] ?? Infinity) - y), `${String(along)} m along`).toBeLessThan(0.25);
  }
});

test.each(underpasses)('the ground is dug out below the floor of underpass $id', (underpass) => {
  expect(paramsOf(`underpass-${underpass.id}`).floor).toEqual(underpass.floor);
  const { from: [x0, z0], to: [x1, z1], floor } = underpass;
  const length = Math.hypot(x1 - x0, z1 - z0);
  const [start = 0, end = 0] = [floor[0]?.[0], floor.at(-1)?.[0]];
  // At its very ends the ground comes up to meet it.
  for (let along = start + 2; along <= end - 2; along += 0.5) {
    for (const aside of [-1.8, 0, 1.8]) {
      const [x, z] = [x0 + ((x1 - x0) * along - (z1 - z0) * aside) / length, z0 + ((z1 - z0) * along + (x1 - x0) * aside) / length];
      expect(terrain.heightAt(x, z), `${String(along)} m along, ${String(aside)} m aside`).toBeLessThan((floorAt(underpass, along) ?? 0) - 0.02);
    }
  }
});

describe('someone on foot', () => {
  const visits = (places: Vector3[], id: LandmarkId, x: number, y: number, z: number): boolean => {
    const at = inWorld(placeOf(id), x, y, z);
    return places.some((place) => place.distanceTo(at) < 0.9);
  };
  const walk = (start: [number, number, number], area: Area) => {
    const { reached, stuck } = walkAll(physics, new Vector3(...start), area);
    expect(stuck.map((place) => place.toArray().map((value) => Number(value.toFixed(1))))).toEqual([]);
    return reached;
  };

  test('gets everywhere in the market and out again', () => {
    const reached = walk([-30, 4, 121], [-102, 90, -28, 145]);
    // The archway, the hall from end to end, and the galleries at the top of the stairs.
    for (const [x, y, z] of [[0, 0, -3], [0, 0, -12], [0, 0, -44], [10, 4.2, -30], [-10, 4.2, -30]] as const) {
      expect(visits(reached, 'market', x, y, z), [x, y, z].join(', ')).toBe(true);
    }
  }, 60_000);

  test('gets into the castle and out again', () => {
    const reached = walk([10, 5, -60], [8, -95, 52, -30]);
    // Behind the ruin, and below it on the bank.
    expect(reached.some(({ x }) => x < 25) && reached.some(({ x }) => x > 45)).toBe(true);
  }, 60_000);

  test('climbs the steps to Friars Walk and leaves at the other end', () => {
    const reached = walk([74, 3, 342], [8, 325, 80, 375]);
    // The plaza, the landing, the terrace by the lifts and the street under the glass roof.
    for (const [x, y, z] of [[-5, 0.3, 14], [-5, 4.2, 2], [4, 4.2, 1.5], [0, 3.2, -20], [0, 2.3, -38]] as const) {
      expect(visits(reached, 'friars-walk', x, y, z), [x, y, z].join(', ')).toBe(true);
    }
  }, 60_000);

  test('walks through Newport Arcade', () => {
    const reached = walk([-98, 4, 85], [-142, 50, -92, 100]);
    for (const z of [-2, -18, -34]) expect(visits(reached, 'newport-arcade', 0, (-z / 36) * 0.55, z), String(z)).toBe(true);
  }, 60_000);

  test('walks from High Street through the passage to the market', () => {
    const reached = walk([-108, 5, 101], [-116, 88, -84, 125]);
    for (const [y, z] of [[0, 1], [-0.4, -4], [-1, -9.5]] as const) expect(visits(reached, 'market-front', 0, y, z), String(z)).toBe(true);
  }, 60_000);

  test.each([
    ['bridge', [38, 6, 32], [28, -45, 48, 34], [38, 0]],
    ['station', [-75, 6, -98], [-78, -106, -3, -90], [-45, -98]],
  ] as const)('walks through underpass %s from end to end', (id, start, area, [x, z]) => {
    const reached = walk([...start], area);
    const { from, to, floor } = underpasses.find((each) => each.id === id) as Underpass;
    const lowest = Math.min(...floor.map(([, y]) => y));
    expect(reached.some((place) => Math.hypot(place.x - x, place.z - z) < 0.6 && Math.abs(place.y - lowest) < 0.3)).toBe(true);
    for (const [ex, ez] of [from, to]) expect(reached.some((place) => Math.hypot(place.x - ex, place.z - ez) < 1)).toBe(true);
  }, 60_000);
});

test('nothing of the district stands where a landmark does', () => {
  expect(centre.misplaced).toEqual([]);
});
