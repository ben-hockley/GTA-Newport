import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import { lie, MOORINGS } from '../../../src/world/landmarks/riverfront/moorings.ts';
import { HIGH_WATER, LOW_WATER } from '../../../src/world/terrain/format.ts';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { terrain } from '../roads/data.ts';
import { type Area, buildSite, inWorld, placeOf, walkAll } from './site.ts';

describe('the moorings', () => {
  test('float at high water and rest on the mud at low water', () => {
    for (const { x, z } of MOORINGS) {
      const mud = terrain.heightAt(x, z);
      expect(lie(HIGH_WATER, mud), `${String(x)}, ${String(z)}`).toEqual({ y: HIGH_WATER, afloat: true });
      expect(lie(LOW_WATER, mud).y).toBeGreaterThan(mud);
    }
    expect(MOORINGS.some(({ x, z }) => !lie(LOW_WATER, terrain.heightAt(x, z)).afloat)).toBe(true);
  });
});

describe('someone on foot', () => {
  let physics: PhysicsWorld;
  let district: DistrictFiles;
  beforeAll(async () => { ({ physics, district } = await buildSite('riverfront')); }, 120_000);

  const near = (reached: readonly Vector3[], x: number, z: number): boolean => reached.some((at) => Math.hypot(at.x - x, at.z - z) < 1.2 && at.y > -2.2);

  /** Each stretch begins where the one before it ends. */
  test.each<[string, [number, number, number], Area, [number, number][]]>([
    ['the west bank, from Newport Bridge to the theatre', [46, 2, 24], [40, 22, 100, 190], [[57, 70], [95, 180]]],
    ['the west bank, past the theatre', [95, 1, 180], [92, 178, 150, 345], [[114, 230], [146, 340]]],
    ['the west bank, past the university to George Street Bridge', [146, 1, 340], [140, 338, 165, 500], [[155, 420], [158, 496]]],
    ['the east bank, along the wharf', [190, 2, 28], [184, 24, 252, 192], [[214, 100], [246, 188]]],
    ['the east bank, over the grass', [246, 1, 188], [244, 186, 312, 350], [[270, 250], [299, 342]]],
    ['the east bank, to George Street Bridge', [299, 1, 342], [288, 340, 330, 512], [[299, 420], [316, 504]]],
  ])('walks along %s', (_, start, area, goals) => {
    const { reached } = walkAll(physics, new Vector3(...start), area);
    for (const [x, z] of goals) expect(near(reached, x, z), `${String(x)}, ${String(z)}`).toBe(true);
  }, 120_000);

  test('crosses the footbridge and comes back', () => {
    const { reached, stuck } = walkAll(physics, new Vector3(146, 1, 353), [144, 300, 300, 362]);
    expect(near(reached, 294, 310)).toBe(true);
    const deck = inWorld(placeOf(district, 'riverfront/footbridge'), 73, 3, 0);
    expect(reached.some((at) => at.distanceTo(deck) < 1.5)).toBe(true);
    // From a ledge at the foot of a mast one has to jump.
    expect(stuck.filter(({ y }) => y > -1.2).length).toBeLessThan(3);
  }, 120_000);

  /** Whether a walk gets to a place in the metres of the pitch. */
  const visits = (reached: readonly Vector3[], x: number, y: number, z: number): boolean => {
    const at = inWorld(placeOf(district, 'riverfront/pitch'), x, y, z);
    return reached.some((place) => place.distanceTo(at) < 1.6);
  };

  test('comes through the gates on to the pitch and the terraces, and out again', () => {
    const { reached, stuck } = walkAll(physics, new Vector3(327, 1, 216), [324, 206, 402, 262]);
    expect(visits(reached, 0, 0, -40)).toBe(true);
    expect(visits(reached, 0, 1, -65)).toBe(true);
    expect(visits(reached, -39, 0.7, -40)).toBe(true);
    expect(stuck).toEqual([]);
  }, 120_000);

  test('climbs from the pitch into the east stand and comes down again', () => {
    const start = inWorld(placeOf(district, 'riverfront/pitch'), 30, 1.5, 56);
    const { reached, stuck } = walkAll(physics, start, [420, 320, 452, 362]);
    expect(visits(reached, 42.6, 3.8, 46)).toBe(true);
    expect(stuck).toEqual([]);
  }, 120_000);
});
