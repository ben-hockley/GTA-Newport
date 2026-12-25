import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { buildSite, inWorld, placeOf, walkAll } from './site.ts';

test('someone on foot gets round Celtic Manor, and back from everywhere', async () => {
  const { physics, district } = await buildSite('celtic');
  const { reached, stuck } = walkAll(physics, new Vector3(1072, 53, -588), [962, -628, 1092, -508]);
  expect(stuck.map((place) => place.toArray().map((value) => Number(value.toFixed(1))))).toEqual([]);
  const visits = (id: string, x: number, y: number, z: number): boolean => {
    const at = inWorld(placeOf(district, `north/${id}`), x, y, z);
    return reached.some((place) => place.distanceTo(at) < 0.9);
  };
  // Under the canopy at the doors, on the terrace, on the practice green and at the rail of the lookout.
  expect(visits('hotel', 20, 0.06, -3.5)).toBe(true);
  expect(visits('hotel', -8, 0.08, 24)).toBe(true);
  expect(visits('golf-lawn', 3, 0, -3)).toBe(true);
  expect(visits('lookout', 0, 0.1, 6)).toBe(true);
}, 120_000);
