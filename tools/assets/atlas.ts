import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { inside, rawFolder, ROOT, sha256 } from './manifest.ts';
import type { AtlasCell, MaterialEntry } from './schema.ts';

/** Empty pixels inside each cell's edge, so that neighbours do not bleed into it from a distance. */
const MARGIN = 6;

type Pixels = Uint8Array<ArrayBuffer>;

async function read(image: string | Uint8Array, cell: AtlasCell, width: number, height: number): Promise<Buffer> {
  const picture = sharp(image).toColourspace('srgb').ensureAlpha();
  if (cell.crop) {
    const { width: w, height: h } = await sharp(image).metadata();
    const [x, y, cw, ch] = cell.crop;
    picture.extract({
      left: Math.round(x * w),
      top: Math.round(y * h),
      width: Math.round(cw * w),
      height: Math.round(ch * h),
    });
  }
  return picture.resize(width, height, { fit: 'fill' }).raw().toBuffer();
}

function calibrate(picture: Buffer, { gain, saturation }: NonNullable<AtlasCell['tone']>): void {
  for (let i = 0; i < picture.length; i += 4) {
    const [r = 0, g = 0, b = 0] = picture.subarray(i, i + 3);
    const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    for (const [k, value] of [r, g, b].entries()) {
      picture[i + k] = Math.min(255, Math.max(0, (grey + (value - grey) * saturation) * gain));
    }
  }
}

function readArt(art: NonNullable<AtlasCell['art']>): Uint8Array {
  const data = readFileSync(inside(ROOT, art.path));
  if (sha256(data) !== art.sha256) throw new Error(`${art.path} is not the file the manifest describes`);
  return data;
}

/** The colour of the visible part. It fills the see-through part, which would otherwise darken the edges. */
function averageColor(color: Buffer, alpha: (i: number) => number): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < color.length; i += 4) {
    const a = alpha(i);
    sum[0] += (color[i] ?? 0) * a;
    sum[1] += (color[i + 1] ?? 0) * a;
    sum[2] += (color[i + 2] ?? 0) * a;
    weight += a;
  }
  const divide = (value: number): number => Math.round(value / Math.max(weight, 1));
  return [divide(sum[0]), divide(sum[1]), divide(sum[2])];
}

/** Puts an atlas together and writes it as the files its `maps` name. */
export async function composeAtlas(asset: MaterialEntry, cells: AtlasCell[]): Promise<void> {
  const size = asset.textures.color;
  const { maps } = asset;
  if (typeof maps.orm !== 'string') throw new Error('an atlas needs one packed orm map');
  const raw = (file: string): string => inside(rawFolder(asset), file);
  const color: Pixels = new Uint8Array(size * size * 4);
  const normal: Pixels = new Uint8Array(size * size * 4);
  const orm: Pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < color.length; i += 4) {
    normal.set([128, 128, 255, 255], i);
    orm.set([255, 217, 0, 255], i);
  }

  for (const cell of cells) {
    const [left, top, width, height] = cell.at;
    if (left < 0 || top < 0 || left + width > size || top + height > size) {
      throw new Error(`${cell.name} is outside the atlas`);
    }
    const w = width - 2 * MARGIN;
    const h = height - 2 * MARGIN;
    const load = (image: string | Uint8Array, whole = false): Promise<Buffer> =>
      read(image, whole ? { ...cell, crop: [0, 0, 1, 1] } : cell, w, h);

    const art = cell.art && (await load(readArt(cell.art), true));
    const picture = cell.color ? await load(raw(cell.color)) : art;
    if (!picture) throw new Error(`${cell.name} has no picture`);
    if (cell.tone) calibrate(picture, cell.tone);
    const mask = cell.opacity ? await load(raw(cell.opacity)) : undefined;
    const alpha = (i: number): number => (mask ? (mask[i] ?? 0) : 255) * ((art?.[i + 3] ?? 255) / 255);
    const bumps = cell.normal ? await load(raw(cell.normal)) : undefined;
    const rough = cell.roughness ? await load(raw(cell.roughness)) : undefined;
    const ink = cell.ink && /^#(..)(..)(..)$/.exec(cell.ink)?.slice(1).map((hex) => parseInt(hex, 16));
    const fill = ink ? ink : averageColor(picture, alpha);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const to = ((top + y) * size + left + x) * 4;
        color.set(fill, to);
        const px = x - MARGIN;
        const py = y - MARGIN;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const from = (py * w + px) * 4;
        const a = alpha(from);
        if (!ink && a > 0) color.set(picture.subarray(from, from + 3), to);
        color[to + 3] = Math.round(a);
        if (bumps) normal.set(bumps.subarray(from, from + 3), to);
        if (rough) orm[to + 1] = rough[from] ?? 217;
      }
    }
  }

  mkdirSync(path.dirname(raw(maps.color)), { recursive: true });
  const write = (data: Pixels, file: string): Promise<unknown> =>
    sharp(data, { raw: { width: size, height: size, channels: 4 } }).png().toFile(raw(file));
  await Promise.all([write(color, maps.color), write(normal, maps.normal), write(orm, maps.orm)]);
}
