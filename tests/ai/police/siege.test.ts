import { afterEach, expect, test } from 'vitest';
import { people } from '../../../src/engine/people.ts';
import { police } from '../../../src/engine/police.ts';
import { gameState } from '../../../src/engine/state.ts';
import { Fugitive, PoliceTown, Runner } from './town.ts';

let town: PoliceTown;
afterEach(() => { town.close(); });

const shoot = (): void => {
  town.world.events.emit('shotFired', { shooter: town.world.player, weapon: 'pistol', origin: town.at, direction: { x: 0, y: 0, z: 1 }, audibleRadius: 100 });
};
const flying = (): boolean => {
  let found = false;
  town.world.each('mapMarker', ({ label }) => { found ||= label === 'Police helicopter'; });
  return found;
};
/** Milliseconds that the police take in a step, on average. The slowest computer that runs the tests may need more. */
const mean = (): number => town.costs.reduce((sum, cost) => sum + cost, 0) / town.costs.length;

test('at six stars armed officers and a helicopter come for someone on foot, and nobody appears in view', async () => {
  town = await PoliceTown.open(-60, 120);
  const runner = new Runner(town, 4);
  await town.raise(6);
  const roles = new Set<string>();
  const create = people.create.bind(people);
  people.create = (options) => {
    roles.add(options.role ?? 'civilian');
    return create(options);
  };
  let [flew, most] = [false, 0];
  await town.run(60, () => gameState.current !== 'playing', (i) => {
    if (i % 240 === 0) shoot();
    runner.step(4.6);
    flew ||= flying();
    most = Math.max(most, police.officers.size);
  });
  people.create = create;
  expect(roles).toContain('armedPolice');
  expect(town.fired.length).toBeGreaterThan(10);
  expect(town.fired).not.toContain(town.world.player);
  expect(flew).toBe(true);
  // Those on board count too.
  expect(most).toBeLessThanOrEqual(19);
  expect(town.popped).toEqual([]);
  expect(mean()).toBeLessThan(4);
}, 90_000);

test('at six stars a driver meets road blocks, and nothing appears in view', async () => {
  town = await PoliceTown.open(-250, 250);
  const driver = new Fugitive(town, -250, 250, 1);
  await town.raise(6);
  let most = 0;
  await town.run(60, () => gameState.current !== 'playing' || !town.car, () => {
    driver.step();
    most = Math.max(most, town.cars.length);
  });
  expect(most).toBeGreaterThan(4);
  expect(town.popped).toEqual([]);
  expect(mean()).toBeLessThan(4);
}, 90_000);
