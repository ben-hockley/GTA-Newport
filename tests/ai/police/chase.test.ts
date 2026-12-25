import { afterEach, describe, expect, test } from 'vitest';
import { police } from '../../../src/engine/police.ts';
import { gameState } from '../../../src/engine/state.ts';
import { Fugitive, PoliceTown } from './town.ts';

let town: PoliceTown;
afterEach(() => { town.close(); });

// Each begins with a patrol car in view. The times of many more drives are in docs/police.md.
describe('at two stars a decent driver gets away', () => {
  test.each([[10, -60, 120], [13, -250, 250]] as const)('drive %i', async (seed, x, z) => {
    town = await PoliceTown.open(x, z);
    const driver = new Fugitive(town, x, z, seed);
    await town.raise(2);
    driver.pilot.vehicle.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: true });
    town.pushes = 'accelerate';
    expect(await town.run(40, () => police.seen)).toBeLessThan(40);
    let seen = 0;
    const seconds = await town.run(240, () => police.level === 0 || gameState.current !== 'playing', () => {
      driver.step();
      if (police.seen) seen++;
    });
    expect(gameState.current).toBe('playing');
    expect(police.level).toBe(0);
    // Not at once either.
    expect(seconds).toBeGreaterThan(30);
    expect(seen / 60).toBeGreaterThan(8);
    expect(town.popped).toEqual([]);
  }, 90_000);
});
