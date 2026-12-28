import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import signs from '../../../src/world/buildings/signs.json' with { type: 'json' };
import kit from '../../../assets/characters/kit.json' with { type: 'json' };
import { CLOTHES } from '../../../src/gameplay/places/goods.ts';
import { generateBuilding } from '../../../src/world/buildings/generate.ts';
import { placementOf } from '../../../src/world/buildings/merge.ts';
import type { Plot } from '../../../src/world/buildings/plot.ts';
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

  test('the gun shops are one chain, and nobody else has its sign', () => {
    const guns = PLACES.filter((place) => place.kind === 'shop').filter(({ sells }) => sells === 'weapons');
    for (const { name, sign } of guns) expect([name, sign]).toEqual(['Bang to Rights', 'bang-to-rights']);
    const hung = ['centre', 'maindee', 'stowhill', 'pill', 'riverfront'].flatMap(doorsOf).filter(({ sign }) => sign === 'bang-to-rights');
    expect(hung).toHaveLength(guns.length);
  });

  // The displays of `fronts.ts` lie just in front of the glass, so they must follow the building.
  test.each(PLACES.filter((place) => place.kind === 'shop').filter(({ sells }) => sells === 'weapons'))('the goods of $id hang in its window', ({ district, x, y, z, window }) => {
    const plots = JSON.parse(readFileSync(new URL(`../../../data/districts/${district}/buildings.json`, import.meta.url), 'utf8')) as readonly Plot[];
    const plot = plots.find(({ sign }) => sign === 'bang-to-rights') ?? expect.fail();
    const parts = new Set<string>();
    const nothing = { width: 0, height: 0, margin: 0, near: [] };
    const kit = Object.assign(new Map<string, typeof nothing>(), { get: (name: string) => { parts.add(name); return nothing; } });
    const { features, windows } = generateBuilding(plot, 0, kit);
    expect(features.get('shop state')).toBe('open');
    // An old front, with the paint of the others.
    expect([...parts]).toContain('stallriser');
    expect(features.get('shop')).toBe('bang-to-rights #1e2022');
    const { right, out, origin } = placementOf(plot);
    const door = (x - origin[0]) * right[0] + (z - origin[2]) * right[1];
    const glass = windows.filter((pane) => pane.group === 'shop' && pane.z === -0.15);
    expect(glass).toHaveLength(1);
    const [{ x: middle, width } = { x: 0, width: 0 }] = glass;
    expect(window?.[0]).toBeCloseTo(middle - width / 2 - door, 1);
    expect(window?.[1]).toBeCloseTo(middle + width / 2 - door, 1);
    expect((x - origin[0]) * out[0] + (z - origin[2]) * out[1]).toBeCloseTo(0.7, 1);
    expect(Math.abs(plot.y - y)).toBeLessThan(0.04);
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
