/** Makes the files in `data/generated/nav/`. Run with `npm run roads:build`. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { buildRoads } from '../../src/world/roads/build.ts';
import { buildLanes, parkingStrips } from '../../src/world/roads/lanes.ts';
import { type Layout, layOut, type Profiles } from '../../src/world/roads/layout.ts';
import { buildPlaces, buildWalk } from '../../src/world/roads/places.ts';
import { GROUND_LAYERS, Surface } from '../../src/world/roads/surface.ts';
import { loadMap } from '../map/load.ts';

const navFolder = new URL('../../data/generated/nav/', import.meta.url);

/** One entry to a line, so that changes can be read. */
function text(file: object): string {
  const parts = Object.entries(file).map(([name, list]) => {
    const rows = (list as unknown[]).map((row) => JSON.stringify(row));
    return `"${name}": [\n${rows.join(',\n')}\n]`;
  });
  return `{ ${parts.join(', ')} }\n`;
}

/** The files by name. */
export function navFiles(layout: Layout, surface: Surface): Record<string, string> {
  const parking = parkingStrips(layout);
  return {
    'lanes.json': text(buildLanes(layout, parking, surface)),
    'walk.json': text(buildWalk(layout, surface)),
    'places.json': text(buildPlaces(layout, parking)),
  };
}

async function buildNav(): Promise<Record<string, string>> {
  const profiles = JSON.parse(await readFile(new URL('../../data/terrain/profiles.json', import.meta.url), 'utf8')) as Profiles;
  const layout = layOut(loadMap().roads, profiles);
  const surface = new Surface(buildRoads(layout), GROUND_LAYERS);
  return navFiles(layout, surface);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await mkdir(navFolder, { recursive: true });
  for (const [name, content] of Object.entries(await buildNav())) {
    await writeFile(new URL(name, navFolder), content);
    console.log(`${name} is ${(content.length / 1e3).toFixed(0)} kB`);
  }
}
