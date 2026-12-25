import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { buildSite, inWorld, placeOf, walkAll } from './site.ts';

test('the old bridge lies on the road that crosses it', async () => {
  const { district } = await buildSite('caerleon');
  const place = placeOf(district, 'north/old-bridge');
  const { assets } = JSON.parse(readFileSync('assets/landmarks/north/manifest.json', 'utf8')) as { assets: { id: string; source: { params: { deck: [number, number][] } } }[] };
  const deck = assets.find(({ id }) => id === 'landmark-caerleon-old-bridge')?.source.params.deck ?? [];
  const { lines } = JSON.parse(readFileSync('data/terrain/profiles.json', 'utf8')) as { lines: { id?: string; samples: [x: number, z: number, y: number, support: string][] }[] };
  const road = lines.find(({ id }) => id === 'caerleon-bridge')?.samples ?? [];
  expect(deck.length).toBeGreaterThan(20);
  for (const [along, y] of deck) {
    const { x, z } = inWorld(place, along, 0, 0);
    const [nearest] = [...road].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
    expect(Math.abs((nearest?.[2] ?? Infinity) - y), `${String(along)} m along`).toBeLessThan(0.1);
  }
}, 30_000);

test('someone on foot gets round Caerleon, and back from everywhere', async () => {
  const { physics, district } = await buildSite('caerleon');
  // From the middle of the arena.
  const { reached, stuck } = walkAll(physics, new Vector3(540.3, 3.4, -651.6), [444, -690, 612, -563]);
  expect(stuck.map((place) => place.toArray().map((value) => Number(value.toFixed(1))))).toEqual([]);
  const visits = (id: string, x: number, y: number, z: number): boolean => {
    const at = inWorld(placeOf(district, `north/${id}`), x, y, z);
    return reached.some((place) => place.distanceTo(at) < 0.9);
  };
  // In the arena, on its bank, under the museum's columns, in a barrack room, at the church's porch and on the quay.
  expect(visits('amphitheatre', 0, 0, 0)).toBe(true);
  expect(visits('amphitheatre', 16, 3.3, 19)).toBe(true);
  expect(visits('museum', 0, 0.6, -2)).toBe(true);
  expect(visits('barracks', -14, 1.1, -15.5)).toBe(true);
  expect(visits('church', -3.6, 0, 8.9)).toBe(true);
  expect(visits('village-quay', 0, 0.08, 6)).toBe(true);
}, 120_000);
