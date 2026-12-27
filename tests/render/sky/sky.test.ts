import { expect, test } from 'vitest';
import { EventBus } from '../../../src/engine/events.ts';
import { moonDirection, moonPhase, sunDirection } from '../../../src/render/sky/astronomy.ts';
import { clearSky } from '../../../src/render/sky/atmosphere.ts';
import { Clock, SEASONS } from '../../../src/render/sky/clock.ts';
import { createLook, readLook } from '../../../src/render/sky/look.ts';
import { createCloudNoise, equalise, NOISE_SIZE } from '../../../src/render/sky/noise.ts';

const DEGREES = 180 / Math.PI;
const vector = (): { x: number; y: number; z: number } => ({ x: 0, y: 0, z: 0 });
const sunHeight = (hours: number, date: number): number =>
  Math.asin(sunDirection(hours, date, vector()).y) * DEGREES;

function listen(clock: Clock): { hours: number; day: number }[] {
  const events = new EventBus();
  const heard: { hours: number; day: number }[] = [];
  events.on('timeChanged', ({ hours, day }) => heard.push({ hours, day }));
  clock.connect(events);
  return heard;
}


test('a day takes 48 minutes unless it is set to something else', () => {
  const clock = new Clock();
  clock.set(0);
  for (let i = 0; i < 48 * 60 * 60; i++) clock.advance(1 / 60);
  expect(clock.total).toBeCloseTo(24, 5);

  clock.set(0, 0);
  clock.dayMinutes = 24;
  clock.advance(60);
  expect(clock.hours).toBeCloseTo(1, 9);
});

test('the time is sent once at the start, then every game minute, and at once after a jump', () => {
  const clock = new Clock();
  clock.set(9);
  const heard = listen(clock);
  clock.advance(1 / 60);
  expect(heard).toHaveLength(1);
  // A game minute takes two seconds. The hour starts one step early because of the call above.
  for (let i = 0; i < 60 * 20; i++) clock.advance(1 / 60);
  expect(heard).toHaveLength(11);

  clock.set(17.5);
  expect(heard.at(-1)).toEqual({ hours: 17.5, day: 0 });
  clock.skip(8);
  expect(heard.at(-1)).toEqual({ hours: 1.5, day: 1 });
});

test('the hour stays below 24 and the day goes up at midnight', () => {
  const clock = new Clock();
  clock.set(23.99);
  const heard = listen(clock);
  for (let i = 0; i < 60 * 5; i++) clock.advance(1 / 60);
  expect(clock.day).toBe(1);
  expect(clock.hours).toBeLessThan(0.1);
  expect(heard.every(({ hours }) => hours >= 0 && hours < 24)).toBe(true);
});

test("the sun follows Newport's: east in the morning, south at noon, and higher in summer", () => {
  const morning = sunDirection(8, SEASONS.spring, vector());
  expect(morning.x).toBeGreaterThan(0.5);
  const noon = sunDirection(12.2, SEASONS.spring, vector());
  expect(noon.z).toBeGreaterThan(0.5);
  expect(Math.abs(noon.x)).toBeLessThan(0.01);
  // 90 degrees minus the latitude, plus or minus the tilt of the Earth.
  expect(sunHeight(12.2, SEASONS.summer)).toBeCloseTo(61.8, 0);
  expect(sunHeight(12.2, SEASONS.winter)).toBeCloseTo(15, 0);
  expect(sunHeight(0, SEASONS.summer)).toBeLessThan(-10);
  // Sunrise on 21 June is at about 03:55 GMT and sunset on 21 December at about 16:05.
  expect(Math.abs(sunHeight(3.95, SEASONS.summer))).toBeLessThan(1.5);
  expect(Math.abs(sunHeight(16.05, SEASONS.winter))).toBeLessThan(1.5);
});

test('a full moon stands opposite the sun', () => {
  let day = 0;
  while (Math.abs(moonPhase(0, day) - 0.5) > 0.02) day++;
  const sun = sunDirection(0, SEASONS.autumn, vector());
  const moon = moonDirection(0, day, SEASONS.autumn, vector());
  expect(sun.x * moon.x + sun.y * moon.y + sun.z * moon.z).toBeLessThan(-0.98);
});

test('the calculated sky is blue overhead at noon, red at sunset and dark at night', () => {
  const air = { rayleigh: 1.1, mie: 0.006, mieG: 0.76 };
  const at = (height: number) => ({ x: Math.cos(height / DEGREES), y: Math.sin(height / DEGREES), z: 0 });
  const noon = clearSky({ x: 0, y: 1, z: 0 }, at(40), air, [0, 0, 0]);
  expect(noon[2]).toBeGreaterThan(noon[0] * 3);
  const sunset = clearSky(at(2), at(1), air, [0, 0, 0]);
  expect(sunset[0]).toBeGreaterThan(sunset[2] * 3);
  expect(clearSky(at(2), at(-20), air, [0, 0, 0])).toEqual([0, 0, 0]);
});

test('light changes smoothly through the day in every season', () => {
  const before = createLook();
  const after = createLook();
  for (const date of Object.values(SEASONS)) {
    for (let minute = 0; minute < 24 * 60; minute++) {
      const read = (at: number, into: typeof before) =>
        readLook(sunHeight(at / 60, date), 0.5 - 0.5 * Math.sin(((at / 60) / 24) * 2 * Math.PI), into);
      read(minute, before);
      read(minute + 1, after);
      const where = `${String(minute)} min on day ${String(date)}`;
      expect(Math.abs(Math.log2(after.exposure / before.exposure)), where).toBeLessThan(0.05);
      // What a white surface shows, after exposure.
      const shown = ({ sun, zenith, exposure, fill }: typeof before) => (sun[1] / Math.PI + zenith[1] * fill) * exposure;
      expect(Math.abs(shown(after) - shown(before)), where).toBeLessThan(0.03);
    }
  }
});

test('cloud patterns are always the same and cover what they are asked to', () => {
  const noise = createCloudNoise();
  expect(noise).toHaveLength(NOISE_SIZE * NOISE_SIZE * 4);
  expect(createCloudNoise()).toEqual(noise);
  let covered = 0;
  for (let i = 0; i < noise.length; i += 4) if ((noise[i] ?? 0) > 255 * 0.7) covered++;
  expect(covered / (NOISE_SIZE * NOISE_SIZE)).toBeCloseTo(0.3, 1);
  expect([...equalise(Float32Array.of(5, -1, 2))]).toEqual([1, 0, 0.5]);
}, 20_000);
