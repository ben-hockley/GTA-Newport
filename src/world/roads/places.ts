/** Where people walk and cross, where cars park and where rain gathers. */
import type { Point } from '../../../tools/map/types.ts';
import type { Crossing, ParkingBay, Place, PlaceFile, Puddle, WalkFile, WalkNode, WalkPath } from '../../../tools/roads/types.ts';
import { type Arm, type Junction, type Layout, wayHeight, type Way } from './layout.ts';
import { BAY, type ParkingStrip } from './lanes.ts';
import { seeded } from './random.ts';
import type { Surface } from './surface.ts';

const round = (value: number): number => Number(value.toFixed(2));
/** Room for a person between the path and the kerb or a wall is part of the width; this is what props take. */
const FURNITURE = 0.6;

type Side = 'left' | 'right';

export function buildWalk(layout: Layout, surface: Surface): WalkFile {
  const nodes: WalkNode[] = [];
  const paths: WalkPath[] = [];
  const crossings: Crossing[] = [];
  const known = new Set<string>();
  const place = ([x, z]: Point, near: number): Place => [round(x), round(surface.heightAt(x, z, near + 1) ?? near), round(z)];
  const node = (id: string, at: Place): string => {
    if (!known.has(id)) nodes.push({ id, at });
    known.add(id);
    return id;
  };
  const spot = (way: Way, along: number, left: number): Place => {
    const { x, z, tx, tz } = way.line.at(along);
    return place([x + tz * left, z - tx * left], wayHeight(way, along, left));
  };
  /** Middle of a pavement, metres left of the road's line. */
  const middle = (way: Way, side: Side): number => {
    const { pavement } = way.road;
    return side === 'left' ? way.half + pavement.left / 2 : -way.half - pavement.right / 2;
  };

  for (const way of layout.ways) {
    const { road, start, end } = way;
    const sides = (['left', 'right'] as const).filter((side) => road.pavement[side] > 0.9);
    if (sides.length === 0 || road.tunnel) continue;
    interface Stop {
      along: number;
      id: string;
      crossing?: Omit<Crossing, 'ends'>;
    }
    const stops: Stop[] = [{ along: start, id: `${road.id}/start` }, { along: end, id: `${road.id}/end` }];
    way.arms.forEach((arm, i) => {
      const at = arm.crossing ? (arm.crossing.from + arm.crossing.to) / 2 : arm.cut + 1.2;
      if (sides.length < 2 || arm.node.junction === 'end' || at > way.line.length / 2) return;
      const signals = arm.control === 'signals' && arm.crossing;
      const id = `${road.id}/${i === 0 ? 'from' : 'to'}`;
      stops.push({
        along: arm.along(at),
        id,
        crossing: {
          id, kind: signals ? 'signals' : 'informal', road: road.id, node: arm.node.id,
          depth: arm.crossing ? round(arm.crossing.to - arm.crossing.from) : 2,
          ...(signals && { phase: arm.phase, phases: arm.phases }),
        },
      });
    });
    for (const drop of way.drops) {
      const id = `${road.id}/crossing`;
      stops.push({
        along: (drop.from + drop.to) / 2,
        id,
        crossing: { id, kind: drop.kind ?? 'informal', road: road.id, depth: round(drop.to - drop.from), ...(drop.kind === 'pelican' && { phase: 0, phases: 2 }) },
      });
    }
    stops.sort((a, b) => a.along - b.along);
    for (const side of sides) {
      const left = middle(way, side);
      const width = round(Math.max(1, road.pavement[side] - FURNITURE));
      stops.forEach((stop, i) => {
        node(`${stop.id}/${side}`, spot(way, stop.along, left));
        const before = stops[i - 1];
        if (!before) return;
        const count = Math.max(1, Math.ceil((stop.along - before.along) / 8));
        const points = Array.from({ length: count + 1 }, (_, k) => spot(way, before.along + ((stop.along - before.along) * k) / count, left));
        paths.push({ from: `${before.id}/${side}`, to: `${stop.id}/${side}`, kind: road.class === 'pedestrian' ? 'pedestrian' : 'pavement', width, points });
      });
    }
    for (const { along, id, crossing } of stops) {
      if (!crossing || sides.length < 2) continue;
      const ends: [Place, Place] = [spot(way, along, way.half + 0.3), spot(way, along, -way.half - 0.3)];
      const [a, b] = [spot(way, along, middle(way, 'left')), spot(way, along, middle(way, 'right'))];
      crossings.push({ ...crossing, ends });
      paths.push({ from: `${id}/left`, to: `${id}/right`, kind: road.class === 'pedestrian' ? 'pedestrian' : 'crossing', width: crossing.depth, points: [a, ends[0], ends[1], b], crossing: id });
    }
  }

  const corner = (junction: Junction, index: number): void => {
    const a = junction.arms[index];
    const b = junction.arms[(index + 1) % junction.arms.length];
    if (!a || !b || a === b || a.pavement.cw < 0.9 || b.pavement.ccw < 0.9) return;
    const { inner, outer } = junction.edge(index);
    const count = 12;
    const along = (line: readonly Point[], share: number): Point => {
      const lengths = line.map((p, i) => (i > 0 ? Math.hypot(p[0] - (line[i - 1]?.[0] ?? 0), p[1] - (line[i - 1]?.[1] ?? 0)) : 0));
      let rest = share * lengths.reduce((sum, length) => sum + length, 0);
      for (let i = 1; i < line.length; i++) {
        const [p, q, length] = [line[i - 1], line[i], lengths[i] ?? 0];
        if (p && q && (rest <= length || i === line.length - 1)) {
          const t = length > 0 ? Math.min(1, rest / length) : 0;
          return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        }
        rest -= length;
      }
      return line[0] ?? [0, 0];
    };
    const points = Array.from({ length: count + 1 }, (_, i): Place => {
      const [p, q] = [along(inner, i / count), along(outer, i / count)];
      const middleOf: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      return place(middleOf, junction.height(...middleOf));
    });
    const end = (arm: Arm, clockwise: boolean): string => {
      const side: Side = arm.left(clockwise ? 1 : -1) > 0 ? 'left' : 'right';
      return `${arm.way.road.id}/${arm.outward ? 'start' : 'end'}/${side}`;
    };
    paths.push({ from: end(a, true), to: end(b, false), kind: 'pavement', width: round(Math.max(1, Math.min(a.pavement.cw, b.pavement.ccw) - FURNITURE)), points });
  };
  for (const junction of layout.junctions) {
    if (junction.arms.length > 1) junction.arms.forEach((_, i) => { corner(junction, i); });
  }
  // Paths end exactly at their nodes.
  const at = new Map(nodes.map((n) => [n.id, n.at]));
  const complete = paths.filter(({ from, to }) => at.has(from) && at.has(to));
  for (const path of complete) {
    const [first, last] = [at.get(path.from), at.get(path.to)];
    if (first && last) path.points = [first, ...path.points.slice(1, -1), last];
  }
  return { nodes, paths: complete, crossings };
}

