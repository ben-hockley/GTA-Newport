/** Makes the generated files of a district from its `plan.json` and `landmarks.json`. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type { Plot } from '../../src/world/buildings/plot.ts';
import { Ground, layersOf, type Piece } from '../../src/world/districts/ground.ts';
import { footprints, Layout, overlap } from '../../src/world/districts/layout.ts';
import { alleys, siteOf } from '../../src/world/districts/site.ts';
import type { Spots } from '../../src/world/districts/spots.ts';
import { baysOf, buildStructures, type Built, carParkOutline, doorstepsOf } from '../../src/world/districts/structures.ts';
import { bays as carParkBays, CAR_PARK } from '../../src/world/districts/car-park.ts';
import type { Block } from '../../src/world/districts/works.ts';
import { complete, type Doorstep, type Plan, type PlanFile, type Point } from '../../src/world/districts/types.ts';
import { type LandmarkPlace, problemsOf } from '../../src/world/landmarks/places.ts';
import type { Model } from '../../src/world/landmarks/read.ts';
import { PROPS } from '../../src/world/props/catalogue.ts';
import type { Placement } from '../../src/world/props/field.ts';
import { groundOf, isSolid } from '../../src/world/props/scatter.ts';
import { dressStreets } from '../../src/world/props/streets.ts';
import type { Area } from '../../src/world/streaming/grid.ts';
import { borderPoints, contains } from '../map/geometry.ts';
import type { MapData } from '../map/types.ts';
import { buildRoads } from '../../src/world/roads/build.ts';
import { layOut, type Profiles } from '../../src/world/roads/layout.ts';
import { GROUND_LAYERS, Surface } from '../../src/world/roads/surface.ts';
import { NEAR, unpack } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';
import { bakeFar, bakeLandmarks, bakeNear } from './bake.ts';
import { modelNames, readModelFile } from './models.ts';
import { grow, type Plant } from './planting.ts';

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

/** Every district's folder is here. */
export const DISTRICTS = 'data/districts';

export interface DistrictFiles {
  plan: Plan;
  ground: Ground;
  /** The ground's pieces, in the order in which they are laid. */
  pieces: readonly Piece[];
  /** Whether a road or a pavement is at a place. */
  onRoad: (x: number, z: number) => boolean;
  /** Whether cars drive at a place. Streets for people on foot do not count. */
  inTraffic: (x: number, z: number) => boolean;
  layout: Layout;
  built: Built;
  doorsteps: readonly Doorstep[];
  landmarks: readonly LandmarkPlace[];
  /** Everything small that stands in the district, the rules' and the plan's. */
  props: readonly Placement[];
  spots: Spots;
  /** Props of the plan that stand in something. They are left out. */
  misplaced: readonly string[];
  /** Text to write as it is. */
  files: Record<string, string>;
  /** Numbers, before compression. */
  binaries: Record<string, Uint8Array>;
  dropped: readonly string[];
}

const millimetres = (value: unknown): unknown => (typeof value === 'number' ? Number(value.toFixed(4)) : value);

/** One entry on each line, so that changes can be read. */
const lines = (list: readonly object[]): string => list.length === 0 ? '[]\n' : `[\n${list.map((item) => JSON.stringify(item, (_, value: unknown) => millimetres(value))).join(',\n')}\n]\n`;

/** Kept free in front of a door: this far out, and this much on each side of it. */
const DOORWAY = { out: 1.3, aside: 0.15 };
/** The van, which is the largest vehicle that parks in a bay. */
export const LARGEST = { length: 5.2, width: 1.96 };
/** Nobody bumps into what is higher than this, or steps over what is lower. */
const REACH = { low: 0.25, high: 2 };

type Inside = (x: number, z: number) => boolean;

interface Obstacle {
  what: string;
  corners: readonly Point[];
}

const box = (x: number, z: number, [ax, az]: Point, along: number, out: number): Point[] => [
  [x - az * along, z + ax * along],
  [x + az * along, z - ax * along],
  [x + az * along + ax * out, z - ax * along + az * out],
  [x - az * along + ax * out, z + ax * along + az * out],
];

