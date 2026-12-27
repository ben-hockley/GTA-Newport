import { expect, test } from 'vitest';
import { standsLevel } from '../../../src/vehicles/interaction/parked.system.ts';
import { ProvingGround } from '../physics/proving-ground.ts';

const bay = { model: 'saloon', x: 0, y: 0, z: 0, heading: 0 };

test('a bay stays empty when a wheel would be on a wall or over an edge', async () => {
  const { physics } = await ProvingGround.create();
  expect(standsLevel(physics, bay)).toBe(true);
  expect(standsLevel(physics, { ...bay, model: 'motorbike', heading: 1 })).toBe(true);
  const ground = await ProvingGround.create();
  // The wall of Alacrity House, 0.9 m high, under the back wheels.
  ground.box('concrete', [9, 0.45, 0.13], [0, 0.45, 1.39]);
  ground.physics.step();
  expect(standsLevel(ground.physics, bay)).toBe(false);
  expect(standsLevel(ground.physics, { ...bay, z: -3 })).toBe(true);
  // Off the side of a deck.
  ground.box('concrete', [3, 0.1, 6], [30, 3, 0]);
  ground.physics.step();
  expect(standsLevel(ground.physics, { ...bay, x: 30, y: 3.1 })).toBe(true);
  expect(standsLevel(ground.physics, { ...bay, x: 32.6, y: 3.1 })).toBe(false);
});

test('a hill is no reason to leave a bay empty', async () => {
  const { physics } = await ProvingGround.create('asphalt', 0.12);
  for (const heading of [0, Math.PI / 2, 2.5]) expect(standsLevel(physics, { ...bay, heading })).toBe(true);
});
