import { existsSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { fetchPacked, pack, unpack } from '../../../src/world/districts/pack.ts';
import { borderPoints } from '../../../tools/map/geometry.ts';
import { claimOf, trespasses } from '../../../tools/districts/borders.ts';
import { buildDistrict, DISTRICTS, districtIds } from '../../../tools/districts/files.ts';

const ids = districtIds();
const has = (id: string, ...names: string[]): boolean => names.some((name) => existsSync(`${DISTRICTS}/${id}/${name}`));

describe.each(ids.filter((id) => has(id, 'plan.json', 'landmarks.json')))('%s', (id) => {
  test('the generated files are up to date', async () => {
    const { files, binaries } = await buildDistrict(id);
    const again = `run \`node tools/districts/build.ts ${id}\``;
    for (const [name, text] of Object.entries(files)) {
      expect(readFileSync(`${DISTRICTS}/${id}/${name}`, 'utf8').replaceAll('\r\n', '\n') === text, `${name} is old: ${again}`).toBe(true);
    }
    for (const [name, bytes] of Object.entries(binaries)) {
      const [made, kept] = [unpack(bytes), unpack(inflateRawSync(readFileSync(`${DISTRICTS}/${id}/${name}`)))];
      expect(kept.meta, `${name} is old: ${again}`).toEqual(made.meta);
      for (const [list, values] of Object.entries(made.lists)) {
        // Computers may round the last digit differently.
        const old = kept.lists[list];
        expect(old?.length === values.length && values.every((value, i) => Math.abs(value - (old[i] ?? 0)) <= 1), `${name}, ${list} is old: ${again}`).toBe(true);
      }
    }
  }, 60_000);
});

test('districts keep out of each other', () => {
  const claims = ids.map((id) => claimOf(id));
  expect(claims.flatMap((a, i) => claims.slice(i + 1).flatMap((b) => [...trespasses(a, b), ...trespasses(b, a).filter((problem) => !problem.includes(' both pave '))]))).toEqual([]);
}, 60_000);

test('a trespass is told with both districts and the place', () => {
  const square = (x: number): [number, number][] => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];
  const paved = new Set(Array.from({ length: 20 }, (_, i) => `${String(i)},4`));
  const a = { id: 'pill', outlines: [{ what: 'a building' as const, corners: square(0) }], paved };
  const b = { id: 'docks', outlines: [{ what: 'a reserved place' as const, corners: square(8) }], paved };
  expect(trespasses(a, b)).toEqual(['a building of pill stands in a reserved place of docks at 13, 5', 'pill and docks both pave 20 square metres, such as the one at 10, 4']);
  expect(trespasses(a, { id: 'docks', outlines: [{ what: 'a building', corners: square(10) }], paved: new Set() })).toEqual([]);
});

test('the numbers of a file come back as they were', async () => {
  const values = [0, -1, 5_000_000, -15_500_000, 7, 8, 9, 2_000_000_000 - 1, 3];
  const { meta, lists } = unpack(pack({ name: 'Pîl' }, { a: { values, size: 3 }, none: { values: [], size: 1 } }));
  expect(meta).toEqual({ name: 'Pîl' });
  expect(Array.from(lists.a ?? [])).toEqual(values);
  expect(lists.none).toHaveLength(0);
  await expect(fetchPacked('data:text/plain,abc')).rejects.toThrow();
});

test('every district on the map has a border to fall back on', () => {
  const read = (name: string): never => JSON.parse(readFileSync(`data/map/${name}.json`, 'utf8')) as never;
  const map = { districts: read('districts'), river: read('river'), roads: read('roads'), landmarks: read('landmarks'), rail: read('rail') };
  for (const { border } of (map.districts as { districts: { border: string[] }[] }).districts) expect(borderPoints(border, map).length).toBeGreaterThan(3);
});