/** A block seen from above, and the heights of its foot and top. */
function outlineOf({ x, y, z, hx, hy, hz, turn: [qx, qy, qz, qw] }: Block): { corners: Point[]; low: number; high: number } {
  // The three half axes of the block, turned.
  const axis = (ax: number, ay: number, az: number): [number, number, number] => {
    const [tx, ty, tz] = [2 * (qy * az - qz * ay), 2 * (qz * ax - qx * az), 2 * (qx * ay - qy * ax)];
    return [ax + qw * tx + qy * tz - qz * ty, ay + qw * ty + qz * tx - qx * tz, az + qw * tz + qx * ty - qy * tx];
  };
  const [a, b, c] = [axis(hx, 0, 0), axis(0, hy, 0), axis(0, 0, hz)];
  const rise = Math.abs(a[1]) + Math.abs(b[1]) + Math.abs(c[1]);
  const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): Point => {
    // Upright pieces that lean are wider than their foot.
    const lean = Math.hypot(b[0], b[2]) > 0.05 ? 1 : 0;
    return [x + a[0] * i + c[0] * j + b[0] * lean * i, z + a[2] * i + c[2] * j + b[2] * lean * j];
  });
  return { corners, low: y - rise, high: y + rise };
}

/** Everything at street level that a prop must keep out of. */
function obstacles(plan: Plan, layout: Layout, { works }: Built, ground: Ground): Obstacle[] {
  const found: Obstacle[] = plan.reserved.map(({ id, corners }) => ({ what: id, corners }));
  for (const { id, plot, doors } of layout.placed) {
    for (const { corners } of footprints(plot)) found.push({ what: id, corners });
    for (const { x, z, outX, outZ, width } of doors) found.push({ what: `a door of ${id}`, corners: box(x, z, [outX, outZ], width / 2 + DOORWAY.aside, DOORWAY.out) });
  }
  for (const block of works.blocks) {
    const { corners, low, high } = outlineOf(block);
    const floor = ground.heightAt(block.x, block.z);
    if (high < floor + REACH.low || low > floor + REACH.high) continue;
    found.push({ what: 'the structures', corners });
  }
  return found;
}

const spread = (corners: readonly Point[]): [number, number, number, number] => [Math.min(...corners.map(([x]) => x)), Math.max(...corners.map(([x]) => x)), Math.min(...corners.map(([, z]) => z)), Math.max(...corners.map(([, z]) => z))];

/** Finds what a prop stands in, quickly. */
function finder(all: readonly Obstacle[]): (corners: readonly Point[]) => string | undefined {
  const boxed = all.map((obstacle) => ({ ...obstacle, limits: spread(obstacle.corners) }));
  return (corners) => {
    const [x0, x1, z0, z1] = spread(corners);
    return boxed.find(({ corners: other, limits: [a0, a1, b0, b1] }) => x1 > a0 && x0 < a1 && z1 > b0 && z0 < b1 && overlap(corners, other) > 0.03)?.what;
  };
}

/** Nothing that was planted stands closer to a road than this. */
const VERGE = 0.9;

function dressing(plan: Plan, plants: readonly Plant[], streets: readonly Placement[], inArea: Inside, onRoad: Inside, inTraffic: Inside, hits: (corners: readonly Point[]) => string | undefined): { file: object; kept: Placement[]; misplaced: string[] } {
  const { clear, add } = plan.props;
  const misplaced: string[] = [];
  const cleared: { x: number; z: number; radius: number; props: string[] }[] = [];
  const kept: Placement[] = [];
  for (const placement of streets) {
    const { prop, x, z } = placement;
    if (!inArea(x, z)) continue;
    if (clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius && (!c.props || c.props.includes(prop)))) continue;
    // Weeds may grow where they like, but not on a doorstep or in a wall.
    if (hits(groundOf(placement)) === undefined) kept.push(placement);
    else cleared.push({ x: Number(x.toFixed(2)), z: Number(z.toFixed(2)), radius: 0.05, props: [prop] });
  }
  const added = add.filter(({ prop, x, z, turn, scale }) => {
    if (!(prop in PROPS)) throw new Error(`plan.json: there is no prop called ${prop}`);
    const placement = { prop, x, z, turn: (-turn * Math.PI) / 180, ...(scale === undefined ? {} : { scale }) } as Placement;
    const corners = groundOf(placement);
    const inWay = hits(corners) ?? (inTraffic(x, z) || corners.some(([cx, cz]) => inTraffic(cx, cz)) ? 'the road' : undefined) ?? (isSolid(placement.prop) && kept.some((other) => isSolid(other.prop) && Math.hypot(other.x - x, other.z - z) < 4 && overlap(corners, groundOf(other)) > 0) ? 'another prop' : undefined);
    if (inWay !== undefined) {
      misplaced.push(`${prop} at ${String(x)}, ${String(z)} is in ${inWay}`);
      return false;
    }
    kept.push(placement);
    return true;
  });
  const planted = plants.filter(({ prop, x, z, turn, scale }) => {
    if (!(prop in PROPS)) throw new Error(`plan.json: there is no prop called ${prop}`);
    const placement = { prop, x, z, turn: heading(turn), ...(scale === undefined ? {} : { scale }) } as Placement;
    const corners = groundOf(placement);
    if (hits(corners) !== undefined || [[x, z] as const, ...corners].some(([cx, cz]) => onRoad(cx, cz) || onRoad(cx + VERGE, cz) || onRoad(cx - VERGE, cz) || onRoad(cx, cz + VERGE) || onRoad(cx, cz - VERGE))) return false;
    kept.push(placement);
    return true;
  });
  return { file: { clear: [...clear, ...cleared], add: [...added, ...planted] }, kept, misplaced };
}

