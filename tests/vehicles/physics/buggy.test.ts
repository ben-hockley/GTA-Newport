import { BufferGeometry } from 'three/webgpu';
import { expect, it } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { terrain } from '../../world/roads/data.ts';
import { controls, KMH, lean, ProvingGround } from './proving-ground.ts';

const ORIGIN = { x: 0, y: 0.02, z: 0 };

it('the golf buggy is slow, stops short and does not tip over', async () => {
  const ground = await ProvingGround.create('grass');
  const buggy = ground.fleet.spawn('golf-buggy', ORIGIN, 0);
  buggy.setControls(controls({ throttle: 1 }));
  const seconds = ground.run(15, () => buggy.speed < 28 * KMH);
  expect(seconds).toBeLessThan(8);
  ground.run(15);
  expect(buggy.speed).toBeGreaterThan(30 * KMH);
  expect(buggy.speed).toBeLessThan(42 * KMH);
  let most = 0;
  buggy.setControls(controls({ throttle: 1, steer: 1 }));
  ground.run(4, () => ((most = Math.max(most, lean(buggy))), true));
  expect(most).toBeLessThan(15);
  buggy.setControls(controls({ brake: 1 }));
  expect(ground.run(5, () => buggy.speed > 0.2)).toBeLessThan(3.5);
});

it('the golf buggy climbs the banks of the course, and holds on them', async () => {
  const ground = await ProvingGround.create('grass', 0.25);
  const buggy = ground.fleet.spawn('golf-buggy', ORIGIN, 0);
  buggy.setControls(controls({ throttle: 1 }));
  ground.run(8);
  expect(buggy.speed).toBeGreaterThan(3);
  buggy.setControls(controls({ brake: 1 }));
  ground.run(3);
  const { z } = buggy.position;
  buggy.setControls(controls());
  ground.run(5);
  expect(Math.abs(buggy.position.z - z)).toBeLessThan(0.2);
});

it.each(['golf-buggy', 'hatchback'])('a %s that is put down across a slope can drive off', async (model) => {
  const physics = await createPhysicsWorld();
  addGround(physics, terrain, new BufferGeometry());
  physics.step();
  let last = 0;
  const fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
  // Beside the last tee of the golf course. A new vehicle used to hang in the air there for good.
  const [x, z] = [1090.6, -775.8];
  const vehicle = fleet.spawn(model, { x, y: terrain.heightAt(x, z) + 0.02, z }, (195 * Math.PI) / 180);
  for (let i = 0; i < 240; i++) {
    if (i === 60) vehicle.setControls(controls({ throttle: 1 }));
    fleet.step(1 / 60);
    physics.step();
    fleet.settle();
  }
  expect(Math.hypot(vehicle.position.x - x, vehicle.position.z - z)).toBeGreaterThan(3);
});
