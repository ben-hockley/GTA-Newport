/** Makes the generated files of `data/districts/centre/`, as text. */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { Plot } from '../../src/world/buildings/plot.ts';
import { Ground } from '../../src/world/districts/centre/ground.ts';
import { footprints, Layout, overlap } from '../../src/world/districts/centre/layout.ts';
import { siteOf } from '../../src/world/districts/centre/site.ts';
import type { Spots } from '../../src/world/districts/centre/spots.ts';
import { baysOf, buildStructures, type Built, carParkOutline, doorstepsOf } from '../../src/world/districts/centre/structures.ts';
import { bays as carParkBays } from '../../src/world/districts/centre/car-park.ts';
import type { Plan, Point } from '../../src/world/districts/centre/types.ts';
import { PROPS } from '../../src/world/props/catalogue.ts';
import type { Placement } from '../../src/world/props/field.ts';
import { groundOf, isSolid } from '../../src/world/props/scatter.ts';
import { dressStreets } from '../../src/world/props/streets.ts';
import type { MapData } from '../map/types.ts';
import { buildRoads } from '../../src/world/roads/build.ts';
import { layOut, type Profiles } from '../../src/world/roads/layout.ts';
import { GROUND_LAYERS, Surface } from '../../src/world/roads/surface.ts';
import { NEAR, unpack } from '../../src/world/terrain/format.ts';
import { HeightField } from '../../src/world/terrain/heights.ts';

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

export interface CentreFiles {
  plan: Plan;
  ground: Ground;
  /** Whether a road or a pavement is at a place. */
  onRoad: (x: number, z: number) => boolean;
  /** Whether cars drive at a place. Streets for people on foot do not count. */
  inTraffic: (x: number, z: number) => boolean;
  layout: Layout;
  built: Built;
  /** Everything small that stands in the centre, the rules' and the plan's. */
  props: readonly Placement[];
  spots: Spots;
  /** Props of the plan that stand in something. They are left out. */
  misplaced: readonly string[];
  files: Record<string, string>;
  dropped: readonly string[];
}

const millimetres = (value: unknown): unknown => (typeof value === 'number' ? Number(value.toFixed(4)) : value);

/** One entry on each line, so that changes can be read. */
const lines = (list: readonly object[]): string => `[\n${list.map((item) => JSON.stringify(item, (_, value: unknown) => millimetres(value))).join(',\n')}\n]\n`;

/** Near enough to the centre to matter to it. */
const AREA = { minX: -330, maxX: 140, minZ: -270, maxZ: 540 };
/** Kept free in front of a door: this far out, and this much on each side of it. */
const DOORWAY = { out: 1.3, aside: 0.15 };
/** Nobody bumps into what is higher than this, or steps over what is lower. */
const REACH = { low: 0.25, high: 2 };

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

/** Everything at street level that a prop must keep out of. */
function obstacles(plan: Plan, layout: Layout, { works }: Built, ground: Ground): Obstacle[] {
  const found: Obstacle[] = plan.reserved.map(({ id, corners }) => ({ what: id, corners }));
  for (const { id, plot, doors } of layout.placed) {
    for (const { corners } of footprints(plot)) found.push({ what: id, corners });
    for (const { x, z, outX, outZ, width } of doors) found.push({ what: `a door of ${id}`, corners: box(x, z, [outX, outZ], width / 2 + DOORWAY.aside, DOORWAY.out) });
  }
  for (const { x, y, z, hx, hy, hz, turn: [qx, qy, qz, qw] } of works.blocks) {
    // The three half axes of the block, turned.
    const axis = (ax: number, ay: number, az: number): [number, number, number] => {
      const [tx, ty, tz] = [2 * (qy * az - qz * ay), 2 * (qz * ax - qx * az), 2 * (qx * ay - qy * ax)];
      return [ax + qw * tx + qy * tz - qz * ty, ay + qw * ty + qz * tx - qx * tz, az + qw * tz + qx * ty - qy * tx];
    };
    const [a, b, c] = [axis(hx, 0, 0), axis(0, hy, 0), axis(0, 0, hz)];
    const rise = Math.abs(a[1]) + Math.abs(b[1]) + Math.abs(c[1]);
    const floor = ground.heightAt(x, z);
    if (y + rise < floor + REACH.low || y - rise > floor + REACH.high) continue;
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): Point => {
      // Upright pieces that lean are wider than their foot.
      const lean = Math.hypot(b[0], b[2]) > 0.05 ? 1 : 0;
      return [x + a[0] * i + c[0] * j + b[0] * lean * i, z + a[2] * i + c[2] * j + b[2] * lean * j];
    });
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

