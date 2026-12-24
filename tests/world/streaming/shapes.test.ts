import { expect, test } from 'vitest';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../../src/engine/physics.ts';
import { addBuildings } from '../../../src/world/buildings/collision.ts';
import { buildingRow } from '../../../src/world/buildings/row.ts';
import { addGroup, solidBuffers, solidGroups } from '../../../src/world/streaming/shapes.ts';

const plots = [
  ...buildingRow({ style: 'victorian-terrace', seed: 2, from: [0, 0], to: [90, 40] }),
  ...buildingRow({ style: 'victorian-terrace', seed: 3, from: [90, 90], to: [0, 60] }),
];

test('a few colliders for a chunk are as solid as one for each wall and roof', async () => {
  const [each, few] = [await createPhysicsWorld(), await createPhysicsWorld()];
  addBuildings(each, plots);
  const groups = solidGroups(plots);
  for (const group of groups) addGroup(few, group);
  expect(few.colliders.len()).toBe(Math.ceil(plots.length / 25));
  expect(each.colliders.len()).toBeGreaterThan(few.colliders.len() * 20);
  each.step();
  few.step();
  const [a, b] = [new CastHit(), new CastHit()];
  const rays = queryGroups('static');
  let hits = 0;
  for (let i = 0; i < 2000; i++) {
    const angle = i * 2.399963;
    const from = { x: 45 + 90 * Math.cos(angle), y: 0.5 + (i % 50) * 0.4, z: 45 + 90 * Math.sin(angle) };
    const to = { x: (i * 7.3) % 90 - from.x, y: ((i * 1.7) % 9) - from.y, z: ((i * 3.1) % 90) - from.z };
    const length = Math.hypot(to.x, to.y, to.z);
    const direction = { x: to.x / length, y: to.y / length, z: to.z / length };
    const hit = castRay(each, from, direction, 200, rays, a);
    expect(castRay(few, from, direction, 200, rays, b)).toBe(hit);
    if (!hit) continue;
    hits++;
    expect(b.distance).toBeCloseTo(a.distance, 2);
    expect(b.normal.distanceTo(a.normal)).toBeLessThan(0.02);
  }
  expect(hits).toBeGreaterThan(1000);
});

test('a worker hands over every array once', () => {
  const buffers = solidBuffers(solidGroups(plots));
  expect(new Set(buffers).size).toBe(buffers.length);
  expect(solidGroups([])).toEqual([]);
});