export function bays({ way, side, from, to }: ParkingStrip): { along: number; left: number }[] {
  const count = Math.round((to - from) / BAY.length);
  return Array.from({ length: count }, (_, i) => ({ along: from + (i + 0.5) * BAY.length, left: side * (way.half - BAY.width / 2) }));
}

export function buildPlaces(layout: Layout, parking: readonly ParkingStrip[]): PlaceFile {
  const spaces = parking.flatMap((strip) =>
    bays(strip).map(({ along, left }): ParkingBay => {
      const { way, side } = strip;
      const { x, z, tx, tz } = way.line.at(along);
      // Facing -z at zero turn, and with the traffic on that side of the road.
      return {
        road: way.road.id,
        at: [round(x + tz * left), round(wayHeight(way, along, left)), round(z - tx * left)],
        turn: Number(Math.atan2(-tx * side, -tz * side).toFixed(4)),
        length: BAY.length,
        width: BAY.width,
      };
    }),
  );
  return { parking: spaces, puddles: puddlesOf(layout) };
}

/** Along the gutters, and more where a road dips. */
export function puddlesOf(layout: Layout): Puddle[] {
  const puddles: Puddle[] = [];
  for (const way of layout.ways) {
    if (way.road.tunnel) continue;
    const random = seeded(`puddles ${way.road.id}`);
    for (let along = way.start + random() * 20; along < way.end; along += 12 + random() * 45) {
      if (way.line.supportAt(along) !== 'ground') continue;
      const [before, here, after] = [-8, 0, 8].map((s) => way.line.at(along + s).y);
      const dip = ((before ?? 0) + (after ?? 0)) / 2 - (here ?? 0);
      const grade = Math.abs((after ?? 0) - (before ?? 0)) / 16;
      if (grade > 0.035 && dip < 0.02) continue;
      const side = random() < 0.5 ? 1 : -1;
      const radius = 0.5 + random() * 0.9 + Math.min(1, Math.max(0, dip) * 12);
      const left = side * (way.half - radius * (0.35 + random() * 0.3));
      const { x, z, tx, tz } = way.line.at(along);
      puddles.push({
        at: [round(x + tz * left), round(wayHeight(way, along, left)), round(z - tx * left)],
        radius: round(radius),
        depth: round(0.015 + radius * 0.012),
      });
    }
  }
  return puddles;
}
