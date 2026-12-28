import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import { crash } from '../../../src/dev/props/crash.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { PROP_LIST, PROPS } from '../../../src/world/props/catalogue.ts';
import { type Placement, PropField } from '../../../src/world/props/field.ts';
import { buildMeshes } from '../../../src/world/props/library.ts';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { terrain } from '../roads/data.ts';
import { buildSite, inWorld, placeOf, walkAll } from './site.ts';

let physics: PhysicsWorld;
let district: DistrictFiles;
beforeAll(async () => { ({ physics, district } = await buildSite('tredegar')); }, 180_000);

const { add } = JSON.parse(readFileSync('data/districts/tredegar/props.json', 'utf8')) as { add: Placement[] };
const near = (reached: readonly Vector3[], x: number, z: number): boolean => reached.some((at) => Math.hypot(at.x - x, at.z - z) < 1.2);
const onGround = (x: number, z: number): Vector3 => new Vector3(x, terrain.heightAt(x, z) + 0.4, z);

describe('the grounds of Tredegar House', () => {
  test('lead on foot from the courts through every garden, and out again', () => {
    const { reached, stuck } = walkAll(physics, onGround(-940, 1078), [-975, 1050, -800, 1178]);
    for (const [name, x, z] of [
      ['the middle court', -910, 1080], ['the orangery garden', -953, 1156], ['the lane', -917, 1150], ['the cedar garden', -902, 1112],
      ['the obelisk', -889.5, 1157], ['the orchard', -835, 1134], ['the car park', -803, 1134], ['the stone circle', -815, 1078],
    ] as const) expect(near(reached, x, z), name).toBe(true);
    expect(stuck.map(({ x, y, z }) => [x, y, z].map(Math.round))).toEqual([]);
  }, 120_000);

  test('have an open way through, from the stable court to the car park, that a van fits', () => {
    let last = 0;
    const fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
    const start = onGround(-947, 1071);
    const van = fleet.spawn('van', start, Math.PI);
    const way = [[-947, 1090], [-947, 1111], [-942, 1121], [-933, 1132], [-924, 1134], [-911, 1134], [-862, 1134], [-812, 1134], [-800, 1134]] as const;
    let next = 0;
    const ahead = new Vector3();
    for (let i = 0; i < 60 * 90 && next < way.length; i++) {
      const [x, z] = way[next] ?? expect.fail();
      ahead.set(x, van.position.y, z).sub(van.position);
      if (Math.hypot(ahead.x, ahead.z) < 4) { next++; continue; }
      ahead.applyQuaternion(new Quaternion().copy(van.rotation).invert());
      const steer = Math.max(-1, Math.min(1, Math.atan2(ahead.x, -ahead.z) * 1.6));
      van.setControls({ throttle: van.speed < 4 ? 0.5 : 0, brake: van.speed > 5 ? 0.4 : 0, steer, handbrake: false });
      fleet.step(1 / 60);
      physics.step();
      fleet.settle();
    }
    const { x, z } = van.position;
    fleet.remove(van.entity);
    expect(next, `it stopped at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(way.length);
  }, 60_000);

  test('have hedges and gates that a car breaks', async () => {
    const gates = add.filter(({ prop }) => prop === 'gate-iron');
    const hedges = add.filter(({ prop, x, z }) => prop.startsWith('hedge') && x > -960 && x < -811 && z > 1100 && z < 1166);
    expect(gates.length).toBeGreaterThanOrEqual(14);
    expect(hedges.length).toBeGreaterThan(80);
    for (const { prop } of [...gates, ...hedges]) expect(PROPS[prop], prop).toHaveProperty('breaks');
    // North through the cedar garden, over its beds and out of its yew hedge.
    const across = add.filter(({ prop, x, z }) => prop.startsWith('hedge') && Math.abs(x + 902) < 4 && z > 1100 && z < 1150);
    const field = new PropField(buildMeshes(PROP_LIST), () => 0);
    field.add(across.map((each) => ({ ...each, x: each.x + 902, z: each.z - 1150 })));
    const run = await crash(field, new Vector3(0, 0, 0), 16);
    let broken = 0;
    run.world.events.on('death', () => broken++);
    for (let i = 0; i < 60 * 8; i++) run.step();
    expect(broken).toBeGreaterThanOrEqual(3);
    expect(run.car.position.z).toBeLessThan(-46);
  });
});

test.each([
  ['the house', 'tredegar/house', 0, 3.2], ['the school', 'tredegar/school', 0, 8.5], ['the shops', 'tredegar/parade', 4, 4], ['the factory', 'tredegar/inmos', 53.5, 0],
] as const)('one can walk up to the door of %s and away again', (_, model, x, z) => {
  const place = placeOf(district, model);
  const door = inWorld(place, x, 0, z);
  const { reached, stuck } = walkAll(physics, onGround(door.x, door.z), [door.x - 14, door.z - 14, door.x + 14, door.z + 14]);
  expect(reached.length).toBeGreaterThan(200);
  expect(stuck.map((at) => [at.x, at.y, at.z].map(Math.round))).toEqual([]);
}, 60_000);

test('nobody gets lost in the courts at Duffryn', () => {
  const place = placeOf(district, 'tredegar/duffryn');
  const from = inWorld(place, 0, 0, 12);
  const { reached, stuck } = walkAll(physics, onGround(from.x, from.z), [from.x - 60, from.z - 40, from.x + 12, from.z + 45]);
  const back = inWorld(place, 0, 0, -34);
  expect(near(reached, back.x, back.z)).toBe(true);
  expect(stuck.map((at) => [at.x, at.y, at.z].map(Math.round))).toEqual([]);
}, 120_000);
