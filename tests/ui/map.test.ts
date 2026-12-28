import { expect, test } from 'vitest';
import { headingOf, Projection } from '../../src/ui/hud/projection.ts';
import { areaAt, city, closestStreet, splitName, streetSpot } from '../../src/ui/map/city.ts';

test('the minimap puts every landmark within 2 m of its place in the world, at any heading', () => {
  const projection = new Projection();
  const scale = 1.3;
  for (const heading of [0, 0.7, Math.PI / 2, -2.4]) {
    projection.set(-40, 75, heading, scale, 130, 130);
    for (const { x, z } of city.landmarks) {
      // Worked out separately from the matrix: distance and compass bearing from the player.
      const distance = Math.hypot(x + 40, z - 75);
      const bearing = Math.atan2(x + 40, 75 - z) - heading;
      const right = (projection.x(x, z) - 130) / scale;
      const up = (130 - projection.y(x, z)) / scale;
      expect(Math.hypot(right - distance * Math.sin(bearing), up - distance * Math.cos(bearing))).toBeLessThan(1e-6);
    }
  }
});

test('what the camera faces is up on the minimap', () => {
  const half = Math.PI / 4;
  // A quarter turn to the left about +y, from north to west.
  const west = headingOf({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, 0);
  expect(west).toBeCloseTo(-Math.PI / 2);
  const projection = new Projection();
  projection.set(0, 0, west, 1, 0, 0);
  expect(projection.x(-10, 0)).toBeCloseTo(0);
  expect(projection.y(-10, 0)).toBeCloseTo(-10);
  // Straight down has no heading.
  expect(headingOf({ x: -Math.sin(half), y: 0, z: 0, w: Math.cos(half) }, 1.5)).toBe(1.5);
});

test('road numbers are split from names', () => {
  expect(splitName('B4591 Newport Bridge')).toEqual({ number: 'B4591', english: 'Newport Bridge' });
  expect(splitName('M4')).toEqual({ number: 'M4', english: '' });
  expect(splitName('Bridge Street')).toEqual({ number: undefined, english: 'Bridge Street' });
});

test('finds the street and district the player is in', () => {
  const spot = streetSpot();
  closestStreet(110, 4, spot);
  expect(spot.street?.english).toBe('Port City Bridge');
  expect(spot.street?.welsh).toBe('Pont Dinas Borthladd');
  expect(spot.distance).toBeLessThan(10);
  expect(areaAt(-70, 110)?.english).toBe('City centre');
});

test('knows the size of every roundabout', () => {
  expect(city.roundabouts.length).toBeGreaterThan(5);
  const green = city.roundabouts.find(({ x, z }) => x === 0 && z === 0);
  expect(green).toMatchObject({ radius: 22, island: 12.5, class: 'primary' });
});

test('every street with a name has a Welsh one', () => {
  const missing = city.streets.filter(({ english, welsh }) => english !== '' && !welsh);
  expect(missing.map(({ english }) => english)).toEqual([]);
});
