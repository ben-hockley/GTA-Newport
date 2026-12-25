/**
 * Someone stands at the roadside for half an hour and touches nothing. Cars near them are in full physics, as in the
 * game. `SOAK=1 npx vitest run soak` runs all of it, in several places. CI has less time and runs two minutes.
 */
import { describe, expect, it } from 'vitest';
import { createNetwork, overlap, Town, Watcher } from './town.ts';

const FULL = process.env.SOAK === '1';
const MINUTES = FULL ? 30 : 2;
const PLACES = [
  { name: 'Old Green in the rush hour', x: 0, z: 30, hours: 17.5 },
  { name: 'Maindee in the afternoon', x: 560, z: 180, hours: 15 },
  { name: 'the M4 in the morning', x: -60, z: -300, hours: 8 },
  { name: 'Pill at noon', x: -60, z: 800, hours: 12 },
];

describe('half an hour of traffic', () => {
  for (const [seed, { name, x, z, hours }] of (FULL ? PLACES : PLACES.slice(0, 1)).entries()) {
    it(`keeps moving at ${name}`, { timeout: 900_000 }, async () => {
      const town = await Town.create(createNetwork(), seed + 1, true);
      // Three of them stand in the way, a few metres after the roundabout.
      town.stand([['hatchback', -6.05, 1.15, 37.6, Math.PI + 0.225], ['saloon', -8.2, 1.1, 47.2, Math.PI + 0.225], ['van', -10.1, 1.06, 56, Math.PI + 0.225]]);
      const watcher = new Watcher(x, z);
      const population = town.fill(watcher, hours, seed + 50);
      const { simulation } = town;
      const { cars } = simulation;
      const met = new Set<string>();
      const freed = new Set<number>();
      let [crashes, longest, step, moving, samples, took] = [0, 0, 0, 0, 0, 0];
      let last = -Infinity;
      simulation.hooks.crash = (car): void => {
        // Both cars feel it, and it takes a moment.
        if (town.seconds - last > 1.5) crashes++;
        last = town.seconds;
        simulation.stop(car, 3);
      };
      const simulate = simulation.step.bind(simulation);
      simulation.step = (dt): void => {
        const start = performance.now();
        simulate(dt);
        took += performance.now() - start;
      };
      town.run(MINUTES * 60, () => {
        watcher.angle += 0.0004;
        if (step++ % 12 !== 0) return;
        cars.forEach((a, i) => {
          if (a.freed > 0) freed.add(a.number);
          if (a.mood !== 'drives') return;
          longest = Math.max(longest, a.stuck);
          moving += a.v > 1 ? 1 : 0;
          samples++;
          for (let k = 0; k < i; k++) {
            const b = cars[k];
            if (b && overlap(a, b) > 0.15) met.add(`${String(b.number)}/${String(a.number)}`);
          }
        });
      });
      console.info(
        `${name}: ${String(population.driving)} cars, ${String(population.real)} in full physics, ${String(met.size)} pairs touched, ${String(crashes)} crashes, ` +
          `${String(freed.size)} pulled out of jams, longest wait ${longest.toFixed(0)} s, ${((100 * moving) / samples).toFixed(0)}% moving, ${(took / step).toFixed(3)} ms a step`,
      );
      town.dispose();
      expect(population.driving).toBeGreaterThan(FULL ? 20 : 50);
      // Less than one crash in five minutes, but the short run may have one: at that rate every third has. A pulled-out car does not count.
      expect(Math.max(met.size - freed.size, crashes)).toBeLessThanOrEqual(Math.max(1, MINUTES / 5));
      // Nobody waits for ever, and most cars are on the move.
      expect(longest).toBeLessThan(120);
      expect(moving / samples).toBeGreaterThan(0.45);
    });
  }
});
