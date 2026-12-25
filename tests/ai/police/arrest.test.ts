import { afterEach, expect, test } from 'vitest';
import { police } from '../../../src/engine/police.ts';
import { gameState } from '../../../src/engine/state.ts';
import { PoliceTown } from './town.ts';

let town: PoliceTown;
afterEach(() => { town.close(); });

/** Seconds until the arrest, or Infinity. */
const wait = (seconds: number): Promise<number> => town.run(seconds, () => gameState.current === 'arrested');

test('someone who stands still is arrested by unarmed officers', async () => {
  town = await PoliceTown.open(20, 330);
  await town.raise(2);
  const seconds = await wait(60);
  expect(seconds).toBeGreaterThan(5);
  expect(seconds).toBeLessThan(60);
  expect(town.fired).toEqual([]);
  expect(town.popped).toEqual([]);
  expect(town.cars.length).toBeGreaterThan(0);
  expect(police.officers.size).toBeLessThanOrEqual(4);
}, 60_000);

test('a driver who is stuck and keeps the foot down is pulled out', async () => {
  town = await PoliceTown.open(60, 60);
  town.drive(60, 60).vehicle.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: true });
  town.pushes = 'accelerate';
  await town.raise(2);
  expect(await wait(80)).toBeLessThan(80);
  expect(town.car).toBeUndefined();
  expect(town.down.has(town.world.player)).toBe(true);
}, 60_000);
