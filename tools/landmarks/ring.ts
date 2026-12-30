/**
 * node tools/landmarks/ring.ts
 *
 * The signs, gantries, barriers and tunnels of the ring road: what they say and where along the road they stand. Writes
 * their entries in assets/landmarks/ring/manifest.json, data/districts/ring/landmarks.json, and the places in
 * data/districts/ring/plan.json that they need clear. Everything else in that plan is written by hand.
 *
 * Run it after a change here or to the roads, then `npm run assets` and `node tools/districts/build.ts ring`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type { LandmarkPlace } from '../../src/world/landmarks/places.ts';
import type { Plan, Point } from '../../src/world/districts/types.ts';
import { readManifest, ROOT, writeManifest } from '../assets/manifest.ts';
import { NEAR, unpack } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';
import type { AssetEntry } from '../assets/schema.ts';

const MANIFEST = path.join(ROOT, 'assets/landmarks/ring/manifest.json');
const DISTRICT = path.join(ROOT, 'data/districts/ring');
const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

interface Line { id: string; samples: [x: number, z: number, y: number, support: string][] }
const lines = new Map((read(path.join(ROOT, 'data/terrain/profiles.json')) as { lines: Line[] }).lines.map((line) => [line.id, line.samples]));
const widths = new Map((read(path.join(ROOT, 'data/map/roads.json')) as { roads: { id: string; width: number }[] }).roads.map(({ id, width }) => [id, width]));

const samplesOf = (road: string): Line['samples'] => {
  const samples = lines.get(road);
  if (!samples) throw new Error(`There is no road called ${road}`);
  return samples;
};
const lengthOf = (road: string): number => samplesOf(road).reduce((sum, [x, z], i, all) => { const before = all[i - 1]; return before ? sum + Math.hypot(x - before[0], z - before[1]) : 0; }, 0);

/** A place `right` of the middle of a road, `s` metres along it, and the unit vector along the road there. */
function along(road: string, s: number, right = 0): { x: number; y: number; z: number; tx: number; tz: number } {
  const samples = samplesOf(road);
  let left = s;
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1], samples[i]];
    if (!a || !b) break;
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= size || i === samples.length - 1) {
      const [t, tx, tz] = [left / size, (b[0] - a[0]) / size, (b[1] - a[1]) / size];
      return { x: a[0] + (b[0] - a[0]) * t - tz * right, y: a[2] + (b[2] - a[2]) * t, z: a[1] + (b[1] - a[1]) * t + tx * right, tx, tz };
    }
    left -= size;
  }
  throw new Error(`${road} has no length`);
}

// --- What the signs say -----------------------------------------------------------------------------------

type Row = Record<string, string | number | boolean>;
interface Board { at?: number; wide: number; high: number; colour: 'blue' | 'green' | 'brown' | 'white' | 'yellow'; above?: number; rows: Row[] }

const say = (text: string, size = 0.36, more: Row = {}): Row => ({ text, size, ...more });
/** A place in Welsh with its English below it, closer together than two places. */
const place = (welsh: string, english: string, size = 0.34): Row[] => [say(welsh, size, { gap: size * 0.35 }), say(english, size, { gap: size * 0.75 })];
const arrow = (turn: number, x: number, size = 0.5): Row => ({ arrow: turn, size, x, same: true });

/** What leaves at a junction, and what goes straight on, over the lanes they belong to. */
const leaves = (junction: string, road: string, rows: Row[], wide = 6.6): Board => ({
  at: -12.7, wide, high: 3.7, colour: 'blue', above: 0.42,
  rows: [{ text: junction, size: 0.5, plate: 1.2, x: -wide / 2 + 0.95, same: true }, arrow(45, wide / 2 - 0.75, 0.75), say(road, 0.56, { gap: 0.26 }), ...rows],
});
const ahead = (rows: Row[], wide = 5.6): Board => ({ at: -5.9, wide, high: 3.7, colour: 'blue', above: 0.42, rows: [say('M4', 0.56, { gap: 0.26 }), ...rows] });
const CARDIFF = [...place('Caerdydd', 'Cardiff', 0.5), say('Abertawe Swansea', 0.36)];
const LONDON = [...place('Llundain', 'London', 0.5), say('Bryste Bristol', 0.36)];
const LANES = [-12.6, -8.9, -5.2];
const fifty = (lanes = LANES): [number, string][] => lanes.map((x) => [x, '50']);

