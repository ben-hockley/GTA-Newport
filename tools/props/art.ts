/**
 * node tools/props/art.ts
 *
 * Draws the two atlases of the street props and writes where each picture is to
 * src/world/props/atlas.json.
 *
 * Signs are drawn from scratch, straight into assets/props/signs/color.ktx2. The lettering depends
 * on the fonts of this computer, so look at the result before committing it.
 *
 * Plants are laid out from photographs as PNGs in assets/props/plants/art/, and their entry in
 * assets/manifest.json is updated. Run `npm run assets` afterwards to build that atlas.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fetchSource } from '../assets/fetch.ts';
import { encodeImage } from '../assets/textures.ts';
import { rawFolder, readManifest, ROOT, sha256, writeManifest } from '../assets/manifest.ts';
import type { AtlasCell, DownloadedFile, MaterialEntry } from '../assets/schema.ts';
import { bare, branch, fork, layered, type Leaves, seeded, spray, tuft } from './plants.ts';
import { SIGNS } from './signs.ts';

const LAYOUT = path.join(ROOT, 'src/world/props/atlas.json');
const SIZE = 2048;
/** What `composeAtlas` leaves empty inside each cell. */
const MARGIN = 6;

type At = [x: number, y: number, width: number, height: number];
interface Drawn {
  name: string;
  width: number;
  height: number;
  png: Buffer;
}

/** Puts each cell, tallest first, where the ones above it leave room soonest. */
function layOut(drawn: readonly Drawn[]): Map<string, At> {
  const places = new Map<string, At>();
  const filled = new Uint16Array(SIZE);
  for (const { name, width, height } of drawn.toSorted((a, b) => b.height - a.height || b.width - a.width)) {
    const [w, h] = [width + 2 * MARGIN, height + 2 * MARGIN];
    let [x, y] = [0, Infinity];
    for (let left = 0; left + w <= SIZE; left += 4) {
      const top = Math.max(...filled.subarray(left, left + w));
      if (top < y) [x, y] = [left, top];
    }
    if (y + h > SIZE) throw new Error(`${name} does not fit in the atlas`);
    filled.fill(y + h, x, x + w);
    places.set(name, [x, y, w, h]);
  }
  return places;
}

async function drawSigns(): Promise<Record<string, At>> {
  const drawn = await Promise.all(
    Object.entries(SIGNS).map(async ([name, picture]) => {
      // The big signs are never read from as close as the small ones.
      const scale = picture.width > 700 ? 0.75 : 1;
      const [width, height] = [picture.width * scale, picture.height * scale];
      const image = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(picture.width)} ${String(picture.height)}">${picture.svg}</svg>`;
      return { name, width, height, png: await sharp(Buffer.from(image)).png().toBuffer() };
    }),
  );
  const places = layOut(drawn);
  const layers = await Promise.all(
    drawn.map(async ({ name, png }) => {
      const [left = 0, top = 0] = places.get(name) ?? [];
      const edge = { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN };
      // The edge is repeated outwards, so that neighbours do not bleed in from a distance.
      return { input: await sharp(png).extend({ ...edge, extendWith: 'copy' }).png().toBuffer(), left, top };
    }),
  );
  const atlas = await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: '#777f' } }).composite(layers).png().toBuffer();
  const folder = path.join(ROOT, 'assets/props/signs');
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'color.ktx2'), await encodeImage(atlas, SIZE, SIZE, 'fineColor'));
  mkdirSync(path.join(ROOT, '.shots'), { recursive: true });
  writeFileSync(path.join(ROOT, '.shots/signs.png'), atlas);
  return Object.fromEntries(places);
}

