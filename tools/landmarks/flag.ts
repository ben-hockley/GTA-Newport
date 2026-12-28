/**
 * node tools/landmarks/flag.ts
 *
 * Draws the flag of Wales for the poles at the Celtic Manor hotel, into assets/landmarks/north/mural.ktx2.
 *
 * The drawing is somebody else's. Its address, hash, author and licence are in `assets/landmarks/north/manifest.json`,
 * in the parameters of `landmark-celtic-hotel`, which is the model that shows it. Look at .shots/flag.png before
 * committing the result.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { inside, RAW, readManifest, ROOT, sha256 } from '../assets/manifest.ts';
import { encodeImage } from '../assets/textures.ts';

const ASSET = 'landmark-celtic-hotel';
/** The cloth is 5 by 3, and the model stretches the picture back to that. */
const SIZE = { width: 1024, height: 512 };

interface Picture {
  output: string;
  url: string;
  sha256: string;
}

const source = readManifest().assets.find(({ id }) => id === ASSET)?.source;
const flag = source?.type === 'blender' ? (source.params?.flag as Picture | undefined) : undefined;
if (!flag) throw new Error(`${ASSET} names no flag in its parameters`);

const file = path.join(RAW, ASSET, 'flag.svg');
if (!existsSync(file)) {
  const answer = await fetch(flag.url);
  if (!answer.ok) throw new Error(`${flag.url} answered ${String(answer.status)}`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, new Uint8Array(await answer.arrayBuffer()));
}
const svg = readFileSync(file);
if (sha256(svg) !== flag.sha256) throw new Error(`${file} is not the drawing that the manifest describes`);

// Drawn five times too large, so that the thin black lines keep their weight when it shrinks.
const picture = await sharp(svg, { density: 72 * 5 }).resize(SIZE.width, SIZE.height, { fit: 'fill' }).removeAlpha().png().toBuffer();
mkdirSync(path.join(ROOT, '.shots'), { recursive: true });
writeFileSync(path.join(ROOT, '.shots/flag.png'), picture);
writeFileSync(inside(ROOT, flag.output), await encodeImage(picture, SIZE.width, SIZE.height, 'fineColor'));
