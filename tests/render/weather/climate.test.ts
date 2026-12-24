import { expect, test } from 'vitest';
import type { Weather } from '../../../src/engine/events.ts';
import { Climate, KINDS } from '../../../src/render/weather/climate.ts';

/** One fixed step of the game, in game hours. */
const STEP = 1 / 60 / 120;
const run = (climate: Climate, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) climate.advance(STEP);
};

test('over many days it is mostly cloudy, often wet and seldom clear', () => {
  const climate = new Climate('brokenCloud', 7);
  const hours: Record<Weather, number> = { clear: 0, brokenCloud: 0, overcast: 0, drizzle: 0, heavyRain: 0, fog: 0, storm: 0 };
  const total = 24 * 400;
  for (let hour = 0; hour < total; hour += 0.1) {
    climate.advance(0.1);
    hours[climate.weather] += 0.1;
  }
  const share = (...names: Weather[]): number => names.reduce((sum, name) => sum + hours[name], 0) / total;
  expect(share('brokenCloud', 'overcast')).toBeGreaterThan(0.5);
  expect(share('drizzle', 'heavyRain', 'storm')).toBeGreaterThan(0.2);
  expect(share('drizzle', 'heavyRain', 'storm')).toBeLessThan(0.4);
  expect(share('clear')).toBeLessThan(0.15);
  for (const name of Object.keys(hours) as Weather[]) expect(hours[name], name).toBeGreaterThan(0);
});

test('the same seed gives the same weather', () => {
  const list = (seed: number): Weather[] => {
    const climate = new Climate('brokenCloud', seed);
    return Array.from({ length: 200 }, () => {
      climate.advance(0.5);
      return climate.weather;
    });
  };
  expect(list(3)).toEqual(list(3));
  expect(list(3)).not.toEqual(list(4));
});

test('streets soak in about a minute of heavy rain and take several to dry', () => {
  const climate = new Climate('overcast');
  climate.held = true;
  climate.set('heavyRain');
  run(climate, 30);
  expect(climate.wetness).toBeGreaterThan(0.1);
  expect(climate.wetness).toBeLessThan(0.7);
  run(climate, 60);
  expect(climate.wetness).toBe(1);

  climate.set('overcast');
  run(climate, 60);
  expect(climate.rain).toBeLessThan(0.01);
  expect(climate.wetness).toBeGreaterThan(0.8);
  run(climate, 500);
  expect(climate.wetness).toBe(0);
});

test('drizzle never soaks the streets fully', () => {
  const climate = new Climate('overcast');
  climate.held = true;
  climate.set('drizzle');
  run(climate, 400);
  expect(climate.wetness).toBe(KINDS.drizzle.soak);
});

test('nothing jumps while the weather turns', () => {
  const climate = new Climate('clear');
  climate.held = true;
  climate.set('storm');
  let { rain, visibility, roadGrip } = climate;
  for (let i = 0; i < 60 * 90; i++) {
    climate.advance(STEP);
    expect(Math.abs(climate.rain - rain)).toBeLessThan(0.01);
    expect(Math.abs(climate.visibility / visibility - 1)).toBeLessThan(0.02);
    expect(Math.abs(climate.roadGrip - roadGrip)).toBeLessThan(0.002);
    ({ rain, visibility, roadGrip } = climate);
  }
  expect(roadGrip).toBeCloseTo(0.68, 2);
  expect(new Climate('clear').roadGrip).toBe(1);
  expect(new Climate('fog').visibility).toBeLessThan(200);
});

test('news comes at the start and while values move, and then stops', () => {
  const climate = new Climate('overcast');
  climate.held = true;
  expect(climate.news()).toMatchObject({ weather: 'overcast', wetness: 0, roadGrip: 1 });
  run(climate, 5);
  expect(climate.news()).toBeUndefined();

  climate.set('heavyRain');
  let count = 0;
  let last = NaN;
  for (let i = 0; i < 60 * 120; i++) {
    climate.advance(STEP);
    const news = climate.news();
    if (!news) continue;
    count++;
    last = news.wetness;
  }
  expect(count).toBeGreaterThan(20);
  expect(count).toBeLessThan(400);
  expect(last).toBe(1);
  run(climate, 5);
  expect(climate.news()).toBeUndefined();
});

test('a sleep turns the weather at most once and lets the streets settle', () => {
  const climate = new Climate('heavyRain', 5);
  climate.advance(9);
  expect(Object.keys(KINDS.heavyRain.next)).toContain(climate.weather);
  expect(climate.wetness).toBe(KINDS[climate.weather].soak);
});
