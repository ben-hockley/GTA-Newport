import { Quaternion, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay } from '../../../src/engine/physics.ts';
import { BAYS } from '../../../src/vehicles/interaction/bays.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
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

test('a golf buggy gets from the clubhouse to the last tee, up the hole and back, and stands still at every place it is parked', async () => {
  const { physics } = await buildSite('celtic');
  let last = 1;
  const fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
  const run = (seconds: number, each: () => boolean): boolean => {
    for (let i = 0; i < seconds * 60; i++) {
      fleet.step(1 / 60);
      physics.step();
      fleet.settle();
      if (!each()) return true;
    }
    return false;
  };
  const ground = new CastHit();
  const buggies = BAYS.filter(({ model }) => model === 'golf-buggy').map((bay) => {
    // As `parked.system.ts` does.
    const { x, y, z, heading } = bay;
    expect(castRay(physics, { x, y: y + 1.6, z }, { x: 0, y: -1, z: 0 }, 2.6, queryGroups('static'), ground)).toBe(true);
    return fleet.spawn('golf-buggy', { x, y: ground.point.y + 0.02, z }, heading);
  });
  run(1, () => true);
  const parked = buggies.map(({ position }) => new Vector3().copy(position));
  run(8, () => true);
  buggies.forEach(({ position }, i) => {
    expect(new Vector3().copy(position).distanceTo(parked[i] ?? new Vector3()), `number ${String(i)}`).toBeLessThan(0.3);
  });

  const [first, ...others] = buggies;
  // None of them has a wheel over the edge of the paving, where it would be stuck.
  for (const buggy of others) buggy.setControls({ throttle: 1, brake: 0, steer: 0, handbrake: false });
  run(3, () => true);
  others.forEach((buggy, i) => {
    expect(new Vector3().copy(buggy.position).distanceTo(parked[i + 1] ?? new Vector3()), `number ${String(i + 1)}`).toBeGreaterThan(3);
    fleet.remove(buggy.entity);
  });
  if (!first) throw new Error('no buggy');
  const way = [[1029, -729], [1031, -732.5], [1045, -746], [1059, -760], [1080, -776.5], [1090, -778], [1093, -768], [1090, -745], [1080, -716], [1075, -703], [1062, -704], [1050, -712], [1030, -716]] as const;
  let next = 0;
  let steepest = 0;
  let fastest = 0;
  const up = new Vector3();
  const ahead = new Vector3();
  const arrived = run(120, () => {
    const [x, z] = way[next] ?? [0, 0];
    const { position, rotation, speed } = first;
    if (Math.hypot(x - position.x, z - position.z) < 3 && ++next === way.length) return false;
    ahead.set(x, position.y, z).sub(position).applyQuaternion(new Quaternion().copy(rotation).invert());
    const steer = Math.max(-1, Math.min(1, Math.atan2(ahead.x, -ahead.z) * 2));
    first.setControls({ throttle: speed < 7 - 4 * Math.abs(steer) ? 1 : 0, brake: speed > 8 ? 0.5 : 0, steer, handbrake: false });
    steepest = Math.max(steepest, up.set(0, 1, 0).applyQuaternion(rotation).angleTo(new Vector3(0, 1, 0)));
    fastest = Math.max(fastest, speed);
    return true;
  });
  expect(arrived, `stops at ${String(next)}, ${JSON.stringify(first.position)}`).toBe(true);
  // The bank below the clubhouse is 30 degrees steep. Any more than that is the start of a fall.
  expect(steepest).toBeLessThan(0.65);
  expect(fastest).toBeGreaterThan(5);
}, 120_000);
