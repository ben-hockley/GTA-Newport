import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { DROP } from '../../../src/gameplay/health/respawn.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay } from '../../../src/engine/physics.ts';
import { terrain } from '../roads/data.ts';
import { buildSite, inWorld, placeOf, type Walk, walkAll } from './site.ts';

const { physics, district } = await buildSite('stowhill');

const GROUND = queryGroups('static');

/** Whether nothing on the way hides `to`, but for what stands within `near` metres of it. */
function sees(world: PhysicsWorld, from: Vector3, to: Vector3, near: number): boolean {
  const way = to.clone().sub(from);
  const distance = way.length() - near;
  return !castRay(world, from, way.normalize(), distance, GROUND, new CastHit());
}
const eye = (x: number, z: number, above = 1.7): Vector3 => new Vector3(x, terrain.heightAt(x, z) + above, z);

test('the clock tower shows from the station, the M4 and the centre, over the roofs between', async () => {
  const centre = await buildSite('centre');
  const clock = inWorld(placeOf(district, 'stowhill/civic'), 0, 46, -7.5);
  const shows = (from: Vector3): boolean => [physics, centre.physics].every((world) => sees(world, from, clock, 9));
  // Queensway at the station's doors, the end of Newport Bridge at Old Green, and High Street.
  for (const [name, x, z] of [['station', -190, -46], ['Old Green', 10, -6], ['High Street', -118, 122]] as const) expect(shows(eye(x, z)), name).toBe(true);
  const { lines } = JSON.parse(readFileSync('data/terrain/profiles.json', 'utf8')) as { lines: { id?: string; samples: [x: number, z: number, y: number][] }[] };
  const drivers = lines.filter(({ id }) => id?.startsWith('m4-')).flatMap(({ samples }) => samples).filter(([x, z]) => Math.hypot(x - clock.x, z - clock.z) < 420);
  expect(drivers.length).toBeGreaterThan(50);
  expect(drivers.filter(([x, z, y]) => shows(new Vector3(x, y + 1.4, z))).length / drivers.length).toBeGreaterThan(0.5);
}, 60_000);

test('the lookout on Stow Hill shows the river and the Transporter Bridge', () => {
  const from = inWorld(placeOf(district, 'stowhill/lookout'), 0, 1.7, 1);
  expect(sees(physics, from, new Vector3(158, 70, 1230), 1), 'the bridge').toBe(true);
  expect(sees(physics, from, new Vector3(400, 4, 850), 1), 'the river').toBe(true);
});

test('the ambulance leaves the player outside the hospital, under the open sky', () => {
  const doors = inWorld(placeOf(district, 'stowhill/hospital'), 36, 0, 4);
  expect(Math.hypot(DROP.x - doors.x, DROP.z - doors.z)).toBeLessThan(16);
  const hit = new CastHit();
  expect(castRay(physics, new Vector3(DROP.x, DROP.y, DROP.z), new Vector3(0, -1, 0), 60, GROUND, hit)).toBe(true);
  expect(Math.abs(DROP.y - hit.distance - 9)).toBeLessThan(0.4);
});

const visitor = (reached: readonly Vector3[]) => (id: string, x: number, y: number, z: number): boolean => {
  const at = inWorld(placeOf(district, `stowhill/${id}`), x, y, z);
  return reached.some((place) => place.distanceTo(at) < 0.9);
};
/** Places without a way out. Someone wedged in a corner, with open ground within a stride, can step or turn out of it. */
const traps = ({ reached, stuck }: Walk): Vector3[] => {
  const shut = new Set(stuck);
  return stuck.filter((place) => !reached.some((other) => !shut.has(other) && Math.abs(other.y - place.y) < 0.4 && Math.hypot(other.x - place.x, other.z - place.z) < 0.8));
};
const list = (places: readonly Vector3[]): number[][] => places.map((place) => place.toArray().map((value) => Number(value.toFixed(1))));

test('someone on foot gets round Belle Vue Park, and back from everywhere', () => {
  const park = walkAll(physics, eye(-357, 610, 1), [-425, 605, -290, 860]);
  expect(list(traps(park))).toEqual([]);
  const visits = visitor(park.reached);
  expect(visits('terrace', 0, 0, 14)).toBe(true);
  expect(visits('terrace', 0, -3.3, 24)).toBe(true);
  expect(visits('terrace', 12, -5, 50)).toBe(true);
  expect(visits('terrace', 0, -7.15, 63)).toBe(true);
  expect(visits('gates', 0, 0, 0)).toBe(true);
}, 120_000);

test('someone on foot gets round St Woolos and the hospital, and back from everywhere', () => {
  const church = walkAll(physics, eye(-380, 325, 1), [-392, 296, -284, 390]);
  expect(list(traps(church))).toEqual([]);
  const hospital = walkAll(physics, new Vector3(DROP.x, 9.6, DROP.z), [-290, 535, -175, 640]);
  expect(list(traps(hospital))).toEqual([]);
  // Up the steps to Friars Road.
  expect(visitor(hospital.reached)('steps', 0, 0, 0.4)).toBe(true);
}, 120_000);
