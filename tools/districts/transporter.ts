/**
 * `node tools/districts/transporter.ts`: writes `data/districts/transporter/props.json`, the rough grass, scrub, fences
 * and leftovers around the Transporter Bridge. Run it after moving something here.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { PropName } from '../../src/world/props/catalogue.ts';
import { seeded } from '../../src/world/props/random.ts';
import { buildRoads } from '../../src/world/roads/build.ts';
import { layOut } from '../../src/world/roads/layout.ts';
import { GROUND_LAYERS, Surface } from '../../src/world/roads/surface.ts';
import type { Profiles } from '../../src/world/props/streets.ts';
import { NEAR, unpack } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';
import type { Roads } from '../map/types.ts';

interface Item {
  prop: PropName;
  x: number;
  z: number;
  /** Degrees, clockwise from north. */
  turn: number;
  scale?: number;
  y?: number;
}
type Box = readonly [x0: number, z0: number, x1: number, z1: number];

const FOLDER = 'data/districts/transporter';
/** Spring tides reach -2.5. */
const DRY = -2.1;

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const terrain = new HeightField(NEAR, unpack(new Uint8Array(inflateRawSync(readFileSync('data/terrain/heights.bin')))).near);
const roads = new Surface(buildRoads(layOut(read('data/map/roads.json') as Roads, read('data/terrain/profiles.json') as Profiles), (x, z) => terrain.heightAt(x, z)), GROUND_LAYERS);
const random = seeded(1906);

/** Where the bridge itself stands, and where people walk and look. */
const TAKEN: readonly Box[] = [
  // West: the landing with its kiosk and stair, the visitor centre with its steps, and the chamber.
  [8, 1212, 68, 1233], [16, 1231, 48, 1265], [9, 1230, 24, 1236], [-61, 1219, -39, 1239],
  // East.
  [248, 1212, 334, 1233], [382, 1218, 405, 1238], [246, 1205, 268, 1246],
];
const STANDS: readonly Box[] = [[50, 1208, 70, 1242]];

const items: Item[] = [];
const isTaken = (x: number, z: number, room: number): boolean =>
  [...TAKEN, ...STANDS].some(([x0, z0, x1, z1]) => x > x0 - room && x < x1 + room && z > z0 - room && z < z1 + room);
function isRoad(x: number, z: number, room: number): boolean {
  let hit = false;
  for (const [dx, dz] of [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]] as const) roads.visit(x + dx, z + dz, () => { hit = true; });
  return hit;
}
const steep = (x: number, z: number): number => Math.hypot(terrain.heightAt(x + 1, z) - terrain.heightAt(x - 1, z), terrain.heightAt(x, z + 1) - terrain.heightAt(x, z - 1)) / 2;

function put(prop: PropName, x: number, z: number, turn: number, room = 0.5, scale?: number): boolean {
  if (terrain.heightAt(x, z) < DRY || steep(x, z) > 0.7 || isTaken(x, z, room) || isRoad(x, z, room)) return false;
  const round = (value: number): number => Math.round(value * 100) / 100;
  items.push({ prop, x: round(x), z: round(z), turn: Math.round(turn), ...(scale === undefined ? {} : { scale: round(scale) }) });
  return true;
}

/** Clumps of plants: thick in the middle and thin at the edge. */
function clump(x: number, z: number, radius: number, count: number, kinds: readonly PropName[], room = 0.5): void {
  for (let i = 0; i < count; i++) {
    const [angle, away] = [random() * Math.PI * 2, radius * random() ** 0.7];
    const kind = kinds[Math.floor(random() * kinds.length)];
    if (kind) put(kind, x + Math.cos(angle) * away, z + Math.sin(angle) * away, random() * 360, room, 0.75 + random() * 0.6);
  }
}

