import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { isCurrent, keyOf } from '../../tools/assets/build.ts';
import { checkEntries, inside, MANIFEST, readManifest, writeManifest } from '../../tools/assets/manifest.ts';
import type { MaterialEntry, ModelEntry } from '../../tools/assets/schema.ts';

const folder = mkdtempSync(path.join(tmpdir(), 'manifest-'));
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const model: ModelEntry = {
  id: 'bin',
  kind: 'model',
  source: { type: 'blender', script: 'tools/blender/props/bollard.py' },
  licence: 'original',
  author: 'GTA Newport',
  size: [1, 1, 1],
  origin: 'base',
  lods: [{ triangles: 100 }, { triangles: 10 }],
  collider: 'box',
  textures: { max: 1024 },
  output: 'assets/props/bin.glb',
};
const material: MaterialEntry = {
  id: 'slate',
  kind: 'material',
  source: {
    type: 'download',
    page: 'https://example.com/slate',
    files: [{ path: 'color.jpg', url: 'https://example.com/color.jpg', sha256: 'a'.repeat(64) }],
  },
  licence: 'CC0-1.0',
  author: 'Someone',
  tileMetres: 2,
  maps: { color: 'color.jpg', normal: 'normal.jpg', orm: 'orm.jpg' },
  textures: { color: 1024, normal: 1024, orm: 512 },
  output: 'assets/materials/slate',
};

test('valid entries have no problems', () => {
  expect(checkEntries({ assets: [model, material] })).toEqual([]);
});

test.each([
  ['a repeated id', { ...material, id: 'bin' }, /used twice/],
  ['a missing licence', { ...material, licence: '' }, /no licence/],
  ['an output outside assets/', { ...material, output: 'src/slate' }, /output must be in assets/],
  ['an output in the ignored raw folder', { ...material, output: 'assets/raw/slate' }, /outside assets\/raw/],
  ['a size that is not a power of two', { ...material, textures: { color: 1000, normal: 1024, orm: 512 } }, /power of two/],
  ['LODs in the wrong order', { ...model, id: 'b', output: 'assets/b.glb', lods: [{ triangles: 5 }, { triangles: 9 }] }, /fewer triangles/],
  ['a script outside tools/blender/', { ...model, id: 'b', output: 'assets/b.glb', source: { type: 'blender', script: 'x.py' } }, /tools\/blender/],
] as [string, ModelEntry | MaterialEntry, RegExp][])('reports %s', (_, entry, problem) => {
  expect(checkEntries({ assets: [model, entry] }).join('\n')).toMatch(problem);
});

test('paths cannot leave their folder', () => {
  expect(() => inside(folder, '../elsewhere')).toThrow(/outside/);
  expect(inside(folder, 'a/b.png')).toBe(path.join(folder, 'a', 'b.png'));
});

test('writing the committed manifest changes nothing', () => {
  const copy = path.join(folder, 'manifest.json');
  writeManifest(readManifest(), copy);
  expect(readFileSync(copy, 'utf8')).toBe(readFileSync(MANIFEST, 'utf8'));
});

test('the key changes with the entry, but not with the build record', () => {
  const key = keyOf(model);
  expect(keyOf({ ...model, scale: 2 })).not.toBe(key);
  expect(keyOf({ ...model, built: { key: 'x', files: [] } })).toBe(key);
  expect(isCurrent({ ...model, built: { key, files: [] } })).toBe(true);
  expect(isCurrent({ ...model, built: { key: 'old', files: [] } })).toBe(false);
});
