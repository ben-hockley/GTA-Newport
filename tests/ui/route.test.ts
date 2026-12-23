import { expect, test } from 'vitest';
import { city, closestStreet, measureStreet, streetSpot } from '../../src/ui/map/city.ts';
import { Guide } from '../../src/ui/nav/guide.ts';
import { findRoute, type Route } from '../../src/ui/nav/route.ts';

const drivable = city.streets.filter((street) => street.class !== 'pedestrian');

function mustFind(...ends: [number, number, number, number]): Route {
  const route = findRoute(...ends);
  if (!route) throw new Error(`No route for ${ends.join(', ')}`);
  return route;
}

/** Fails unless each part of the route lies on a street that allows its direction. */
function checkLegal({ points }: Route): void {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const legal = drivable.some((street) => {
      const from = streetSpot();
      const to = streetSpot();
      measureStreet(street, a[0], a[1], from);
      measureStreet(street, b[0], b[1], to);
      if (from.distance > 0.01 || to.distance > 0.01) return false;
      return to.along >= from.along ? street.forward : street.backward;
    });
    expect(legal, `${a.join(', ')} to ${b.join(', ')}`).toBe(true);
  }
}

test('there is a legal route between all landmarks', () => {
  for (const a of city.landmarks) {
    for (const b of city.landmarks) checkLegal(mustFind(a.x, a.z, b.x, b.z));
  }
});

test('no route is longer than one with a stop on the way', () => {
  const length = (route: Route): number => route.remaining[0] ?? 0;
  const [a, b] = [city.landmarks[3], city.landmarks[16]];
  if (!a || !b) throw new Error('Too few landmarks');
  const direct = length(mustFind(a.x, a.z, b.x, b.z));
  for (const { points } of drivable) {
    const [x, z] = points[0] ?? [0, 0];
    const stop = length(mustFind(a.x, a.z, x, z)) + length(mustFind(x, z, b.x, b.z));
    expect(stop).toBeGreaterThan(direct - 0.01);
  }
});

test('a route within one street goes straight there', () => {
  // On Newport Bridge, which carries traffic both ways.
  for (const [from, to] of [[60, 150], [150, 60]] as const) {
    const route = mustFind(from, 0, to, 0);
    expect(route.remaining[0]).toBeGreaterThan(80);
    expect(route.remaining[0]).toBeLessThan(100);
  }
});

test('a one-way street is never driven backwards', () => {
  const oneWay = drivable.filter((street) => !street.backward && street.length > 40);
  expect(oneWay.length).toBeGreaterThan(0);
  for (const { points } of oneWay) {
    const [a, b] = [points[0], points.at(-1)];
    if (a && b) checkLegal(mustFind((a[0] + 3 * b[0]) / 4, (a[1] + 3 * b[1]) / 4, a[0], a[1]));
  }
});

test('the guide follows the player, plans again after a wrong turn and stops on arrival', () => {
  const guide = new Guide();
  guide.setWaypoint([-880, 1080], 0, 0);
  const { route } = guide;
  if (!route) throw new Error('No route');
  const whole = guide.distance;
  for (const [x, z] of route.points.slice(0, 4)) guide.update(x, z, 0.1);
  expect(guide.route).toBe(route);
  expect(guide.distance).toBeLessThan(whole);

  // Far away on the other side of the river.
  const spot = streetSpot();
  closestStreet(620, 110, spot);
  guide.update(spot.x, spot.z, 2);
  expect(guide.route).not.toBe(route);
  expect(guide.distance).toBeGreaterThan(whole);

  expect(guide.update(-880, 1075, 0.1)).toBe(true);
  expect(guide.waypoint).toBeUndefined();
});