interface Gantry { id: string; road: string; s: number; front?: Board[]; frontSignals?: [number, string][]; back?: Board[]; backSignals?: [number, string][] }

/** The front looks at those who drive from the road's `from` to its `to`. */
const GANTRIES: Gantry[] = [
  { id: 'gantry-28-west', road: 'm4-1', s: 104, front: [leaves('28', 'A48', place('Dinas Borthladd', 'Port City', 0.5)), ahead(LONDON)], back: [ahead(CARDIFF)], backSignals: fifty([-12.6, -9.9]) },
  { id: 'gantry-28-north', road: 'm4-3', s: 170, frontSignals: fifty(), back: [leaves('28', 'A48', place('Dociau', 'Docks', 0.5)), ahead(CARDIFF)] },
  { id: 'gantry-valley', road: 'm4-3', s: 760, frontSignals: fifty(), backSignals: fifty() },
  { id: 'gantry-26-west', road: 'm4-3', s: 1310, front: [leaves('26', 'A4051', place('Canol y ddinas', 'City centre', 0.5)), ahead(LONDON)], backSignals: fifty() },
  { id: 'gantry-26-east', road: 'm4-5', s: 84, frontSignals: [[-12.6, 'x'], [-8.9, '50'], [-5.2, '50']], back: [leaves('26', 'A4051', place('Canol y ddinas', 'City centre', 0.5)), ahead(CARDIFF)] },
  { id: 'gantry-usk', road: 'm4-bridge', s: 172, frontSignals: fifty(), backSignals: [[-12.6, 'x'], [-8.9, '50'], [-5.2, '50']] },
  { id: 'gantry-24-west', road: 'm4-bridge', s: 742, front: [leaves('24', 'A48', place('Dinas (Dwyrain)', 'City (East)', 0.5)), ahead(LONDON)], backSignals: fifty() },
  { id: 'gantry-24-east', road: 'm4-8', s: 60, front: [ahead(LONDON)], frontSignals: fifty([-12.6, -9.9]), back: [leaves('24', 'A48', place('Dinas Borthladd', 'Port City', 0.5)), ahead(CARDIFF)] },
];

interface Post { id: string; road: string; s: number; /** Whether it is for those who drive from `from` to `to`. */ forward: boolean; board: Board; low?: number }

const bars = (id: string, road: string, node: number, forward: boolean, which = [3, 2, 1]): Post[] => which.map((count) => ({
  id: `${id}-${String(count)}`, road, s: node + (forward ? -1 : 1) * (22 + 34 * count), forward, low: 0.9,
  board: { wide: 1.3, high: 1.9, colour: 'blue', above: 0.42, rows: [{ bars: count, size: 1.05 }] },
}));
const soon = (junction: string, miles: string): Board => ({ wide: 4.6, high: 2.9, colour: 'blue', above: 0.4, rows: [say('Cyffordd  Junction', 0.32, { gap: 0.4 }), { text: junction, size: 0.52, plate: 1.3, gap: 0.42 }, say(miles, 0.4)] });
const sight = (welsh: string, english: string, turn?: number, wide = 4.4): Board => ({ wide, high: 1.75, colour: 'brown', above: 0.36, rows: [...(turn === undefined ? [] : [arrow(turn, wide / 2 - 0.5, 0.62)]), ...place(welsh, english, 0.36)] });
/** Before a roundabout: each way with an arrow, at the side that it goes to. */
type Way = [turn: number, road: string, welsh: string, english: string, motorway?: boolean];
const round = (...ways: Way[]): Board => ({
  wide: 5.4, high: 0.55 + ways.length * 1.12, colour: 'green', above: 0.4,
  rows: ways.flatMap(([turn, road, welsh, english, motorway], i): Row[] => {
    const x = turn < 0 ? -2.15 : 2.15;
    const text = turn < 0 ? 0.35 : -0.35;
    const last = i === ways.length - 1;
    const name = welsh === english ? welsh : `${welsh} ${english}`;
    return [arrow(turn, x, 0.6), { ...(motorway ? { text: road, size: 0.3, plate: 0.95, on: 'blue' } : { text: road, size: 0.32, yellow: true }), x: text, gap: 0.16 }, { ...say(name, 0.32, { gap: last ? 0 : 0.34 }), x: text }];
  }),
});
const welcome: Board = { wide: 5.2, high: 2.3, colour: 'white', above: 0.4, rows: [...place('Croeso i Ddinas Borthladd', 'Welcome to Port City', 0.36), say('Gyrrwch yn ofalus  Please drive carefully', 0.2)] };
const named = (welsh: string, english: string): Board => ({ wide: 4.8, high: 1.9, colour: 'white', above: 0.38, rows: place(welsh, english, 0.48) });

