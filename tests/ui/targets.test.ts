import { expect, test } from 'vitest';
import names from '../../data/map/names.json' with { type: 'json' };
import { STANDS } from '../../src/gameplay/activities/stands.ts';
import { PLACES, wayOf } from '../../src/gameplay/places/places.ts';
import { city } from '../../src/ui/map/city.ts';
import { closestTarget, targetsOf } from '../../src/ui/map/targets.ts';
import { Guide } from '../../src/ui/nav/guide.ts';
import { placeCard } from '../../src/ui/pause/card.ts';

const position = { x: 100, y: 0, z: 50 };

test('every shop, garage, safehouse and landmark says what one can do there, in a sentence or two of its own', () => {
  const all = [...city.landmarks, ...PLACES];
  for (const { id, description } of all) {
    expect(description, id).toMatch(/^[A-Z].*\.$/);
    expect(description.length, id).toBeGreaterThan(30);
    expect(description.length, id).toBeLessThanOrEqual(110);
    expect(description.match(/[.!?](?= |$)/g)?.length, id).toBeLessThanOrEqual(2);
    // What the places of the real city are called stays out of the game.
    for (const [real, { english }] of Object.entries(names)) if (real !== english) expect(description, id).not.toContain(real);
  }
  expect(new Set(all.map(({ description }) => description)).size).toBe(all.length);
});

test('a place can be the destination, and something that moves only has a name', () => {
  const [shop, police] = targetsOf([], [
    { kind: 'weapons', label: 'Bang to Rights', description: 'Guns.', position },
    { kind: 'police', label: 'Police', position },
  ]);
  expect(shop).toMatchObject({ name: 'Bang to Rights', description: 'Guns.', fixed: true, door: true });
  expect(shop?.about).toMatch(/^Weapon shop, ./);
  expect(police).toMatchObject({ name: 'Police', description: undefined, about: 'Police', fixed: false });
});

test('an activity says its medal in words too', () => {
  const [none, silver] = targetsOf([], [
    { kind: 'jump', label: 'A jump', medal: 'none', position },
    { kind: 'race', label: 'A race', medal: 'silver', position },
  ]);
  expect(none).toMatchObject({ medal: 'none', fixed: true });
  expect(none?.about).toMatch(/^Stunt jump.* · No medal yet$/);
  expect(silver?.about).toMatch(/^Street race.* · Silver medal$/);
});

test('a job says how to start it, and the way leads to its car', () => {
  for (const target of targetsOf([], Object.values(STANDS))) {
    expect(target).toMatchObject({ fixed: true, door: true });
    expect(target.description).toMatch(/hold Z .*\.$/);
    const guide = new Guide();
    guide.setWaypoint([target.x, target.z], 0, 40, target.door);
    const [x, z] = guide.route?.points.at(-1) ?? expect.fail('No route');
    expect(Math.hypot(x - target.x, z - target.z), target.name).toBeLessThan(30);
  }
});

test('of markers that overlap, the closest counts', () => {
  const targets = targetsOf([], [
    { kind: 'garage', label: 'Near', position },
    { kind: 'clothes', label: 'Far', position: { x: 106, y: 0, z: 50 } },
  ]);
  expect(closestTarget(targets, 101, 50, 20)?.name).toBe('Near');
  expect(closestTarget(targets, 104, 50, 20)?.name).toBe('Far');
  expect(closestTarget(targets, 160, 50, 20)).toBeUndefined();
});

test('the card is always on the map and never over its marker', () => {
  const card = { width: 300, height: 170 };
  for (const map of [{ width: 1400, height: 800 }, { width: 560, height: 640 }]) {
    for (let x = 0; x <= map.width; x += 20) {
      for (let y = 0; y <= map.height; y += 20) {
        const { left, top } = placeCard(x, y, card, map, 30);
        const where = `${String(x)}, ${String(y)}`;
        expect(left, where).toBeGreaterThanOrEqual(8);
        expect(top, where).toBeGreaterThanOrEqual(8);
        expect(left + card.width, where).toBeLessThanOrEqual(map.width - 8);
        expect(top + card.height, where).toBeLessThanOrEqual(map.height - 8);
        expect(x > left && x < left + card.width && y > top && y < top + card.height, where).toBe(false);
      }
    }
  }
});

test.each(PLACES)('the way to $id leads to its door, not only to the nearest street', ({ x, z, heading }) => {
  const out = wayOf(heading);
  const door = [x + out.x, z + out.z] as const;
  const guide = new Guide();
  guide.setWaypoint(door, -480, -70, true);
  const { route } = guide;
  const [endX, endZ] = route?.points.at(-1) ?? expect.fail('No route');
  const walk = Math.hypot(endX - door[0], endZ - door[1]);
  // Along the street to its end, and then on foot. `update` returns true on arrival.
  let arrived = false;
  for (const [atX, atZ] of route?.points ?? []) arrived ||= guide.update(atX, atZ, 0.1);
  expect(arrived).toBe(walk < 10);
  if (!arrived) expect(guide.distance).toBeCloseTo(walk, 0);
  for (let left = walk; left > 11; left -= 2) {
    const share = left / walk;
    expect(guide.update(door[0] + (endX - door[0]) * share, door[1] + (endZ - door[1]) * share, 2)).toBe(false);
    expect(guide.waypoint).toBe(door);
    expect(guide.distance).toBeLessThan(walk + 1);
  }
  arrived ||= guide.update(...door, 0.1);
  expect(arrived).toBe(true);
  expect(guide.waypoint).toBeUndefined();
});
