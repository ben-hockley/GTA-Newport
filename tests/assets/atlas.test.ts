import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { composeAtlas } from '../../tools/assets/atlas.ts';
import { rawFolder, sha256 } from '../../tools/assets/manifest.ts';
import type { AtlasCell, MaterialEntry } from '../../tools/assets/schema.ts';

const asset: MaterialEntry = {
  id: 'atlas-test',
  kind: 'material',
  source: { type: 'download', page: 'https://example.com', files: [] },
  licence: 'original',
  author: 'test',
  tileMetres: 1,
  maps: { color: 'atlas/color.png', normal: 'atlas/normal.png', orm: 'atlas/orm.png' },
  textures: { color: 64, normal: 64, orm: 64 },
  output: 'assets/materials/atlas-test',
};
// Ignored by git, like every download.
const folder = rawFolder(asset);

beforeAll(async () => {
  mkdirSync(folder, { recursive: true });
  // Red on the left half, see-through blue on the right.
  const data = Uint8Array.from({ length: 32 * 32 * 4 }, (_, i) => {
    const left = Math.floor(i / 4) % 32 < 16;
    return (left ? [200, 0, 0, 255] : [0, 0, 200, 0])[i % 4] ?? 0;
  });
  writeFileSync(path.join(folder, 'red.png'), await sharp(data, { raw: { width: 32, height: 32, channels: 4 } }).png().toBuffer());
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

test('a cell keeps its place, its opacity and a margin, and fills what is hidden with its own colour', async () => {
  const relative = 'assets/raw/atlas-test/red.png';
  const art = { path: relative, sha256: sha256(readFileSync(path.join(folder, 'red.png'))) };
  const cell: AtlasCell = { name: 'red', at: [16, 0, 44, 44], art };
  await composeAtlas(asset, [cell]);
  const { data } = await sharp(path.join(folder, 'atlas/color.png')).raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number): number[] => [...data.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4)];
  expect(at(26, 20)).toEqual([200, 0, 0, 255]);
  expect(at(52, 20)[3]).toBe(0);
  expect(at(52, 20)[0]).toBeGreaterThan(150);
  expect(at(18, 20)[3]).toBe(0);
  expect(at(4, 20)).toEqual([0, 0, 0, 0]);

  await expect(composeAtlas(asset, [{ ...cell, at: [40, 0, 44, 44] }])).rejects.toThrow(/outside the atlas/);
  await expect(composeAtlas(asset, [{ ...cell, art: { ...art, sha256: 'x' } }])).rejects.toThrow(/not the file/);
});