const M4 = lengthOf('m4-3');
const POSTS: Post[] = [
  { id: 'welcome-west', road: 'm4-1', s: 66, forward: true, board: welcome },
  ...bars('bars-28-west', 'm4-1', 182, true, [2, 1]),
  ...bars('bars-28-north', 'm4-3', 0, false),
  { id: 'soon-28', road: 'm4-3', s: 520, forward: false, board: soon('28', '½ m') },
  { id: 'sight-house', road: 'm4-3', s: 300, forward: false, board: sight('Tŷ Treadagain', 'Treadagain House', 45) },
  { id: 'soon-26', road: 'm4-3', s: 940, forward: true, board: soon('26', '½ m') },
  ...bars('bars-26-west', 'm4-3', M4, true),
  ...bars('bars-26-east', 'm4-5', 0, false, [2, 1]),
  { id: 'tunnel-west', road: 'm4-5', s: 150, forward: true, board: { wide: 4.4, high: 2.5, colour: 'blue', above: 0.4, rows: [...place('Twnelau Tagfa', 'Gridlock Tunnels', 0.36), say('Goleuadau  Use headlights', 0.22)] } },
  { id: 'tunnel-east', road: 'm4-bridge', s: 96, forward: false, board: { wide: 4.4, high: 2.5, colour: 'blue', above: 0.4, rows: [...place('Twnelau Tagfa', 'Gridlock Tunnels', 0.36), say('Goleuadau  Use headlights', 0.22)] } },
  { id: 'river-west', road: 'm4-bridge', s: 232, forward: true, board: named('Afon Wysg', 'River Usk') },
  { id: 'river-east', road: 'm4-bridge', s: 522, forward: false, board: named('Afon Wysg', 'River Usk') },
  { id: 'soon-24', road: 'm4-bridge', s: 556, forward: true, board: soon('24', '¼ m') },
  { id: 'sight-manor', road: 'm4-bridge', s: 620, forward: true, board: sight('Gaelic Manor', 'Golff  Golf', 45) },
  ...bars('bars-24-west', 'm4-bridge', 850, true),
  { id: 'welcome-east', road: 'm4-8', s: 100, forward: false, board: welcome },
  ...bars('bars-24-east', 'm4-8', 0, false, [2, 1]),

  { id: 'coldra', road: 'a48-1', s: 92, forward: false, board: round([0, 'M4', 'Llundain', 'London', true], [-90, 'M4', 'Caerdydd', 'Cardiff', true], [45, 'B4237', 'Mayday', 'Mayday']) },
  { id: 'ringland-way', road: 'a48-1', s: 60, forward: true, board: { wide: 4.4, high: 2.6, colour: 'green', above: 0.4, rows: [say('A48', 0.42, { yellow: true, gap: 0.28 }), ...place('Dociau', 'Docks', 0.34)] } },
  { id: 'spytty-north', road: 'a48-2', s: 425, forward: true, board: round([0, 'A48', 'Dociau', 'Docks'], [-90, 'A4810', 'Gwaith dur', 'Steelworks']) },
  { id: 'spytty-west', road: 'a48-3', s: 84, forward: false, board: round([-90, 'A48 (M4)', 'Llundain', 'London'], [0, 'A4810', 'Gwaith dur', 'Steelworks']) },
  { id: 'velodrome', road: 'a48-4', s: 62, forward: true, board: sight('Felodrom', 'Velodrome', -90, 3.8) },
  { id: 'city-bridge-east', road: 'city-bridge', s: 58, forward: true, board: { wide: 4.6, high: 2.6, colour: 'green', above: 0.4, rows: [say('A48 (M4)', 0.4, { yellow: true, gap: 0.28 }), ...place('Canol y ddinas', 'City centre', 0.34)] } },
  { id: 'church-street-north', road: 'a48-6', s: 84, forward: true, board: round([0, 'A48 (M4)', 'Caerdydd', 'Cardiff'], [90, 'B4237', 'Pill', 'Pill']) },
  { id: 'church-street-south', road: 'a48-7', s: 88, forward: false, board: round([0, 'A48', 'Pont y Ddinas', 'City Bridge'], [-90, 'B4237', 'Pill', 'Pill']) },
  { id: 'maesglas-e-east', road: 'a48-8', s: 134, forward: true, board: round([0, 'A48 (M4)', 'Caerdydd', 'Cardiff'], [90, 'A4042', 'Canol y ddinas', 'City centre']) },
  { id: 'maesglas-e-west', road: 'a48-9', s: 72, forward: false, board: round([0, 'A48', 'Pont y Ddinas', 'City Bridge'], [-90, 'A4042', 'Canol y ddinas', 'City centre']) },
  { id: 'maesglas-w-east', road: 'a48-9', s: 118, forward: true, board: round([0, 'A48 (M4)', 'Caerdydd', 'Cardiff'], [-90, 'A4042', 'Dociau', 'Docks']) },
  { id: 'maesglas-w-west', road: 'a48-10', s: 78, forward: false, board: round([0, 'A48', 'Dociau', 'Docks'], [90, 'A4042', 'Porth y gorllewin', 'West gate']) },
  { id: 'ebbw-east', road: 'a48-10', s: 122, forward: true, board: round([0, 'A48 (M4)', 'Caerdydd', 'Cardiff'], [-90, 'B4239', 'Duffryn', 'Duffryn'], [90, 'B4237', 'Y Gaer', 'The Gaer']) },
  { id: 'ebbw-west', road: 'a48-11', s: 84, forward: false, board: round([0, 'A48', 'Dociau', 'Docks'], [90, 'B4239', 'Duffryn', 'Duffryn'], [-90, 'B4237', 'Y Gaer', 'The Gaer']) },
  { id: 'tredegar-park', road: 'a48-11', s: 206, forward: true, board: round([0, 'M4', 'Llundain', 'London', true], [-90, 'A48', 'Treadagain', 'Treadagain']) },
];