function dressing(plan: Plan, streets: readonly Placement[], inTraffic: CentreFiles['inTraffic'], hits: (corners: readonly Point[]) => string | undefined): { file: object; kept: Placement[]; misplaced: string[] } {
  const { clear, add } = plan.props;
  const misplaced: string[] = [];
  const cleared: { x: number; z: number; radius: number; props: string[] }[] = [];
  const kept: Placement[] = [];
  for (const placement of streets) {
    const { prop, x, z } = placement;
    if (x < AREA.minX || x > AREA.maxX || z < AREA.minZ || z > AREA.maxZ) continue;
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
  return { file: { clear: [...clear, ...cleared], add: added }, kept, misplaced };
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

  const deck = built.works.at([plan.carPark.x, plan.carPark.y, plan.carPark.z], plan.carPark.heading);
  const parking: Spots['parking'] = [
    ...carParkBays().map(({ x, y: height, z, nose, deck: level }): Spots['parking'][number] => {
      const at = deck.world(x, height, z);
      return { x: round(at[0]), y: round(at[1]), z: round(at[2]), heading: looking(...deck.heading(0, nose)), where: 'car-park', deck: level };
    }),
    ...plan.parking.flatMap((row) => baysOf(row).map(([x, z]): Spots['parking'][number] => ({ ...place(x, z, round(heading(row.faces))), where: 'yard' }))),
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
  for (const { row, sign, kind, x, z, heading: turn } of doors) {
    // Beside the door, looking in.
    if (kind !== 'shop' || sign === undefined || /queens|heid/.test(row)) continue;
    const [px, pz] = [x + Math.cos(turn) * 1.6 - Math.sin(turn) * 0.4, z - Math.sin(turn) * 1.6 - Math.cos(turn) * 0.4];
    if (free(px, pz)) activities.push({ ...place(px, pz, looking(Math.sin(turn), Math.cos(turn))), kind: 'window-shop' });
  }

  const roof = plan.carPark.y + 4 * 3.1;
  return {
    spawns: plan.spawns.map(({ id, x, z, faces }) => ({ id, ...place(x, z, round(heading(faces))), ...(id === 'car-park-roof' ? { y: round(roof) } : {}) })),
    doors,
    parking,
    cover,
    activities: activities.filter(({ x, z, kind }) => kind === 'sit' || free(x, z, 0.2)),
  };
}

export function buildCentre(): CentreFiles {
  const map = Object.fromEntries(['landmarks', 'river', 'districts', 'roads', 'rail'].map((name) => [name, read(`data/map/${name}.json`)])) as unknown as MapData;
  const profiles = read('data/terrain/profiles.json') as Profiles;
  const plan = read('data/districts/centre/plan.json') as Plan;
  const terrain = new HeightField(NEAR, unpack(new Uint8Array(inflateRawSync(readFileSync('data/terrain/heights.bin')))).near);
  const streets = layOut(map.roads, profiles);
  const roads = buildRoads(streets, (x, z) => terrain.heightAt(x, z));
  const surface = new Surface(roads, GROUND_LAYERS);
  const lanes = new Surface(roads, ['asphalt', 'asphalt-worn']);
  const ground = new Ground({ terrain: (x, z) => terrain.heightAt(x, z), road: (x, z, ceiling) => surface.heightAt(x, z, ceiling) });
  const onRoad = (x: number, z: number): boolean => surface.heightAt(x, z, terrain.heightAt(x, z) + 1.5) !== undefined;
  const inTraffic = (x: number, z: number): boolean => lanes.heightAt(x, z, terrain.heightAt(x, z) + 1.5) !== undefined;
  const layout = new Layout(plan, map.roads, ground, onRoad, [{ id: 'car-park', corners: carParkOutline(plan) }]);
  const plots: Plot[] = layout.placed.map(({ plot }) => plot);
  const doorsteps = doorstepsOf(layout.placed.flatMap(({ plot, doors }) => doors.map((door) => ({ ...door, style: plot.style }))), (x, z) => ground.heightAt(x, z));
  const built = buildStructures(plan, siteOf(ground, plots), doorsteps);
  const hits = finder(obstacles(plan, layout, built, ground));
  const { file, kept, misplaced } = dressing(plan, dressStreets(map, profiles, streets).placements, inTraffic, hits);
  const spots = markSpots(plan, ground, layout, kept, built, hits);
  const groups = (value: object): string => `{\n${Object.entries(value).map(([name, list]) => `"${name}": ${lines(list as object[]).trimEnd()}`).join(',\n')}\n}\n`;
  return {
    plan, ground, onRoad, inTraffic, layout, built, props: kept, spots, misplaced,
    files: { 'buildings.json': lines(plots), 'doorsteps.json': lines(doorsteps), 'props.json': groups(file), 'spots.json': groups(spots) },
    dropped: layout.dropped,
  };
}