const round = (value: number): number => Number(value.toFixed(2));
/** Degrees clockwise from north to radians about the y axis. */
const heading = (degrees: number): number => (-degrees * Math.PI) / 180;
const looking = (x: number, z: number): number => round(Math.atan2(-x, -z));

function markSpots(plan: Plan, ground: Ground, layout: Layout, props: readonly Placement[], built: Built, hits: (corners: readonly Point[]) => string | undefined): Spots {
  const y = (x: number, z: number): number => round(ground.heightAt(x, z));
  const place = (x: number, z: number, turn: number): { x: number; y: number; z: number; heading: number } => ({ x: round(x), y: y(x, z), z: round(z), heading: turn });
  const free = (x: number, z: number, room = 0.3): boolean => hits([[x - room, z - room], [x + room, z - room], [x + room, z + room], [x - room, z + room]]) === undefined;

  const doors: Spots['doors'] = layout.placed.flatMap(({ id, doors: own }) => own.filter(({ open }) => open).map(({ x, z, outX, outZ, sign, kind }) => ({
    ...place(x + outX * 0.7, z + outZ * 0.7, looking(outX, outZ)), row: id, kind, ...(sign === undefined ? {} : { sign }),
  })));

  const { carPark } = plan;
  const deck = carPark && built.works.at([carPark.x, carPark.y, carPark.z], carPark.heading);
  // Some of the car park's columns stand in a bay. Nobody parks there.
  const blocks = deck ? built.works.blocks.map(outlineOf) : [];
  const isClear = ({ x, y: height, z, nose }: ReturnType<typeof carParkBays>[number]): boolean => {
    const at = deck?.world(x, height, z) ?? [x, height, z] as const;
    const along: Point = deck?.heading(0, nose) ?? [0, nose];
    const bay = box(at[0] - along[0] * (LARGEST.length / 2), at[2] - along[1] * (LARGEST.length / 2), along, LARGEST.width / 2, LARGEST.length);
    return !blocks.some(({ corners, low, high }) => high > at[1] + REACH.low && low < at[1] + REACH.high && overlap(bay, corners) > 0);
  };
  const parking: Spots['parking'] = [
    ...(deck ? carParkBays().filter(isClear) : []).map(({ x, y: height, z, nose, deck: level }): Spots['parking'][number] => {
      const at = deck?.world(x, height, z) ?? [x, height, z];
      return { x: round(at[0]), y: round(at[1]), z: round(at[2]), heading: looking(...(deck?.heading(0, nose) ?? [0, nose])), where: 'car-park', deck: level };
    }),
    ...plan.parking.flatMap((row) => baysOf(row).map(([x, z]): Spots['parking'][number] => ({ ...place(x, z, round(heading(row.faces))), where: 'yard', ...(row.share === undefined ? {} : { share: row.share }) }))),
  ];

  const cover: Spots['cover'] = [];
  const hide = (x: number, z: number, nx: number, nz: number, height: 'low' | 'high'): void => {
    if (free(x, z, 0.25)) cover.push({ ...place(x, z, looking(-nx, -nz)), height });
  };
  const COVERS: Partial<Record<string, [reach: number, height: 'low' | 'high']>> = { planter: [1, 'low'], 'planter-box': [0.75, 'low'], 'bin-shop': [0.95, 'low'], 'bin-twin': [0.7, 'low'], 'phone-box': [0.9, 'high'], 'phone-kiosk': [0.9, 'high'], 'post-box': [0.7, 'low'], 'cabinet-green': [0.65, 'low'], skip: [1.3, 'low'], pallets: [0.95, 'low'], 'barrier-water': [0.65, 'low'], 'sand-bag': [0.95, 'low'] };
  for (const { prop, x, z, turn } of props) {
    const [reach, height] = COVERS[prop] ?? [];
    if (reach === undefined || height === undefined) continue;
    for (const side of [1, -1]) hide(x - Math.sin(turn) * side * reach, z - Math.cos(turn) * side * reach, -Math.sin(turn) * side, -Math.cos(turn) * side, height);
  }
  // Both corners of every alley, looking along the wall.
  for (const { plot } of layout.placed) {
    const [out, right] = [[-Math.sin(plot.turn), -Math.cos(plot.turn)], [-Math.cos(plot.turn), Math.sin(plot.turn)]] as const;
    for (const [side, joined] of [[-1, plot.joinedLeft], [1, plot.joinedRight]] as const) {
      if (joined) continue;
      const edge = side * (plot.width / 2 + 0.4);
      hide(plot.x + right[0] * edge - out[0] * 0.5, plot.z + right[1] * edge - out[1] * 0.5, right[0] * side, right[1] * side, 'high');
    }
  }
  for (const { from, to, height } of plan.walls) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [tx, tz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    for (let s = 1; s < length; s += 3) for (const side of [1, -1]) hide(from[0] + tx * s + tz * side * 0.55, from[1] + tz * s - tx * side * 0.55, tz * side, -tx * side, height > 1.5 ? 'high' : 'low');
  }

  const activities: Spots['activities'] = plan.activities.map(({ kind, x, z, faces }) => ({ ...place(x, z, round(heading(faces))), kind }));
  for (const { prop, x, z, turn } of props) if (prop.startsWith('bench')) activities.push({ ...place(x, z, round(turn)), kind: 'sit' });
  const quiet = new Set(plan.rows.filter((row) => row.quiet).map(({ id }) => id));
  for (const { row, sign, kind, x, z, heading: turn } of doors) {
    // Beside the door, looking in.
    if (kind !== 'shop' || sign === undefined || quiet.has(row)) continue;
    const [px, pz] = [x + Math.cos(turn) * 1.6 - Math.sin(turn) * 0.4, z - Math.sin(turn) * 1.6 - Math.cos(turn) * 0.4];
    if (free(px, pz)) activities.push({ ...place(px, pz, looking(Math.sin(turn), Math.cos(turn))), kind: 'window-shop' });
  }

  const roof = (carPark?.y ?? 0) + CAR_PARK.decks * CAR_PARK.storey;
  return {
    spawns: plan.spawns.map(({ id, x, z, faces, on }) => ({ id, ...place(x, z, round(heading(faces))), ...(on === 'car-park' ? { y: round(roof) } : {}) })),
    doors,
    parking,
    cover,
    activities: activities.filter(({ x, z, kind }) => kind === 'sit' || free(x, z, 0.2)),
    ...(plan.footpaths.length > 0 && {
      footpaths: plan.footpaths.map(({ id, points, width }) => ({ id, width, points: points.map(([x, z]) => [x, round(ground.heightAt(x, z)), z] as const) })),
    }),
  };
}