const BANKS: readonly Box[] = [[-75, 1140, 58, 1312], [258, 1140, 415, 1312]];
for (const [x0, z0, x1, z1] of BANKS) {
  const spot = (): [number, number] => [x0 + random() * (x1 - x0), z0 + random() * (z1 - z0)];
  for (let i = 0; i < 40; i++) clump(...spot(), 3 + random() * 7, 17, ['grass-long', 'grass-long', 'grass', 'weeds-tall']);
  for (let i = 0; i < 9; i++) clump(...spot(), 3 + random() * 4, 6, ['shrub', 'shrub', 'weeds-tall', 'hedge-low'], 1.5);
  for (let i = 0; i < 9; i++) clump(...spot(), 5, 2, ['tree-birch', 'shrub', 'tree-birch-bare'], 3.5);
}
// Along the feet of the walls, where nobody mows.
for (const side of [-1, 1]) {
  for (let i = 0; i < 26; i++) {
    put(random() < 0.4 ? 'weeds-tall' : 'grass-long', 8 - random() * 55, 1225 + side * (9 + random() * 4), random() * 360, 0.3, 0.7 + random() * 0.4);
    put(random() < 0.4 ? 'weeds-tall' : 'grass-long', 336 + random() * 45, 1225 + side * (9 + random() * 4), random() * 360, 0.3, 0.7 + random() * 0.4);
  }
}

/** A fence of pieces laid end to end. */
function fence(prop: PropName, from: readonly [number, number], to: readonly [number, number], length: number, gaps = 0.06): void {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const n = Math.floor(Math.hypot(dx, dz) / length);
  const turn = (Math.atan2(dx, -dz) * 180) / Math.PI + 90;
  for (let i = 0; i < n; i++) if (random() > gaps) put(prop, from[0] + (dx * (i + 0.5)) / n, from[1] + (dz * (i + 0.5)) / n, turn, 0.2);
}
// The works yards north of both landings, with what the docks left behind.
fence('fence-palisade', [-34, 1196], [44, 1196], 2.03);
fence('fence-palisade', [-34, 1160], [-34, 1196], 2.03);
fence('fence-palisade', [342, 1200], [402, 1200], 2.03);
fence('fence-palisade', [342, 1160], [342, 1200], 2.03);
for (const [x, z] of [[-22, 1184], [6, 1178], [30, 1186], [356, 1186], [382, 1178]] as const) {
  const kinds: readonly PropName[] = ['cable-drum', 'pallets', 'oil-drum', 'tyres', 'pallets', 'barrier-concrete', 'skip'];
  for (let i = 0; i < 6; i++) {
    const kind = kinds[Math.floor(random() * kinds.length)];
    if (kind) put(kind, x + (random() - 0.5) * 11, z + (random() - 0.5) * 9, random() * 360, 1.2);
  }
}

// What visitors find beside the landing, outside the visitor centre.
const placed: Item[] = [
  { prop: 'info-board', x: 40, z: 1230.35, y: 0.72, turn: 180 },
  { prop: 'bench-timber', x: 28, z: 1230.3, y: 0.72, turn: 0 },
  { prop: 'bin-litter', x: 25.4, z: 1230.35, y: 0.72, turn: 0 },
  { prop: 'cycle-stand', x: 29, z: 1240.5, y: -0.7, turn: 90 },
  { prop: 'cycle-stand', x: 29, z: 1239.4, y: -0.7, turn: 90 },
  { prop: 'planter', x: 34.8, z: 1239.6, y: -0.7, turn: 0 },
  { prop: 'bench-timber', x: 35.6, z: 1236, y: -0.7, turn: 270 },
  { prop: 'info-board', x: 284, z: 1230.35, y: 0.72, turn: 180 },
  { prop: 'bench-timber', x: 294, z: 1230.3, y: 0.72, turn: 0 },
];

mkdirSync(FOLDER, { recursive: true });
const line = (list: readonly unknown[]): string => list.map((item) => JSON.stringify(item)).join(',\n');
// The rules know the roads, but not what stands beside them here.
const clear = [{ x: 34, z: 1225, radius: 40 }, { x: 292, z: 1225, radius: 44 }, { x: -50, z: 1229, radius: 13 }, { x: 393.7, z: 1228, radius: 13 }];
writeFileSync(`${FOLDER}/props.json`, `{\n"clear": [\n${line(clear)}\n],\n"add": [\n${line([...placed, ...items])}\n]\n}\n`);
console.log(`${String(items.length + placed.length)} props`);
