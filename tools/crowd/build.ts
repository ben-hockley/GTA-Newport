/** Makes the files in `data/generated/crowd/`. Run with `npm run crowd:build`. See README.md here. */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import type { Page } from 'playwright-core';
import { ORIGIN, pack, TILE, type TileData } from '../../src/ai/crowd/grid.ts';
import type { NavBuilder } from '../../src/dev/nav/main.ts';
import { launchSoftware } from '../shot/browser.ts';
import { serve } from '../shot/server.ts';
import { chunkOf, squares } from './places.ts';
import { buildStreets, loadMesh, type Shelter } from './streets.ts';

const repo = path.resolve(import.meta.dirname, '../..');
const folder = path.join(repo, 'data/generated/crowd');
/** Pages at work side by side. */
const PAGES = 3;

/** `--at x,z` builds only the square there, to try something out. */
const at = process.argv.includes('--at') ? process.argv[process.argv.indexOf('--at') + 1]?.split(',').map(Number) : undefined;
const all = squares();
const wanted = at ? all.filter(({ x, z }) => x === Math.floor(((at[0] ?? 0) - ORIGIN.x) / TILE / 2) * 2 && z === Math.floor(((at[1] ?? 0) - ORIGIN.z) / TILE / 2) * 2) : all;

const site = await serve(repo);
const browser = await launchSoftware();
const tiles: TileData[] = [];
let shelters: Shelter[] = [];
try {
  // Neighbours follow each other in every page, so that little has to be loaded for each.
  const share = Math.ceil(wanted.length / PAGES);
  let done = 0;
  const work = async (page: Page, list: typeof wanted): Promise<void> => {
    page.on('console', (entry) => { if (entry.type() === 'error' || entry.type() === 'warning') console.warn(`  ${entry.text()}`); });
    page.on('pageerror', (error) => { console.warn(`  ${error.message}`); });
    await page.goto(new URL('/dev/nav', site.url).href);
    await page.waitForFunction(() => document.title === 'Ready' || document.title === 'Failed', undefined, { timeout: 300_000 });
    if (shelters.length === 0) shelters = await page.evaluate(async () => (await (window as unknown as { __nav: Promise<NavBuilder> }).__nav).shelters());
    for (const { x, z } of list) {
      const built = await page.evaluate(async (tile) => (await (window as unknown as { __nav: Promise<NavBuilder> }).__nav).build(tile.x, tile.z), { x, z });
      for (const tile of built) tiles.push({ ...tile, data: Buffer.from(tile.data, 'base64') });
      if (++done % 50 === 0) console.log(`${String(done)} of ${String(wanted.length)} squares`);
    }
  };
  await Promise.all(Array.from({ length: Math.ceil(wanted.length / share) }, async (_, i) => work(await browser.newPage(), wanted.slice(i * share, (i + 1) * share))));
} finally {
  await browser.close();
  await site.close();
}

const chunks = new Map<string, TileData[]>();
for (const tile of tiles.sort((a, b) => a.x - b.x || a.z - b.z)) {
  const name = chunkOf(tile.x, tile.z);
  const list = chunks.get(name);
  if (list) list.push(tile);
  else chunks.set(name, [tile]);
}
await mkdir(folder, { recursive: true });
if (!at) for (const name of await readdir(folder)) if (name.endsWith('.bin')) await rm(path.join(folder, name));
let size = 0;
for (const [name, list] of chunks) {
  const bytes = deflateRawSync(pack(list), { level: 9 });
  size += bytes.length;
  if (!at) await writeFile(path.join(folder, `${name}.bin`), bytes);
}
console.log(`${String(tiles.length)} tiles in ${String(chunks.size)} files, ${(size / 1e6).toFixed(1)} MB packed, ${(tiles.reduce((sum, { data }) => sum + data.length, 0) / 1e6).toFixed(1)} MB in all`);

if (!at) {
  const { streets, dropped } = buildStreets(await loadMesh(), shelters);
  // One entry to a line, so that changes can be read.
  const parts = Object.entries(streets).map(([name, list]) => `"${name}": [\n${(list as unknown[]).map((row) => JSON.stringify(row)).join(',\n')}\n]`);
  await writeFile(path.join(folder, 'streets.json'), `{ ${parts.join(', ')} }\n`);
  console.log(`${String(streets.spots.length)} places to go. Nobody can walk to these ${String(dropped.length)}:`);
  for (const { kind, x, z } of dropped) console.log(`  ${kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
}
