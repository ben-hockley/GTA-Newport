import { expect, test } from 'vitest';
import { DECAL_NAMES, MATERIAL_NAMES, materials } from '../../../src/engine/materials.ts';
import catalogue from '../../../src/render/materials/catalogue.json' with { type: 'json' };
import { ALBEDO_RANGE, LIBRARY } from '../../../src/render/materials/library.ts';
import { tilingNoise } from '../../../src/render/materials/noise.ts';
import { readManifest } from '../../../tools/assets/manifest.ts';
import type { MaterialEntry } from '../../../tools/assets/schema.ts';

const assets = new Map(
  readManifest()
    .assets.filter((asset): asset is MaterialEntry => asset.kind === 'material')
    .map((asset) => [asset.id, asset]),
);

const linear = (hex: string): number => {
  const c = parseInt(hex, 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (color: string): number =>
  0.2126 * linear(color.slice(1, 3)) +
  0.7152 * linear(color.slice(3, 5)) +
  0.0722 * linear(color.slice(5, 7));

test('every material name has textures and an up-to-date measurement', () => {
  for (const name of MATERIAL_NAMES) {
    const asset = assets.get(name);
    if (!asset || asset.source.type === 'blender')
      throw new Error(`${name} is not in assets/manifest.json`);
    const measured = catalogue.materials[name];
    const hint = `${name}: run node tools/materials/measure.ts`;
    expect(measured.source, hint).toBe(asset.source.files[0]?.sha256.slice(0, 12));
    expect(measured.tileMetres, hint).toBe(asset.tileMetres);
    expect(measured.colorSize, hint).toBe(asset.textures.color);
  }
});

test.each(MATERIAL_NAMES)('%s has a believable average albedo', (name) => {
  const { albedo, family } = LIBRARY[name];
  const [low, high] = ALBEDO_RANGE[family];
  expect(luminance(albedo)).toBeGreaterThanOrEqual(low);
  expect(luminance(albedo)).toBeLessThanOrEqual(high);
});

test.each(MATERIAL_NAMES)('%s has the shared texel density', (name) => {
  const asset = assets.get(name);
  if (!asset) throw new Error('missing');
  const wanted = LIBRARY[name].family === 'roof' ? 256 : 512;
  const ratio = asset.textures.color / asset.tileMetres / wanted;
  // Sizes are powers of two, so the density cannot be exact.
  expect(ratio).toBeGreaterThan(1 / 1.5);
  expect(ratio).toBeLessThan(1.5);
});

test('decals have their own places in the atlas', () => {
  const { cells, size } = catalogue.decals;
  expect(Object.keys(cells).toSorted()).toEqual([...DECAL_NAMES].toSorted());
  const taken = new Set<number>();
  for (const { name, at } of assets.get('decals')?.atlas ?? []) {
    expect(cells[name as keyof typeof cells], 'run node tools/materials/measure.ts').toEqual(at);
    const [x, y, width, height] = at;
    expect(x + width).toBeLessThanOrEqual(size);
    expect(y + height).toBeLessThanOrEqual(size);
    // Every fourth pixel is enough to find an overlap of 4 pixels or more.
    for (let row = Math.ceil(y / 4); row * 4 < y + height; row++) {
      for (let column = Math.ceil(x / 4); column * 4 < x + width; column++) {
        const spot = row * 4096 + column;
        if (taken.has(spot)) throw new Error(`${name} overlaps another decal`);
        taken.add(spot);
      }
    }
  }
});

test('the noise repeats without a seam and is the same every time', () => {
  const size = 64;
  const noise = tilingNoise(size, 4, 3, 0.6, 5);
  expect(tilingNoise(size, 4, 3, 0.6, 5)).toEqual(noise);
  expect(tilingNoise(size, 4, 3, 0.6, 6)).not.toEqual(noise);
  const step = (a: number, b: number): number => Math.abs((noise[a] ?? 0) - (noise[b] ?? 0));
  let inside = 0;
  let across = 0;
  for (let y = 0; y < size; y++) {
    across = Math.max(across, step(y * size, y * size + size - 1));
    for (let x = 1; x < size; x++) inside = Math.max(inside, step(y * size + x, y * size + x - 1));
  }
  expect(across).toBeLessThanOrEqual(inside * 1.5);
});

test('asking before the game has started explains itself', () => {
  expect(() => materials.get('red-brick')).toThrow(/in init or later/);
});
