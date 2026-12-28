import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import signs from '../../../src/world/buildings/signs.json' with { type: 'json' };
import kit from '../../../assets/characters/kit.json' with { type: 'json' };
import { CLOTHES } from '../../../src/gameplay/places/goods.ts';
import { markerOf, PLACES } from '../../../src/gameplay/places/places.ts';

interface Door {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly sign?: string;
}

function doorsOf(district: string): readonly Door[] {
  const spots = JSON.parse(readFileSync(new URL(`../../../data/districts/${district}/spots.json`, import.meta.url), 'utf8')) as { readonly doors?: readonly Door[]; readonly spawns: readonly Door[] };
  return [...(spots.doors ?? []), ...spots.spawns];
}

describe('the places', () => {
  test('there are three safehouses, one garage, and shops for everything in more than one part of the city', () => {
    const count = (kind: string): number => PLACES.filter((place) => place.kind === kind).length;
    expect(count('home')).toBe(3);
    expect(count('garage')).toBe(1);
    expect(count('respray')).toBe(2);
    const shops = PLACES.filter((place) => place.kind === 'shop');
    for (const goods of ['weapons', 'clothes']) expect(new Set(shops.filter(({ sells }) => sells === goods).map(({ district }) => district)).size).toBeGreaterThan(1);
    expect(new Set(PLACES.map(({ id }) => id)).size).toBe(PLACES.length);
    expect(PLACES.filter((place) => markerOf(place) === 'clothes')).toHaveLength(3);
    expect(PLACES.filter((place) => markerOf(place) === 'weapons')).toHaveLength(3);
  });

  test.each(PLACES.filter((place) => place.kind === 'shop'))('$id is a door under its own sign', ({ district, sign, x, y, z, heading }) => {
    expect(signs.some(({ id }) => id === sign)).toBe(true);
    const door = doorsOf(district).find((each) => each.sign === sign && Math.hypot(each.x - x, each.z - z) < 1);
    expect(door).toBeDefined();
    expect(Math.abs((door?.y ?? 0) - y)).toBeLessThan(0.3);
    expect(Math.cos((door?.heading ?? 0) - heading)).toBeGreaterThan(0.99);
  });

  test.each(PLACES.filter((place) => place.kind === 'home' && place.id !== 'suite'))('$id is a door', (place) => {
    if (place.kind !== 'home') return;
    const door = doorsOf(place.district).find(({ x, z }) => Math.hypot(x - place.x, z - place.z) < 1);
    expect(door).toBeDefined();
    expect(Math.cos((door?.heading ?? 0) - place.heading)).toBeGreaterThan(0.99);
  });

  test('no two of them can be used from one spot', () => {
    for (const [i, a] of PLACES.entries()) for (const b of PLACES.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(9);
  });
});

test('every garment in the shops is a piece of the kit that the player can wear', () => {
  const pieces = JSON.stringify(kit);
  for (const { piece } of CLOTHES) expect(pieces).toContain(`"${piece}"`);
  expect(new Set(CLOTHES.map(({ id }) => id)).size).toBe(CLOTHES.length);
});
