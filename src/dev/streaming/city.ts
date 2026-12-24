/** A made-up city along the real roads, as full as the finished one, to test loading with. Nothing here is in the game. */
import { banks, bounds, contains, distanceToLine, roadPoints, water } from '../../../tools/map/geometry.ts';
import type { MapData, Point, Road } from '../../../tools/map/types.ts';
import type { BuildingStyle, Plot } from '../../world/buildings/plot.ts';
import { buildingRow } from '../../world/buildings/row.ts';
import { Carriageways } from '../../world/props/streets.ts';

type Styles = readonly (readonly [BuildingStyle, number])[];

const BIG: Styles = [['industrial-shed', 0.5], ['modern-retail', 0.3], ['warehouse', 0.2]];
const STYLES: Record<Road['class'], Styles> = {
  motorway: BIG,
  trunk: BIG,
  primary: [['concrete-block', 0.3], ['high-street', 0.3], ['modern-retail', 0.2], ['civic-stone', 0.2]],
  secondary: [['bay-terrace', 1]],
  residential: [['victorian-terrace', 1]],
  service: BIG,
  pedestrian: [['high-street', 0.85], ['civic-stone', 0.15]],
};
/** Between the backs of one street's houses and the next made-up street behind them. */
const BEHIND = 34;

/** How far the houses stay from a camera, in metres. */
const VIEWPOINT = 8;

/** Rows along both sides of every road, and `depth` more behind each. No building stands on a viewpoint. */
export function city(map: MapData, ground: (x: number, z: number) => number, depth: number, viewpoints: readonly Point[] = []): Plot[] {
  const lanes = new Carriageways(map);
  const river = water(map.river);
  const { west, east } = banks(map.river);
  const wet = (p: Point): boolean => contains(river, p) || distanceToLine(p, west) < 12 || distanceToLine(p, east) < 12;
  const onRails = (p: Point): boolean => map.rail.lines.some((line) => distanceToLine(p, line.points) < 12);
  const taken = new Set<string>();
  const CELL = 4;
  for (const [x, z] of viewpoints) {
    for (let dx = -VIEWPOINT; dx <= VIEWPOINT; dx += CELL / 2) {
      for (let dz = -VIEWPOINT; dz <= VIEWPOINT; dz += CELL / 2) taken.add(`${String(Math.round((x + dx) / CELL))},${String(Math.round((z + dz) / CELL))}`);
    }
  }
  const cellsOf = ({ x, z, width, depth: deep, turn }: Plot): string[] => {
    const cells: string[] = [];
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    for (let aside = -width / 2; aside <= width / 2; aside += CELL / 2) {
      for (let behind = 0; behind <= deep; behind += CELL / 2) {
        cells.push(`${String(Math.round((x + aside * c + behind * s) / CELL))},${String(Math.round((z - aside * s + behind * c) / CELL))}`);
      }
    }
    return cells;
  };
  const corners = ({ x, z, width, depth: deep, turn }: Plot): Point[] => {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    return ([[-0.5, 0], [0.5, 0], [0, 0.5], [-0.5, 1], [0.5, 1]] as const).map(([aside, behind]) => [x + aside * width * c + behind * deep * s, z - aside * width * s + behind * deep * c]);
  };
  const free = (plot: Plot): boolean => {
    for (const p of corners(plot)) {
      if (p[0] < bounds.minX || p[0] > bounds.maxX || p[1] < bounds.minZ || p[1] > bounds.maxZ) return false;
      if (lanes.over(p, 3) || wet(p) || onRails(p)) return false;
    }
    return !cellsOf(plot).some((cell) => taken.has(cell));
  };

  const plots: Plot[] = [];
  let seed = 0;
  for (let row = 0; row <= depth; row++) {
    for (const road of map.roads.roads) {
      if (road.tunnel || road.crossing) continue;
      const line = roadPoints(road, map.roads);
      line?.forEach((b, i) => {
        const a = line[i - 1];
        if (!a) return;
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 24) return;
        const [dx, dz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        const front = road.width / 2 + Math.max(road.pavement.left, road.pavement.right) + (road.pavement.left ? 2 : 14) + row * BEHIND;
        const styles = row === 0 ? STYLES[road.class] : road.pavement.left ? STYLES.residential : BIG;
        for (const side of [1, -1]) {
          const at = (along: number): [number, number] => [a[0] + dx * along - dz * side * front, a[1] + dz * along + dx * side * front];
          // From left to right as seen from the road.
          const [from, to] = side === -1 ? [at(4), at(length - 4)] : [at(length - 4), at(4)];
          // Neighbours in a row touch, so they are not in each other's way.
          const own = buildingRow({ from, to, style: styles, seed: ++seed, ground, wear: 0.45 }).filter(free);
          for (const plot of own) plot.drop = 0.6 + plot.y - Math.min(...corners(plot).map(([x, z]) => ground(x, z)));
          for (const plot of own) for (const cell of cellsOf(plot)) taken.add(cell);
          plots.push(...own);
        }
      });
    }
  }
  return plots;
}

/** The middle of the ring road, in driving order and closed, with heights. */
export function ringRoad(map: MapData, profiles: { lines: readonly { id: string; samples: readonly (readonly (number | string)[])[] }[] }): [number, number, number][] {
  const lines = new Map(profiles.lines.map(({ id, samples }) => [id, samples]));
  const points: [number, number, number][] = [];
  for (const id of map.roads.ring) {
    const own = (lines.get(id) ?? []).map(([x, z, y]): [number, number, number] => [Number(x), Number(y), Number(z)]);
    const last = points.at(-1);
    const [first, end] = [own[0], own.at(-1)];
    if (!first || !end) throw new Error(`There are no heights for ${id}`);
    const away = (p: [number, number, number]): number => (last ? Math.hypot(p[0] - last[0], p[2] - last[2]) : 0);
    // The ring may follow a road from its far end.
    points.push(...(last && away(end) < away(first) ? own.reverse() : own));
  }
  return points;
}