const HASHES = {
  LeafSet010: 'b72dbfeac10c42cbe17d34b4d744c19acdc818c064159ee9258e7e77648f3792',
  LeafSet004: 'b9994984499c42cab9ac7327fe8c4821103b83f802dc76f133c5131af04372e6',
  LeafSet014: '6608b4ebfc74fad675adea30ec1a23a53dd8905b2d9cc9435653aa7bcc00da31',
  LeafSet019: '3654e5cd156ee99192ca0d006f08bdb6d1470f6a9686be2dfad625b37a135d55',
  LeafSet002: '10fdeb7cbdff8b34609f4158ceca5ef9005e9d44ee17d17ad5b656849cd5925f',
  LeafSet018: '47874a3a882a337a89fb5ebad890bf8f1449f39ccad5cd8056a48358d6568295',
  LeafSet029: '27e0fcca8359a6669a5bd4ec990dfa70b3bf17d6d3826777d2b447ebe56aee6f',
  Foliage001: '9d24074827b412adcf963b073943852a07324825df60796e85bb91e5d2aceee7',
  Foliage002: 'bdfc42d982a2b70699fb42427171253c4c233dfa424c29aa8e81d6bdca0da082',
};

const grid = (columns: number, rows: number, inset = 0.005): Leaves['crops'] =>
  Array.from({ length: columns * rows }, (_, i) => [
    (i % columns) / columns + inset,
    Math.floor(i / columns) / rows + inset,
    1 / columns - 2 * inset,
    1 / rows - 2 * inset,
  ] as const);
const strips = (edges: readonly (readonly [number, number])[]): Leaves['crops'] => edges.map(([from, to]) => [from, 0.01, to - from, 0.95] as const);

const MAPLE: Leaves = { set: 'LeafSet010', crops: grid(2, 2), upright: 0, tone: { brightness: 0.72, saturation: 0.62 } };
const LIME: Leaves = { set: 'LeafSet004', crops: grid(3, 2), upright: 0, tone: { brightness: 0.95, saturation: 0.62 } };
const BIRCH: Leaves = { set: 'LeafSet014', crops: grid(3, 2), upright: 0, tone: { brightness: 0.72, saturation: 0.72 } };
const CONIFER: Leaves = { set: 'LeafSet019', crops: [[0.01, 0.3, 0.98, 0.31], [0.01, 0.63, 0.98, 0.36]], upright: 90, tone: { brightness: 0.95, saturation: 0.7 } };
const PRIVET: Leaves = { set: 'LeafSet002', crops: grid(3, 2), upright: 0, tone: { brightness: 0.6, saturation: 0.62 } };
const PLANTAIN: Leaves = { set: 'LeafSet018', crops: grid(3, 1), upright: 0, tone: { brightness: 0.55, saturation: 0.6 } };
const IVY: Leaves = { set: 'LeafSet029', crops: grid(3, 3), upright: -90, tone: { brightness: 0.55, saturation: 0.6 } };
const BLADES: Leaves = { set: 'Foliage001', crops: strips([[0.04, 0.13], [0.135, 0.2], [0.315, 0.395], [0.4, 0.485], [0.5, 0.58], [0.59, 0.69], [0.7, 0.79]]), upright: 0, tone: { brightness: 0.95, saturation: 0.65 } };
const STALKS: Leaves = { set: 'Foliage002', crops: strips([[0.05, 0.21], [0.35, 0.49], [0.6, 0.73], [0.82, 0.93]]), upright: 0, tone: { brightness: 0.85, saturation: 0.7 } };

