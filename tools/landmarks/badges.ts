/**
 * node tools/landmarks/badges.ts <folder>
 *
 * Puts the crest of Port City Wyverns and the badge of Port City Town side by side on one picture for the signs at
 * Rowdy Parade, assets/landmarks/riverfront/mural.ktx2. The owner of the game drew both. `<folder>` holds
 * port-city-wyverns-crest.png and port-city-town-badge.png. Look at .shots/badges.png before committing the result.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../assets/manifest.ts';
import { encodeImage } from '../assets/textures.ts';

const folder = process.argv[2];
if (!folder) throw new Error('Name the folder that holds the two drawings');
const SIZE = 512;
const [crest, badge] = await Promise.all(['port-city-wyverns-crest', 'port-city-town-badge'].map((name) => sharp(path.join(folder, `${name}.png`)).resize(SIZE, SIZE).toBuffer()));

// The models cut each one out along its own edge, so what lies behind it hardly shows.
const picture = await sharp({ create: { width: 2 * SIZE, height: SIZE, channels: 3, background: '#0d0d0d' } })
  .composite([{ input: crest, left: 0, top: 0 }, { input: badge, left: SIZE, top: 0 }])
  .png()
  .toBuffer();
mkdirSync(path.join(ROOT, '.shots'), { recursive: true });
writeFileSync(path.join(ROOT, '.shots/badges.png'), picture);
writeFileSync(path.join(ROOT, 'assets/landmarks/riverfront/mural.ktx2'), await encodeImage(picture, 2 * SIZE, SIZE, 'fineColor'));
