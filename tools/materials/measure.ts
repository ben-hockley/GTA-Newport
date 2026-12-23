/**
 * node tools/materials/measure.ts
 *
 * Measures the source of every material in assets/manifest.json and writes what the game needs to
 * know about it to src/render/materials/catalogue.json. Run it after adding a material or changing
 * the decals; `npm test` fails if you forget. Run `npm run assets` first, because it reads the
 * downloads in assets/raw/.
 */
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { inside, rawFolder, readManifest, ROOT } from '../assets/manifest.ts';
import type { MaterialEntry } from '../assets/schema.ts';

const LINEAR = Float64Array.from({ length: 256 }, (_, value) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

const round = (value: number): number => Number(value.toFixed(4));

async function channels(file: string): Promise<{ data: Buffer; count: number }> {
  const { data, info } = await sharp(file).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, count: info.channels };
}

async function mean(file: string, channel: number): Promise<number> {
  const { data, count } = await channels(file);
  let sum = 0;
  for (let i = channel % count; i < data.length; i += count) sum += data[i] ?? 0;
  return sum / (data.length / count) / 255;
}

async function measure(asset: MaterialEntry) {
  const raw = (file: string): string => {
    const full = inside(rawFolder(asset), file);
    if (!existsSync(full)) throw new Error(`${path.relative(ROOT, full)} is missing. Run npm run assets -- --force ${asset.id}`);
    return full;
  };
  const { data, count } = await channels(raw(asset.maps.color));
  const sum = [0, 0, 0];
  const histogram = new Uint32Array(1024);
  const pixels = data.length / count;
  for (let i = 0; i < data.length; i += count) {
    const r = LINEAR[data[i] ?? 0] ?? 0;
    const g = LINEAR[data[i + 1] ?? 0] ?? 0;
    const b = LINEAR[data[i + 2] ?? 0] ?? 0;
    sum[0] = (sum[0] ?? 0) + r;
    sum[1] = (sum[1] ?? 0) + g;
    sum[2] = (sum[2] ?? 0) + b;
    const bin = Math.min(1023, Math.floor((0.2126 * r + 0.7152 * g + 0.0722 * b) * 1024));
    histogram[bin] = (histogram[bin] ?? 0) + 1;
  }
  const percentile = (share: number): number => {
    let seen = 0;
    const bin = histogram.findIndex((amount) => (seen += amount) >= share * pixels);
    return round((bin + 0.5) / 1024);
  };
  const { orm } = asset.maps;
  const [roughness, metalness] =
    typeof orm === 'string'
      ? await Promise.all([mean(raw(orm), 1), mean(raw(orm), 2)])
      : [await mean(raw(orm.roughness), 0), orm.metalness === undefined ? 0 : await mean(raw(orm.metalness), 0)];
  return {
    /** Changes when the picture does. */
    source: asset.source.type === 'blender' ? '' : (asset.source.files[0]?.sha256.slice(0, 12) ?? ''),
    tileMetres: asset.tileMetres,
    colorSize: asset.textures.color,
    mean: sum.map((value) => round(value / pixels)),
    darkest: percentile(0.05),
    lightest: percentile(0.95),
    roughness: round(roughness),
    metalness: round(metalness),
  };
}

const assets = readManifest().assets.filter((asset): asset is MaterialEntry => asset.kind === 'material');
const surfaces = await Promise.all(
  assets.filter(({ atlas }) => !atlas).map(async (asset) => [asset.id, await measure(asset)] as const),
);
const decals = assets.find(({ atlas }) => atlas);
const catalogue = {
  materials: Object.fromEntries(surfaces),
  decals: {
    pixelsPerMetre: decals ? decals.textures.color / decals.tileMetres : 0,
    size: decals?.textures.color ?? 0,
    cells: Object.fromEntries((decals?.atlas ?? []).map(({ name, at }) => [name, at])),
  },
};
const json = JSON.stringify(catalogue, null, 2).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, numbers: string) => `[${numbers.replace(/\s+/g, ' ')}]`);
writeFileSync(path.join(ROOT, 'src/render/materials/catalogue.json'), `${json}\n`);
console.log(`Measured ${String(surfaces.length)} materials`);