async function drawPlants(): Promise<Record<string, At>> {
  const manifest = readManifest();
  const old = manifest.assets.find(({ id }) => id === 'prop-plants');
  const entry: MaterialEntry = {
    id: 'prop-plants',
    kind: 'material',
    source: {
      type: 'download',
      page: 'https://ambientcg.com/list?type=Atlas',
      files: Object.entries(HASHES).map(([set, hash]): DownloadedFile => ({
        path: `${set}.zip`,
        url: `https://ambientcg.com/get?file=${set}_1K-JPG.zip`,
        sha256: hash,
        unzip: true,
      })),
    },
    licence: 'CC0-1.0',
    author: 'ambientCG',
    tileMetres: 1,
    maps: { color: 'atlas/color.png', normal: 'atlas/normal.png', orm: 'atlas/orm.png' },
    textures: { color: SIZE, normal: 256, orm: 256 },
    fineColor: true,
    output: 'assets/props/plants',
    ...(old?.built ? { built: old.built } : {}),
  };
  await fetchSource(entry);
  const raw = rawFolder(entry);
  const random = seeded(14);
  const sprays = async (name: string, leaves: Leaves, options: Parameters<typeof spray>[3]): Promise<[string, Buffer][]> => [
    [`${name}-1`, await spray(raw, leaves, random, options)],
    [`${name}-2`, await spray(raw, leaves, random, options)],
  ];
  const cards: [string, Buffer][] = [
    ...(await sprays('plane', MAPLE, { spread: 0.8, levels: 1, size: 118, gap: 34, bark: '#4d4636' })),
    ...(await sprays('lime', LIME, { spread: 0.8, levels: 1, size: 92, gap: 27, bark: '#463d30' })),
    ...(await sprays('birch', BIRCH, { spread: 0.6, levels: 1, droop: 0.4, size: 58, gap: 19, bark: '#4a3a30' })),
    ['conifer-1', await branch(raw, CONIFER, 0)],
    ['conifer-2', await branch(raw, CONIFER, 1)],
    ...(await sprays('hedge', PRIVET, { spread: 0.75, levels: 1, size: 120, gap: 30, bark: '#4b4433' })),
    ['twigs-1', await bare(fork(random, { spread: 0.62, levels: 2, width: 6 }), '#4b4239')],
    ['twigs-2', await bare(fork(random, { spread: 0.5, levels: 2, droop: 0.5, width: 5 }), '#4b4239')],
    ['grass', await tuft(raw, BLADES, random, { count: 46, fan: 42, low: 180, high: 455, foot: 90 })],
    ['stalks', await layered([
      await tuft(raw, BLADES, random, { count: 26, fan: 36, low: 130, high: 330, foot: 80 }),
      await tuft(raw, STALKS, random, { count: 9, fan: 20, low: 330, high: 470, foot: 60 }),
    ])],
    ['plantain', await tuft(raw, PLANTAIN, random, { count: 19, fan: 82, low: 130, high: 270, foot: 22, rise: 50 })],
    ['ivy', await spray(raw, IVY, random, { spread: 0.9, levels: 1, size: 88, gap: 26, bark: '#3d352a' })],
  ];

  const drawn = await Promise.all(cards.map(async ([name, png]) => {
    const { width, height } = await sharp(png).metadata();
    return { name, width, height, png };
  }));
  const places = layOut(drawn);
  const folder = 'assets/props/plants/art';
  rmSync(path.join(ROOT, folder), { recursive: true, force: true });
  mkdirSync(path.join(ROOT, folder), { recursive: true });
  entry.atlas = drawn.map(({ name, png }): AtlasCell => {
    const file = `${folder}/${name}.png`;
    writeFileSync(path.join(ROOT, file), png);
    const at = places.get(name);
    if (!at) throw new Error(`${name} has no place`);
    return { name, at, art: { path: file, sha256: sha256(png) } };
  });
  writeManifest({ assets: [...manifest.assets.filter((asset) => asset !== old), entry] });
  return Object.fromEntries(places);
}

const [signs, plants] = [await drawSigns(), await drawPlants()];
const cells = (places: Record<string, At>): string =>
  Object.entries(places).map(([name, at]) => `    "${name}": [${at.join(', ')}]`).join(',\n');
writeFileSync(LAYOUT, `{\n  "size": ${String(SIZE)},\n  "margin": ${String(MARGIN)},\n  "signs": {\n${cells(signs)}\n  },\n  "plants": {\n${cells(plants)}\n  }\n}\n`);