// --- The town that every district stands in ----------------------------------------------------------------

function readTown() {
  const map = Object.fromEntries(['landmarks', 'river', 'districts', 'roads', 'rail'].map((name) => [name, read(`data/map/${name}.json`)])) as unknown as MapData;
  const profiles = read('data/terrain/profiles.json') as Profiles;
  const terrain = new HeightField(NEAR, unpack(new Uint8Array(inflateRawSync(readFileSync('data/terrain/heights.bin')))).near);
  const streets = layOut(map.roads, profiles);
  const roads = buildRoads(streets, (x, z) => terrain.heightAt(x, z));
  const surface = new Surface(roads, GROUND_LAYERS);
  const lanes = new Surface(roads, ['asphalt', 'asphalt-worn']);
  const lines = new Map((profiles as { lines: { id: string; samples: [number, number][] }[] }).lines.map(({ id, samples }) => [id, samples.map(([x, z]): Point => [x, z])]));
  return {
    map,
    roadLine: (id: string): readonly Point[] => {
      const line = lines.get(id);
      if (!line) throw new Error(`plan.json: there is no road called ${id}`);
      return line;
    },
    ground: new Ground({ terrain: (x, z) => terrain.heightAt(x, z), road: (x, z, ceiling) => surface.heightAt(x, z, ceiling) }),
    onRoad: (x: number, z: number): boolean => surface.heightAt(x, z, terrain.heightAt(x, z) + 1.5) !== undefined,
    inTraffic: (x: number, z: number): boolean => lanes.heightAt(x, z, terrain.heightAt(x, z) + 1.5) !== undefined,
    streets: dressStreets(map, profiles, streets).placements,
  };
}

let known: ReturnType<typeof readTown> | undefined;
const town = (): ReturnType<typeof readTown> => (known ??= readTown());