/** Stretches of road with a barrier on both sides. Longer ones are cut into pieces, each with its own level of detail. */
const BARRIERS: [road: string, from: number, to: number, sides?: number[]][] = [
  ['m4-1', 50, 182], ['m4-2', 0, 250], ['m4-3', 0, M4], ['m4-4', 0, 240], ['m4-5', 0, 210], ['m4-bridge', 0, 850], ['m4-7', 0, 280], ['m4-8', 0, 120],
  ['a48-1', 30, 440], ['a48-2', 30, 400], ['a48-10', 30, 135], ['a48-11', 40, 250],
];
const PIECE = 230;

/** Where houses are close to the motorway, on the side that they are on. */
const FENCES: [road: string, from: number, to: number, side: number][] = [
  ['m4-3', 640, 800, -1], ['m4-3', 640, 860, 1], ['m4-3', 960, 1130, 1], ['m4-4', 60, 240, 1], ['m4-5', 0, 190, 1], ['m4-bridge', 640, 830, 1],
];

/** The shops and the filling station beside the A48 at Maesglas. */
const EDGES: { part: string; at: Point; faces: number; triangles: [number, number, number]; reach: [number, number, number, number]; lit?: boolean }[] = [
  { part: 'parade', at: [-385, 1052], faces: 180, triangles: [9000, 4000, 900], reach: [-45, 45, -30.5, 4], lit: true },
  { part: 'dragon', at: [-318, 1084], faces: 180, triangles: [5000, 2500, 400], reach: [-10, 10, -15, 1], lit: true },
  { part: 'fuel', at: [-336, 1176], faces: 0, triangles: [9000, 3500, 700], reach: [-12, 12, -9, 17], lit: true },
  { part: 'prices', at: [-352, 1147], faces: 90, triangles: [3500, 2500, 60], reach: [-1.3, 1.3, -0.3, 0.3] },
  { part: 'board', at: [-392, 1117], faces: 90, triangles: [6000, 4000, 200], reach: [-3, 3, -0.6, 0.6] },
];

// --- Writing it down ----------------------------------------------------------------------------------------

