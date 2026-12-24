/**
 * Nobody watches the roads for half an hour. `SOAK=1 npx vitest run soak` runs all of it, in several places. CI has less
 * time and runs three minutes.
 */
import { describe, expect, it } from 'vitest';
import { createNetwork, overlap, Town, Watcher } from './town.ts';

const FULL = process.env.SOAK === '1';
const MINUTES = FULL ? 30 : 3;
const PLACES = [
  { name: 'Old Green in the rush hour', x: 0, z: 0, hours: 17.5 },
  { name: 'Maindee in the afternoon', x: 560, z: 180, hours: 15 },
  { name: 'the M4 and Brynglas in the morning', x: -60, z: -300, hours: 8 },
  { name: 'Pill at noon', x: -60, z: 800, hours: 12 },
];

describe.concurrent('half an hour of traffic', () => {
  for (const [seed, { name, x, z, hours }] of (FULL ? PLACES : PLACES.slice(0, 1)).entries()) {
    it(`keeps moving at ${name}`, { timeout: 900_000 }, async () => {
      const town = await Town.create(createNetwork(), seed + 1);
      const watcher = new Watcher(x, z);
      watcher.playerX = 1e6;
      const population = town.fill(watcher, hours, seed + 50);
      const met = new Set<string>();
      let [longest, step, moving, samples, took] = [0, 0, 0, 0, 0];
      const { cars } = town.simulation;
      const simulate = town.simulation.step.bind(town.simulation);
      town.simulation.step = (dt): void => {
        const start = performance.now();
        simulate(dt);
        took += performance.now() - start;
      };
      town.run(MINUTES * 60, () => {
        watcher.angle += 0.0004;
        if (step++ % 12 !== 0) return;
        cars.forEach((a, i) => {
          longest = Math.max(longest, a.stuck);
          moving += a.mood === 'drives' && a.v > 1 ? 1 : 0;
          samples += a.mood === 'drives' ? 1 : 0;
          for (let k = 0; k < i; k++) {
            const b = cars[k];
            if (b && overlap(a, b) > 0.15) met.add(`${String(b.number)}/${String(a.number)}`);
          }
        });
      });
      console.info(`${name}: ${String(population.driving)} cars, ${String(met.size)} crashes, longest wait ${longest.toFixed(0)} s, ${((100 * moving) / samples).toFixed(0)}% moving, ${(took / step).toFixed(3)} ms a step`);
      expect(population.driving).toBeGreaterThan(FULL ? 20 : 50);
      // Less than one crash in five minutes.
      expect(met.size).toBeLessThanOrEqual(MINUTES / 5);
      // Nobody waits for ever, and most cars are on the move.
      expect(longest).toBeLessThan(120);
      expect(moving / samples).toBeGreaterThan(0.45);
    });
  }
});
