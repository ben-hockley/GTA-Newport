import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { isCurrent, keyOf } from '../../tools/assets/build.ts';
import { checkEntries, inside, manifestFiles, readManifest, ROOT, writeManifest } from '../../tools/assets/manifest.ts';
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

test('writing the committed manifests changes nothing, and each landmark folder has its own', () => {
  const root = path.join(folder, 'copy');
  const manifest = readManifest();
  for (const file of manifestFiles()) mkdirSync(path.dirname(path.join(root, path.relative(ROOT, file))), { recursive: true });
  writeManifest(manifest, root);
  expect(manifestFiles(root).map((file) => path.relative(root, file))).toEqual(manifestFiles().map((file) => path.relative(ROOT, file)));
  for (const file of manifestFiles()) expect(readFileSync(path.join(root, path.relative(ROOT, file)), 'utf8'), file).toBe(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  expect(readManifest(root).assets).toEqual(manifest.assets);

  const crane = { ...model, id: 'landmark-crane', output: 'assets/landmarks/example/crane.glb' };
  mkdirSync(path.join(root, 'assets/landmarks/example'));
  writeManifest({ assets: [...manifest.assets, crane] }, root);
  expect(JSON.parse(readFileSync(path.join(root, 'assets/landmarks/example/manifest.json'), 'utf8'))).toEqual({ assets: [crane] });

  writeFileSync(path.join(root, 'assets/landmarks/example/manifest.json'), JSON.stringify({ assets: [model] }));
  expect(() => readManifest(root)).toThrow(/bin is in .*example.*, but belongs in/);
});

test('the key changes with the entry, but not with the build record', () => {
  const key = keyOf(model);
  expect(keyOf({ ...model, scale: 2 })).not.toBe(key);
  expect(keyOf({ ...model, built: { key: 'x', files: [] } })).toBe(key);
  expect(isCurrent({ ...model, built: { key, files: [] } })).toBe(true);
  expect(isCurrent({ ...model, built: { key: 'old', files: [] } })).toBe(false);
});
