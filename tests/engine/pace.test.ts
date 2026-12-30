import { expect, test } from 'vitest';
import { Pace } from '../../src/engine/pace.ts';

test('the slowest of several counts, until all have ended', () => {
  const pace = new Pace();
  expect(pace.scale).toBe(1);
  const [one, two] = [pace.slow(0.5), pace.slow(0.25)];
  expect(pace.scale).toBe(0.25);
  two();
  two();
  expect(pace.scale).toBe(0.5);
  one();
  expect(pace.scale).toBe(1);
  // Never at a standstill.
  pace.slow(0);
  expect(pace.scale).toBeGreaterThan(0);
});