const old = existsSync(MANIFEST) ? (read(MANIFEST) as { assets: AssetEntry[] }).assets : [];
const assets: AssetEntry[] = [];
const places: LandmarkPlace[] = [];
const reserved: Plan['reserved'] = [];
const clear: Plan['props']['clear'] = [];
const round2 = (value: number): number => Number(value.toFixed(2));

function asset(name: string, script: string, modules: string[], params: Record<string, unknown> | undefined, triangles: [number, number, number]): void {
  const id = `ring-${name}`;
  const before = old.find((entry) => entry.id === id);
  assets.push({
    id, kind: 'model',
    source: { type: 'blender', script: `tools/blender/landmarks/ring/${script}.py`, modules: ['../parts.py', '../letters.py', 'shared.py', ...modules], ...(params && { params }) },
    licence: 'original', author: 'GTA Newport', size: before && 'size' in before ? before.size : [1, 1, 1], origin: 'free', keepUvs: true,
    lods: triangles.map((count) => ({ triangles: count })), collider: 'mesh', textures: { max: 1024 }, output: `assets/landmarks/ring/${name}.glb`,
    ...(before && 'built' in before && { built: before.built }),
  });
}

const PROFILES = '../../../../data/terrain/profiles.json';
const ROADS = '../../../../data/map/roads.json';
/** Turns it to face someone who comes the other way along (tx, tz). */
const facing = (tx: number, tz: number): number => round2((Math.atan2(-tx, tz) * 180) / Math.PI);

asset('city-bridge', 'city_bridge', [PROFILES], undefined, [14000, 5000, 1200]);
places.push({ model: 'ring/city-bridge', at: [400, 0, 800], faces: 180, surface: 'metal', lamp: { colour: '#eef3ff', candela: 5, range: 12 } });

asset('tunnel', 'tunnel', ['boards.py', 'portal.py', PROFILES], { origin: [-60, -381] }, [40000, 14000, 5000]);
places.push({ model: 'ring/tunnel', at: [-60, 0, -381], faces: 180, surface: 'concrete', lamp: { colour: '#fff0d8', candela: 20, range: 15, always: true } });

for (const [name, road, end, origin, words] of [
  ['m4-end-west', 'm4-1', 'from', [-1150, 1250], ['TWNNEL CLEPPA', 'CLEPPA TUNNEL']],
  ['m4-end-east', 'm4-8', 'to', [1350, -400], ['TWNNEL PENHOW', 'PENHOW TUNNEL']],
] as const) {
  asset(name, 'm4_end', ['boards.py', 'portal.py', PROFILES], { road, end, origin, name: words }, [12000, 6000, 2500]);
  places.push({ model: `ring/${name}`, at: [origin[0], 0, origin[1]], faces: 180, surface: 'concrete', lamp: { colour: '#ffdcae', candela: 12, range: 14, always: true } });
}

for (const { id, road, s, ...boards } of GANTRIES) {
  asset(id, 'boards', [], { kind: 'gantry', ...boards }, [14000, 8000, 900]);
  const { x, y, z, tx, tz } = along(road, s);
  places.push({ model: `ring/${id}`, at: [round2(x), round2(y), round2(z)], faces: facing(tx, tz), surface: 'metal' });
  for (const side of [-1, 1]) {
    const foot = along(road, s, side * 18.6);
    clear.push({ x: round2(foot.x), z: round2(foot.z), radius: 2.4 });
  }
}

for (const { id, road, s, forward, board, low } of POSTS) {
  asset(id, 'boards', [], { kind: 'post', board, ...(low !== undefined && { low }) }, [6000, 5000, 200]);
  const side = forward ? -1 : 1;
  const kerb = (widths.get(road) ?? 0) / 2;
  const { x, y, z, tx, tz } = along(road, s, side * (kerb + 1.75 + board.wide / 2));
  const way = forward ? 1 : -1;
  places.push({ model: `ring/${id}`, at: [round2(x), round2(y), round2(z)], faces: facing(tx * way, tz * way), surface: 'metal' });
  // Nothing grows in front of it.
  for (const before of [0, 7, 14, 21, 28, 35]) {
    const spot = along(road, s - way * before, side * (kerb + 1.75 + board.wide / 2));
    clear.push({ x: round2(spot.x), z: round2(spot.z), radius: before === 0 ? board.wide / 2 + 0.7 : 4, ...(before > 0 && { props: ['tree-lime', 'tree-birch', 'tree-plane', 'tree-birch-bare', 'tree-conifer', 'shrub', 'sign-roundabout', 'sign-direction-1', 'sign-direction-2'] }) });
  }
}