/** Whether a district looks after a place: what its plan says, or the inside of its border on the map, less what other plans say. */
function areaOf(id: string, plan: Plan, map: MapData): Inside {
  const inside = ({ minX, minZ, maxX, maxZ }: Area) => (x: number, z: number): boolean => x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  if (plan.area) return inside(plan.area);
  const district = map.districts.districts.find((one) => one.id === id);
  if (!district) throw new Error(`${id}/plan.json needs an area, because data/map/districts.json has no district of that name`);
  const border = borderPoints(district.border, map);
  const others = districtIds().flatMap((other) => {
    const area = other === id ? undefined : readPlan(path.join(DISTRICTS, other))?.area;
    return area ? [inside(area)] : [];
  });
  return (x, z) => contains(border, [x, z]) && !others.some((other) => other(x, z));
}

/** Every district with a folder. */
export const districtIds = (): string[] => readdirSync(DISTRICTS, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort();

function readPlan(folder: string): Plan | undefined {
  const file = path.join(folder, 'plan.json');
  return existsSync(file) ? complete(read(file) as PlanFile) : undefined;
}

function readPlaces(folder: string): LandmarkPlace[] {
  const file = path.join(folder, 'landmarks.json');
  if (!existsSync(file)) return [];
  const list = read(file);
  const problems = problemsOf(list, modelNames());
  if (problems.length > 0) throw new Error(`${file}:\n  ${problems.join('\n  ')}`);
  return list as LandmarkPlace[];
}

/** Round everything that `near.bin` holds. */
function limitsOf(pieces: readonly Piece[], { works, lamps }: Built): Area {
  const area: Area = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
  const include = (x: number, z: number): void => {
    area.minX = Math.min(area.minX, Math.floor(x));
    area.minZ = Math.min(area.minZ, Math.floor(z));
    area.maxX = Math.max(area.maxX, Math.ceil(x));
    area.maxZ = Math.max(area.maxZ, Math.ceil(z));
  };
  for (const values of [...pieces.map(({ triangles }) => triangles), ...[...works.batches.values()].map(({ position }) => position)]) {
    for (let i = 0; i < values.length; i += 3) include(values[i] ?? 0, values[i + 2] ?? 0);
  }
  for (const { position: [x, , z] } of lamps) include(x, z);
  return area;
}

/** `folder` is where its files are, if not with the others. */
export async function buildDistrict(id: string, folder = path.join(DISTRICTS, id)): Promise<DistrictFiles> {
  const { map, ground, onRoad, inTraffic, streets, roadLine } = town();
  const landmarks = readPlaces(folder);
  const own = readPlan(folder);
  const plan = own ?? complete({});
  const layout = new Layout(plan, map.roads, ground, onRoad, plan.carPark ? [{ id: 'car-park', corners: carParkOutline(plan.carPark) }] : []);
  const plots: Plot[] = layout.placed.map(({ plot }) => plot);
  const doorsteps = doorstepsOf(layout.placed.flatMap(({ plot, doors }) => doors.map((door) => ({ ...door, style: plot.style }))), (x, z) => ground.heightAt(x, z));
  const built = buildStructures(plan, siteOf(ground, plots), doorsteps);
  const zones = [...alleys(plan), ...plan.zones];
  const heights = layersOf(zones);
  const pieces = [...plan.blocks.map(({ corners }) => ground.sheet(corners)), ...zones.map((zone, i) => ground.zone(zone, heights[i] ?? 0))];
  const hits = finder(obstacles(plan, layout, built, ground));
  const { file, kept, misplaced } = dressing(plan, grow(plan.planting, roadLine), streets, own ? areaOf(id, plan, map) : () => false, onRoad, inTraffic, hits);
  const spots = markSpots(plan, ground, layout, kept, built, hits);
  const groups = (value: object): string => `{\n${Object.entries(value).map(([name, list]) => `"${name}": ${lines(list as object[]).trimEnd()}`).join(',\n')}\n}\n`;
  const binaries: Record<string, Uint8Array> = {};
  if (own) {
    binaries['near.bin'] = bakeNear({ ground, pieces, works: built.works, lamps: built.lamps });
    binaries['far.bin'] = await bakeFar({ pieces, works: built.works }, limitsOf(pieces, built));
  }
  if (landmarks.length > 0) {
    const models = new Map<string, Model>();
    for (const { model } of landmarks) if (!models.has(model)) models.set(model, await readModelFile(model));
    binaries['landmarks.bin'] = bakeLandmarks(landmarks, models);
  }
  return {
    plan, ground, pieces, onRoad, inTraffic, layout, built, doorsteps, landmarks, props: kept, spots, misplaced, binaries,
    files: own ? { 'buildings.json': lines(plots), 'props.json': groups(file), 'spots.json': groups(spots) } : {},
    dropped: layout.dropped,
  };
}
