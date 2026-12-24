import { expect, test } from 'vitest';
import { HIGH_WATER, LOW_WATER } from '../../../src/world/terrain/format.ts';
import { readTide, Tide, TIDE_HOURS, tideLevel, tideStream } from '../../../src/world/water/tide.ts';

const hours = Array.from({ length: 24 * 20 * 4 }, (_, i) => i / 20);

test('the tide goes from low to high water and back about twice a day', () => {
  const levels = hours.map((h) => tideLevel(0, h));
  expect(Math.max(...levels)).toBeCloseTo(HIGH_WATER, 3);
  expect(Math.min(...levels)).toBeCloseTo(LOW_WATER, 3);
  expect(HIGH_WATER - LOW_WATER).toBe(6);
  expect(tideLevel(0, 3)).toBeCloseTo(tideLevel(0, 3 + TIDE_HOURS), 6);
  // No jump at midnight.
  expect(tideLevel(0, 24)).toBeCloseTo(tideLevel(1, 0), 6);
});

test('the river runs out while the tide falls and in while it rises', () => {
  for (const h of hours) {
    const rising = tideLevel(0, h + 0.05) - tideLevel(0, h - 0.05);
    if (rising < -0.1) expect(tideStream(0, h)).toBeGreaterThan(0.2);
    if (rising > 0.1) expect(tideStream(0, h)).toBeLessThan(0.1);
  }
});

test('the level glides between game minutes and jumps with the clock', () => {
  const tide = new Tide();
  tide.set(0, 9.6);
  const before = tide.level;
  let last = before;
  for (let i = 0; i < 300; i++) {
    tide.advance(1 / 60);
    expect(Math.abs(tide.level - last)).toBeLessThan(0.002);
    last = tide.level;
  }
  expect(tide.level).toBeCloseTo(tideLevel(0, 9.6), 2);
  tide.set(0, 13.7);
  expect(tide.level).toBeCloseTo(tideLevel(0, 13.7), 6);
});

test('the address can stop the tide', () => {
  const tide = new Tide();
  tide.hold(readTide('high') ?? 0);
  tide.set(0, 13.7);
  expect(tide.level).toBe(HIGH_WATER);
  tide.hold(readTide('low') ?? 1);
  expect(tide.level).toBe(LOW_WATER);
  expect(readTide('0.5')).toBe(0.5);
  expect(readTide(null)).toBeUndefined();
  expect(readTide('soon')).toBeUndefined();
});
