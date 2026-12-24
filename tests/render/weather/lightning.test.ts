import { expect, test } from 'vitest';
import { pulse } from '../../../src/render/weather/lightning.ts';

test('a flash is short, never brighter than full, and has at most three pulses in any second', () => {
  const values = Array.from({ length: 300 }, (_, i) => pulse(i / 100));
  expect(pulse(-1)).toBe(0);
  expect(pulse(Infinity)).toBe(0);
  expect(Math.max(...values)).toBeLessThanOrEqual(1);
  expect(Math.max(...values)).toBeGreaterThan(0.6);
  expect(values.slice(141).every((value) => value === 0)).toBe(true);
  const peaks = values.filter((value, i) => value > (values[i - 1] ?? 0) && value >= (values[i + 1] ?? 0));
  expect(peaks.length).toBeLessThanOrEqual(3);
});
