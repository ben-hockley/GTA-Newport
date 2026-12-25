/** Joins the pavements of `walk.json` to the places that people go to. */
import { readdirSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { Detour, init, NavMesh, NavMeshParams, NavMeshQuery, QueryFilter, UnsignedCharArray } from 'recast-navigation';
import { Flag, MAX_POLYS, ORIGIN, TILE, unpack } from '../../src/ai/crowd/grid.ts';
import type { Point, SpotKind, StreetCrossing, StreetPath, Streets, StreetSpot } from '../../src/ai/crowd/streets.ts';
import { borderPoints, contains } from '../map/geometry.ts';
import { loadMap } from '../map/load.ts';
import type { WalkFile, WalkPath } from '../roads/types.ts';
import { districtSpots, type Place } from './spots.ts';

const data = new URL('../../data/', import.meta.url);
export const crowdFolder = new URL('generated/crowd/', data);

/** Metres that a place may be from a pavement. */
const REACH = 45;
/** Places closer together than this leave the pavement at the same node. */
const TOGETHER = 3;
/** Metres from the end of a footpath to the pavement that it joins. */
const JOIN = 12;

const read = (name: string): unknown => JSON.parse(readFileSync(new URL(name, data), 'utf8'));
const round = (value: number): number => Math.round(value * 100) / 100;

/** The doors and other places to go of every district. */
function placesOf(): Place[] {
  return districtSpots().flatMap(({ doors = [], activities = [] }) => [...doors.map((door) => ({ ...door, sign: door.kind === 'shop' ? 'shop' : '', kind: 'door' })), ...activities]);
}

/** Every tile on disk, in one navigation mesh. */
export async function loadMesh(): Promise<NavMeshQuery> {
  await init();
  const mesh = new NavMesh();
  mesh.initTiled(NavMeshParams.create({ orig: { ...ORIGIN }, tileWidth: TILE, tileHeight: TILE, maxTiles: 4096, maxPolys: MAX_POLYS / 2 }));
  for (const name of readdirSync(crowdFolder).filter((each) => each.endsWith('.bin'))) {
    for (const { data: tile } of unpack(inflateRawSync(readFileSync(new URL(name, crowdFolder))))) {
      const array = new UnsignedCharArray();
      array.copy(tile);
      mesh.addTile(array, Detour.DT_TILE_FREE_DATA, 0);
    }
  }
  return new NavMeshQuery(mesh, { maxNodes: 4096 });
}

let pavement: QueryFilter | undefined;

/** The way over the navigation mesh, if it leads all the way there without a great detour. */
export function wayBetween(query: NavMeshQuery, [ax, ay, az]: Point, [bx, by, bz]: Point): Point[] | undefined {
  if (!pavement) {
    pavement = new QueryFilter();
    pavement.includeFlags = Flag.foot;
    pavement.excludeFlags = Flag.road;
  }
  const [from, to] = [{ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }];
  const { success, path } = query.computePath(from, to, { filter: pavement, halfExtents: { x: 0.9, y: 1.2, z: 0.9 }, maxPathPolys: 256 });
  const last = path.at(-1);
  if (!success || !last || Math.hypot(last.x - bx, last.z - bz) > 1.1) return undefined;
  const long = path.reduce((sum, { x, z }, i) => sum + Math.hypot(x - (path[i - 1]?.x ?? x), z - (path[i - 1]?.z ?? z)), 0);
  return long > Math.hypot(ax - bx, az - bz) * 1.5 + 6 ? undefined : path.map(({ x, y, z }) => [x, y, z]);
}

/** Metres from the middle of a side of a pedestrian street towards the middle of the street. */
const INWARDS = 1.5;

/** Streets without cars have a path along each side. People use the middle as well, so both reach there. */
function widened(path: WalkPath, all: readonly WalkPath[]): { width: number; points: Point[] } {
  const other = (id: string): string => id.replace(/(left|right)$/, (side) => (side === 'left' ? 'right' : 'left'));
  const partner = all.find(({ from, to }) => from === other(path.from) && to === other(path.to));
  if (!partner) return path;
  const points = path.points.map((point, i): Point => {
    // The ends belong to other paths too.
    if (i === 0 || i === path.points.length - 1) return point;
    const across = partner.points.reduce((best, each) => (Math.hypot(each[0] - point[0], each[2] - point[2]) < Math.hypot(best[0] - point[0], best[2] - point[2]) ? each : best));
    const far = Math.hypot(across[0] - point[0], across[2] - point[2]) || 1;
    return [round(point[0] + ((across[0] - point[0]) / far) * INWARDS), point[1], round(point[2] + ((across[2] - point[2]) / far) * INWARDS)];
  });
  return { width: path.width + INWARDS * 2, points };
}

export interface Shelter {
  x: number;
  z: number;
  /** Radians to the left. At 0 it opens to the north. */
  turn: number;
}

export function buildStreets(query: NavMeshQuery, shelters: readonly Shelter[]): { streets: Streets; dropped: Place[] } {
  const map = loadMap();
  const walk = read('generated/nav/walk.json') as WalkFile;
  const borders = map.districts.districts.map(({ border }) => borderPoints(border, map));
  const districtAt = ([x, , z]: Point): number => Math.max(0, borders.findIndex((border) => contains(border, [x, z])));
  const nodes: Point[] = walk.nodes.map(({ at }) => at);
  const nodeNumber = new Map(walk.nodes.map(({ id }, i) => [id, i]));
  const crossings = walk.crossings.map(({ id, kind, depth, node, phase, phases }): StreetCrossing => ({ id, kind, depth, ...(phase !== undefined && phases !== undefined && { node: node ?? id, phase, phases }) }));
  const crossingNumber = new Map(crossings.map(({ id }, i) => [id, i]));
  let paths = walk.paths.map((each): StreetPath => {
    const { from, to, crossing } = each;
    const { width, points } = each.kind === 'pedestrian' ? widened(each, walk.paths) : each;
    const middle = points[Math.floor(points.length / 2)] ?? [0, 0, 0];
    const number = crossing === undefined ? undefined : crossingNumber.get(crossing);
    return { from: nodeNumber.get(from) ?? 0, to: nodeNumber.get(to) ?? 0, width, district: districtAt(middle), ...(number !== undefined && { crossing: number }), points };
  });

  const places: Place[] = [...placesOf(), ...shelters.map(({ x, z, turn }) => {
    // They queue at the open front, a little to one side of the bench.
    const [ahead, beside] = [{ x: -Math.sin(turn), z: -Math.cos(turn) }, { x: Math.cos(turn), z: -Math.sin(turn) }];
    return { x: x + ahead.x * 0.75 + beside.x * 0.4, y: NaN, z: z + ahead.z * 0.75 + beside.z * 0.4, heading: turn, kind: 'bus-stop' };
  })];
  const spots: StreetSpot[] = [];
  const dropped: Place[] = [];
  interface OnPath { path: StreetPath; i: number; at: Point; away: number }
  /** The closest point of any pavement. */
  const nearest = (x: number, y: number, z: number, reach: number): OnPath | undefined => {
    let best: OnPath | undefined;
    for (const path of paths) {
      if (path.crossing !== undefined) continue;
      for (let i = 1; i < path.points.length; i++) {
        const [a, b] = [path.points[i - 1], path.points[i]];
        if (!a || !b) continue;
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
        const at: Point = [round(a[0] + dx * t), round(a[1] + (b[1] - a[1]) * t), round(a[2] + dz * t)];
        const away = Math.hypot(x - at[0], z - at[2]);
        // Another street may pass overhead.
        if (away > Math.min(reach, best?.away ?? Infinity) || Math.abs(at[1] - (Number.isNaN(y) ? at[1] : y)) > 6) continue;
        best = { path, i, at, away };
      }
    }
    return best;
  };
  /** The node at a point of a path, which is cut in two there unless a node is close. */
  const nodeAt = ({ path, i, at }: OnPath): number => {
    const near = [path.from, path.to].find((node) => Math.hypot((nodes[node]?.[0] ?? 0) - at[0], (nodes[node]?.[2] ?? 0) - at[2]) < TOGETHER);
    if (near !== undefined) return near;
    const node = nodes.push(at) - 1;
    const rest: StreetPath = { ...path, from: node, points: [at, ...path.points.slice(i)] };
    paths = paths.flatMap((each) => (each === path ? [{ ...path, to: node, points: [...path.points.slice(0, i), at] }, rest] : [each]));
    return node;
  };

  for (const { width, points } of districtSpots().flatMap(({ footpaths = [] }) => footpaths)) {
    const [first, last] = [points[0], points.at(-1)];
    if (!first || !last) continue;
    // One end after the other, because the first may cut the path that the second joins.
    const [from, to] = [first, last].map(([x, y, z]): number => {
      const joined = nearest(x, y, z, JOIN);
      return joined ? nodeAt(joined) : nodes.push([x, y, z]) - 1;
    });
    if (from === undefined || to === undefined) continue;
    const whole = [nodes[from] ?? first, ...points, nodes[to] ?? last];
    paths.push({ from, to, width, district: districtAt(points[Math.floor(points.length / 2)] ?? first), points: whole });
  }

  for (const place of places) {
    const best = nearest(place.x, place.y, place.z, REACH);
    if (!best) {
      dropped.push(place);
      continue;
    }
    const at: Point = [round(place.x), round(Number.isNaN(place.y) ? best.at[1] : place.y), round(place.z)];
    if (!wayBetween(query, best.at, at)) {
      dropped.push(place);
      continue;
    }
    spots.push({ kind: place.kind as SpotKind, at, heading: round(place.heading), node: nodeAt(best), ...(place.sign && { shop: true }) });
  }
  return { streets: { districts: map.districts.districts.map(({ id }) => id), nodes, paths, crossings, spots }, dropped };
}
