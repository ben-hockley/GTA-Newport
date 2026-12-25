/** A district made of nothing but data files, in `example/`. docs/districts.md explains it. */
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { readFar, readLandmarks, readNear } from '../../../src/world/districts/built.ts';
import { unpack } from '../../../src/world/districts/pack.ts';
import { gather } from '../../../src/world/landmarks/gather.ts';
import { checked } from '../../../src/world/props/districts.ts';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { buildSite } from '../landmarks/site.ts';

let physics: PhysicsWorld;
let example: DistrictFiles;
beforeAll(async () => { ({ physics, district: example } = await buildSite('example', 'tests/world/districts/example')); }, 60_000);

const packed = (name: string) => unpack(example.binaries[name] ?? expect.fail(name));
const heightAt = (x: number, z: number): number => 30 - (physics.castRay(new RAPIER.Ray({ x, y: 30, z }, { x: 0, y: -1, z: 0 }), 60, true)?.timeOfImpact ?? Infinity);

test('its plan becomes buildings, ground, props and marked places', () => {
  expect([example.dropped, example.misplaced, example.layout.clashes]).toEqual([[], [], []]);
  expect(example.layout.placed.length).toBeGreaterThan(5);
  const props = checked(JSON.parse(example.files['props.json'] ?? '') as object, 'props.json');
  expect(props.add).toEqual([{ prop: 'bench-timber', x: -30, z: 850, turn: 0 }]);
  const { spawns, doors, parking } = example.spots;
  expect([spawns.length, parking.length]).toEqual([1, 8]);
  expect(doors.length).toBeGreaterThan(5);
  // The street that is not on the map: houses on one line, their doors on its pavement and a way to walk past them.
  const houses = example.layout.placed.filter(({ id }) => id === 'back-street');
  expect(houses).toHaveLength(3);
  expect(houses.every(({ plot }) => Math.abs(plot.z - 800) < 0.01)).toBe(true);
  expect(doors.filter(({ row }) => row === 'back-street').every(({ z }) => z > 799)).toBe(true);
  expect(example.spots.footpaths?.map(({ id, points }) => [id, points.length])).toEqual([['back-street', 2]]);
  // Nothing of the centre's own.
  expect(parking.every(({ where }) => where === 'yard')).toBe(true);
});

test('the game can stand on it and bump into it', () => {
  const near = readNear(packed('near.bin'));
  expect(near.ground.map(({ paving }) => paving)).toEqual(['asphalt-worn']);
  expect(heightAt(-30, 855)).toBeCloseTo(example.ground.heightAt(-30, 855), 1);
  // The wall and the statue.
  expect(heightAt(-90, 857)).toBeGreaterThan(example.ground.heightAt(-90, 857) + 1.5);
  expect(heightAt(-30, 840)).toBeGreaterThan(example.ground.heightAt(-30, 840) + 2);
});

test('it can be seen from far away, and costs little there', () => {
  const far = readFar(packed('far.bin'));
  const [flat] = far.parts;
  expect(flat?.index.length).toBeGreaterThan(0);
  expect(flat?.index.length).toBeLessThan(600);
  expect(flat?.colour).toHaveLength(flat?.position.length ?? 0);
  expect(far.meta.area).toMatchObject({ minX: -91, maxX: -10 });
  const simplest = readLandmarks(packed('landmarks.bin'));
  const { sets, shadow, standing } = gather(example.landmarks.map((place) => ({ place, levels: [simplest.get(place.model) ?? []] })), true);
  expect(sets.length).toBeGreaterThan(0);
  expect(shadow).toBeUndefined();
  expect(standing[0]?.low[0]).toBeGreaterThan(-34);
  expect(standing[0]?.high[0]).toBeLessThan(-26);
});
