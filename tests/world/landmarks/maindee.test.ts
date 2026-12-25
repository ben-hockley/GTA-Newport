import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { terrain } from '../roads/data.ts';
import { type Area, buildSite, inWorld, placeOf, walkAll } from './site.ts';

interface Line { id: string; kind: 'road' | 'rail'; samples: [x: number, z: number, y: number, support: string][] }
const { lines } = JSON.parse(readFileSync('data/terrain/profiles.json', 'utf8')) as { lines: Line[] };
const { assets } = JSON.parse(readFileSync('assets/landmarks/maindee/manifest.json', 'utf8')) as { assets: { id: string; source: { params: Record<string, unknown> } }[] };
const paramsOf = (name: string) => assets.find(({ id }) => id === `maindee-${name}`)?.source.params ?? expect.fail(`no maindee-${name}`);
const samplesOf = (id: string) => lines.find((line) => line.id === id)?.samples ?? expect.fail(`no ${id}`);

/** The height of a line at the point of it that is nearest. */
function heightBeside(samples: Line['samples'], x: number, z: number): number {
  let [best, height] = [Infinity, 0];
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1], samples[i]] as [Line['samples'][number], Line['samples'][number]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const far = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
    if (far < best) [best, height] = [far, a[2] + (b[2] - a[2]) * t];
  }
  return height;
}

let physics: PhysicsWorld;
let district: DistrictFiles;
beforeAll(async () => { ({ physics, district } = await buildSite('maindee')); }, 180_000);

const near = (reached: readonly Vector3[], x: number, z: number, y = -3): boolean => reached.some((at) => Math.hypot(at.x - x, at.z - z) < 1.2 && at.y > y);

describe('George Street Bridge', () => {
  test('lies on its road from end to end', () => {
    const deck = paramsOf('bridge').deck as [number, number][];
    const road = samplesOf('george-bridge');
    const place = placeOf(district, 'maindee/bridge');
    expect(deck.length).toBeGreaterThan(40);
    for (const [along, y] of deck) {
      const { x, z } = inWorld(place, along, 0, 0);
      expect(Math.abs(heightBeside(road, x, z) - y), `${String(along)} m along`).toBeLessThan(0.05);
    }
  });

  test('joins the streets on both banks without a step', () => {
    const [bridge, east] = [samplesOf('george-bridge'), samplesOf('george-east')];
    expect(bridge.at(-1)).toEqual(east[0]);
    const start = bridge[0] ?? expect.fail();
    const others = lines.filter(({ id, samples }) => id !== 'george-bridge' && samples.some(([x, z, y]) => x === start[0] && z === start[1] && Math.abs(y - start[2]) < 0.01));
    expect(others.length).toBeGreaterThan(0);
  });

  // The footways lie between the kerb and the parapet, and the towers stand outside them.
  test.each([['north', -8.6], ['south', 8.6]])('has a clear footway on the %s side, from bank to bank', (_, side) => {
    const place = placeOf(district, 'maindee/bridge');
    const from = inWorld(place, 18, 0, side);
    const to = inWorld(place, 240, 0, side);
    const area: Area = [from.x - 4, Math.min(from.z, to.z) - 3, to.x + 4, Math.max(from.z, to.z) + 3];
    from.y = 3;
    const { reached, stuck } = walkAll(physics, from, area);
    expect(near(reached, to.x, to.z, -1)).toBe(true);
    expect(stuck.filter(({ y }) => y > -1)).toEqual([]);
  }, 120_000);
});

test.each([['chepstow', 'chepstow-1'], ['wharf', 'wharf-road'], ['caerleon', 'caerleon-road-2']])('the railway bridge at %s carries the rails over the street', (name, street) => {
  const place = placeOf(district, `maindee/railway-${name}`);
  const { long, rise, bend } = paramsOf(`railway-${name}`) as { long: number; rise: number; bend: number };
  const rails = samplesOf('main-line');
  for (let x = -long / 2; x <= long / 2; x += 2) {
    const at = inWorld(place, x, rise * x + bend * x * x, 0);
    expect(Math.abs(heightBeside(rails, at.x, at.z) - at.y), `${String(x)} m along`).toBeLessThan(0.12);
  }
  // A double-decker's roof is 4.4 m up.
  expect(place.at[1] - 1.25 - heightBeside(samplesOf(street), place.at[0], place.at[2])).toBeGreaterThan(4.5);
});

describe('someone on foot', () => {
  test.each<[string, [number, number, number], Area, [number, number][]]>([
    ['Chepstow Road, below the railway to Maindee Square', [470, 2, 59], [466, 50, 592, 96], [[524, 73], [586, 77]]],
    ['Wharf Road, below the railway', [545, 1, 235], [540, 120, 592, 240], [[588, 130]]],
    ['Caerleon Road, below the railway', [420, 1, -116], [350, -122, 424, -60], [[356, -63]]],
    ['Victoria Avenue, up to the baths and through the gates', [702, 20, 38], [698, -12, 726, 42], [[713, -8], [717, 22]]],
    ['Chepstow Road, up through the churchyard to St John\'s', [775, 29, 31], [764, -36, 812, 34], [[798, -23]]],
    ['the allotments and the lock-ups, from Wharf Road', [546, 1, 248], [474, 164, 550, 280], [[514, 262], [488, 173.5]]],
    ['the Lysaght Institute, up to its veranda', [574, 1, 645], [571, 604, 602, 652], [[596.5, 624]]],
    ['St Patrick\'s, into its porch', [694, 1, 532], [676, 512, 716, 536], [[698.4, 521.5]]],
    ['the Triangle', [614, 9, 86], [610, 80, 640, 104], [[624, 86.5]]],
  ])('walks along %s', (_, start, area, goals) => {
    const { reached, stuck } = walkAll(physics, new Vector3(...start), area);
    for (const [x, z] of goals) expect(near(reached, x, z), `${String(x)}, ${String(z)}`).toBe(true);
    // On the hill one has to jump down from a doorstep here and there.
    expect(stuck.length).toBeLessThan(3);
  }, 120_000);

  test('finds every landmark on the ground, and not above it', () => {
    for (const { model, at: [x, y, z] } of district.landmarks) {
      if (/bridge|railway|mural/.test(model)) continue;
      expect(Math.abs(terrain.heightAt(x, z) - y), model).toBeLessThan(1.2);
    }
  });
});
