/**
 * Makes the loading screens' pictures: `node tools/loading/art.ts`. Reads the originals from
 * `assets/raw/loading/` and writes two files for each into `assets/loading/`: the picture, and a
 * tiny blurred copy that fills the edges of windows with another shape.
 */
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../..');
const from = path.join(ROOT, 'assets/raw/loading');
const to = path.join(ROOT, 'assets/loading');

/**
 * How far right and down of the first picture's logo each other logo is, in pixels, so that they can
 * be cut to line up. Otherwise the logo jumps when one picture fades to the next.
 */
const LOGO: Record<string, readonly [x: number, y: number]> = {
  '02-barmy-island-holiday': [6, -1],
  '03-saturday-night-at-lepuke': [6, -1],
  '04-boy-racer': [4, -2],
  '05-the-smuggler': [5, -2],
  '06-wyverns-at-rowdy-parade': [5, -1],
  '07-buyers-walk': [11, -5],
  '08-port-city-docks': [5, -1],
  '09-heddlu': [1, -1],
};
/** What is left of 1672 x 941 after the largest cut. 16:9. */
const SIZE = { width: 1660, height: 934 };

mkdirSync(to, { recursive: true });
for (const file of readdirSync(from).filter((name) => name.endsWith('.png')).sort()) {
  const id = path.basename(file, '.png').toLowerCase();
  const name = path.join(to, id);
  const [x, y] = LOGO[id] ?? [0, 0];
  const source = await sharp(path.join(from, file)).extract({ left: x, top: y + 5, ...SIZE }).png().toBuffer();
  await sharp(source).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(`${name}.webp`);
  const small = await sharp(source).resize(96, 54).toBuffer();
  await sharp(small).blur(5).modulate({ brightness: 0.55 }).webp({ lossless: true }).toFile(`${name}.blur.webp`);
  console.log(path.relative(ROOT, name));
}
