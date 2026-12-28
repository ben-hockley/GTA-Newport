/** Makes the files in `data/terrain/`. Run with `npm run terrain:build`. */
import { readFile, writeFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { FAR, HIGH_WATER, NEAR, pack } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';
import { loadMap } from '../map/load.ts';
import { basinWall, digBasin, type Basin } from './basin.ts';
import { fill, mix, smoothstep } from './grid.ts';
import { readNatural, shapeFar, shapeNear, type Summit } from './natural.ts';
import { solveProfiles } from './profiles.ts';
import { bankFinder, bedAt, extend, valleyAt, type Quay } from './river.ts';
import { LAND_FLOOR, quayEdge, shapeGround, type Pad } from './shape.ts';
import { digUnderpass, type Underpass } from './underpass.ts';
import { createWarp, type ControlPoint } from './warp.ts';

interface Settings {
  points: ControlPoint[];
  summits: Summit[];
  pads: Pad[];
  quays: Quay[];
  basins: Basin[];
  underpasses: Underpass[];
}

const DATA = new URL('../../data/terrain/', import.meta.url);
const WARP_SLACK = 0.02;
/** Width of the strip along the edge that bends to meet the backdrop. */
const SEAM = 14;

const round = (value: number, places: number): number => Number(value.toFixed(places));

const settings = JSON.parse(await readFile(new URL('terrain.json', DATA), 'utf8')) as Settings;
const map = loadMap();
const warp = createWarp(settings.points, WARP_SLACK);

const findBank = bankFinder(extend(map.river));
/** Lowers hills that would stand over the river. Rounds the join instead of cutting it. */
const intoValley = (height: number, x: number, z: number): number => {
  const limit = valleyAt(findBank(x, z));
  return height > limit - 4 ? limit - 4 * Math.exp((limit - 4 - height) / 4) : height;
};

const hills = shapeNear(await readNatural('near', NEAR, 4, warp), NEAR, settings.summits);
const natural = fill(NEAR, (x, z, i) => intoValley(hills[i] ?? 0, x, z));
const ground = new HeightField(NEAR, natural);
const { profiles, worst } = solveProfiles(
  map,
  (x, z) => ground.heightAt(x, z),
  LAND_FLOOR,
  (x, z) => findBank(x, z).inside > -5,
);
const { heights, cover, roads } = shapeGround({ shape: NEAR, natural, map, profiles, ...settings });

const shaped = new HeightField(NEAR, heights);
const maxX = NEAR.minX + (NEAR.columns - 1) * NEAR.step;
const maxZ = NEAR.minZ + (NEAR.rows - 1) * NEAR.step;
const backdrop = shapeFar(await readNatural('far', FAR, 32, warp), FAR, NEAR);
const far = fill(FAR, (x, z, i) => {
  if (x >= NEAR.minX && x <= maxX && z >= NEAR.minZ && z <= maxZ) return shaped.heightAt(x, z);
  const height = Math.max(intoValley(backdrop[i] ?? 0, x, z), LAND_FLOOR);
  const place = findBank(x, z);
  return place.inside > -3 ? Math.min(height, bedAt(place, [])) : height;
});
const outer = new HeightField(FAR, far);
const near = fill(NEAR, (x, z, i) => {
  const edge = Math.min(x - NEAR.minX, maxX - x, z - NEAR.minZ, maxZ - z);
  const height = heights[i] ?? 0;
  if (edge >= SEAM) return height;
  const met = mix(outer.heightAt(x, z), height, smoothstep(0, SEAM, edge));
  return roads[i] ? Math.min(met, height) : met;
});
for (const underpass of settings.underpasses) digUnderpass(near, NEAR, underpass);
for (const basin of settings.basins) digBasin(near, cover, roads, NEAR, basin);

const bytes = deflateRawSync(pack({ near, far, cover }), { level: 9 });
await writeFile(new URL('heights.bin', DATA), bytes);

const riverside = settings.quays.map((quay) => ({
  id: quay.id,
  bank: quay.bank,
  top: quay.top,
  points: quayEdge(map, quay).map(([x, z]) => [round(x, 2), round(z, 2)]),
}));
const docks = settings.basins.filter(({ wall }) => wall).map((basin) => ({ id: basin.id, bank: 'west', top: basin.top, points: basinWall(basin) }));
const basins = settings.basins.map(({ id, level, water }) => ({ id, level, outline: water }));
await writeFile(new URL('quays.json', DATA), `${JSON.stringify({ quays: [...riverside, ...docks], basins })}\n`);

const lines = profiles.map(({ id, kind, samples }) =>
  JSON.stringify({
    id,
    kind,
    samples: samples.map(({ x, z, y, support }) => [round(x, 2), round(z, 2), round(y, 3), support]),
  }),
);
await writeFile(new URL('profiles.json', DATA), `{ "lines": [\n${lines.join(',\n')}\n] }\n`);

const top = near.reduce((best, height) => Math.max(best, height), -Infinity);
console.log(`Highest point ${top.toFixed(1)} m; high water ${String(HIGH_WATER)} m`);
console.log(`Steepest road is ${(worst.grade * 100).toFixed(2)}% over its limit`);
console.log(`Least clearance is ${worst.clearance.toFixed(2)} m short`);
console.log(`heights.bin is ${(bytes.length / 1e6).toFixed(2)} MB`);
