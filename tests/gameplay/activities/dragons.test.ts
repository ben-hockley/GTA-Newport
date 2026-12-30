import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import { dragonAt, DRAGONS } from '../../../src/gameplay/activities/dragons.ts';
import { solidNewport } from '../../../tools/districts/solids.ts';
import { walkTo } from './course.ts';

/** Where pedestrians walk. */
const paths = (JSON.parse(readFileSync('data/generated/nav/walk.json', 'utf8')) as { paths: readonly { points: readonly [number, number, number][] }[] }).paths.flatMap(({ points }) => points);

describe('the hidden dragons', () => {
  let physics: PhysicsWorld;
  beforeAll(async () => { physics = await solidNewport(); }, 180_000);

  test('there are thirty, each near a place of its own', () => {
    expect(DRAGONS).toHaveLength(30);
    expect(new Set(DRAGONS.map(({ id }) => id)).size).toBe(30);
    expect(new Set(DRAGONS.map(({ place }) => place)).size).toBe(30);
    for (const a of DRAGONS) for (const b of DRAGONS) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} and ${b.id}`).toBeGreaterThan(30);
  });

  test('one takes only what one stands at', () => {
    const [first] = DRAGONS;
    if (!first) throw new Error('No dragons');
    const { x, y, z } = first;
    expect(dragonAt({ x: x + 0.6, y, z }, () => true)).toBe(first);
    expect(dragonAt({ x: x + 0.6, y, z }, () => false)).toBeUndefined();
    expect(dragonAt({ x: x + 2, y, z }, () => true)).toBeUndefined();
    // Not from the floor above.
    expect(dragonAt({ x, y: y + 3, z }, () => true)).toBeUndefined();
  });

  test.each(DRAGONS)('someone walks from the pavement to $place, and back', ({ x, y, z }) => {
    // High tide comes up to -2.5, and the docks stand at -2.1.
    expect(y).toBeGreaterThan(-1.8);
    const [nearest] = paths.toSorted((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z));
    if (!nearest) throw new Error('No paths');
    const start = new Vector3(nearest[0], nearest[1] + 0.4, nearest[2]);
    const there = walkTo(physics, start, { x, y, z });
    const back = walkTo(physics, new Vector3(x, y + 0.1, z), start);
    console.log(x, z, there, back);
    expect(there).toBeDefined();
    expect(back).toBeDefined();
  }, 60_000);
});