for (const [road, from, to, sides = [-1, 1]] of BARRIERS) {
  const count = Math.max(1, Math.round((to - from) / PIECE));
  for (let i = 0; i < count; i++) {
    const [a, b] = [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count];
    const name = `barrier-${road}${count > 1 ? `-${String(i + 1)}` : ''}`;
    const middle = along(road, (a + b) / 2);
    const origin: Point = [Math.round(middle.x), Math.round(middle.z)];
    asset(name, 'barrier', [PROFILES, ROADS], { road, from: round2(a), to: round2(b), origin, sides, markers: road.startsWith('m4') }, [9000, 2500, 500]);
    places.push({ model: `ring/${name}`, at: [origin[0], 0, origin[1]], faces: 180, surface: 'metal' });
  }
}

for (const [i, [road, from, to, side]] of FENCES.entries()) {
  const name = `fence-${String(i + 1)}`;
  const middle = along(road, (from + to) / 2);
  const origin: Point = [Math.round(middle.x), Math.round(middle.z)];
  asset(name, 'fence', ['barrier.py', PROFILES, ROADS], { road, from, to, origin, sides: [side] }, [9000, 3000, 400]);
  places.push({ model: `ring/${name}`, at: [origin[0], 0, origin[1]], faces: 180, surface: 'concrete' });
}

const ground = new HeightField(NEAR, unpack(new Uint8Array(inflateRawSync(readFileSync(path.join(ROOT, 'data/terrain/heights.bin'))))).near);
for (const { part, at, faces, triangles, reach, lit } of EDGES) {
  asset(part, 'edges', [], { part }, triangles);
  const turn = (faces * Math.PI) / 180;
  // The model's x and z in the world. At 180 they are the map's own.
  const corner = (x: number, z: number): [number, number] => [round2(at[0] - x * Math.cos(turn) + z * Math.sin(turn)), round2(at[1] - x * Math.sin(turn) - z * Math.cos(turn))];
  places.push({ model: `ring/${part}`, at: [at[0], round2(ground.heightAt(at[0], at[1])), at[1]], faces, surface: 'concrete', ...(lit && { lamp: { colour: '#fff0da', candela: 12, range: 14 } }) });
  // Nothing hides the two that are there to be read.
  if (!lit) clear.push({ x: at[0], z: at[1], radius: 16, props: ['tree-lime', 'tree-birch', 'tree-plane', 'tree-birch-bare', 'tree-lime-bare', 'tree-plane-bare', 'tree-conifer', 'shrub'] });
  const [x0, x1, z0, z1] = reach;
  reserved.push({ id: `road-${part}`, corners: [corner(x0, z0), corner(x1, z0), corner(x1, z1), corner(x0, z1)] });
}

const row = (value: unknown): string => JSON.stringify(value);
writeFileSync(MANIFEST, `${JSON.stringify({ assets }, null, 2)}\n`);
// As the asset tool writes it.
writeManifest(readManifest());
writeFileSync(path.join(DISTRICT, 'landmarks.json'), `[\n${places.map((each) => `  ${row(each)}`).join(',\n')}\n]\n`);
const file = path.join(DISTRICT, 'plan.json');
const plan = (existsSync(file) ? read(file) : {}) as Partial<Plan>;
const own = (plan.reserved ?? []).filter(({ id }) => !id.startsWith('road-'));
const next = { ...plan, reserved: [...own, ...reserved], props: { ...plan.props, clear } };
writeFileSync(file, `{\n${Object.entries(next).map(([key, value]) => `  ${row(key)}: ${Array.isArray(value) ? `[\n${value.map((each) => `    ${row(each)}`).join(',\n')}\n  ]` : key === 'props' ? `{\n${Object.entries(value).map(([name, list]) => `    ${row(name)}: [\n${(list as unknown[]).map((each) => `      ${row(each)}`).join(',\n')}\n    ]`).join(',\n')}\n  }` : row(value)}`).join(',\n')}\n}\n`);
console.log(`${String(assets.length)} models, ${String(places.length)} places`);
