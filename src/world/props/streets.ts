/**
 * Dresses every street on the map from `data/map/roads.json`: pavements, verges, central reserves,
 * and the signs and signals at junctions. Leaves buildings' own ground to the districts.
 */
import { banks, borderPoints, bounds, contains, distanceToLine, roadPoints, water } from '../../../tools/map/geometry.ts';
import type { MapData, Road } from '../../../tools/map/types.ts';
import { type Arm, layOut, type Profiles, RANK } from '../roads/layout.ts';
import type { PropName } from './catalogue.ts';
import type { Placement } from './field.ts';
import { hash, seeded } from './random.ts';
import { Dresser, isSolid, type Look, Path, type Point, type Strip } from './scatter.ts';

/** A traffic light and what it answers to. */
export interface SignalPlace extends Placement {
  /** Id of the junction in `roads.json`, or of the crossing in `walk.json` where there is no junction. */
  node: string;
  /** Id of the road it stops. */
  road: string;
  /** Roads with the same phase have green together. */
  phase: number;
  phases: number;
}

export interface Dressing {
  placements: Placement[];
  signals: SignalPlace[];
}

export type { Profiles } from '../roads/layout.ts';

/** From the edge of a crossing to the pole beside it. */
const POLE = 0.8;
/** Between a kerb and anything solid, on roads that a strip does not belong to. */
const LANE_MARGIN = 0.35;

interface Lane {
  a: Point;
  b: Point;
  road: Road;
}

const CELL = 24;
const key = (x: number, z: number): number => Math.floor((x - bounds.minX) / CELL) + Math.floor((z - bounds.minZ) / CELL) * 1024;

/** Answers whether a place is on a road, however many roads there are. */
export class Carriageways {
  readonly #cells = new Map<number, Lane[]>();

  constructor({ roads }: MapData) {
    for (const road of roads.roads) {
      const line = roadPoints(road, roads);
      line?.forEach((b, i) => {
        const a = line[i - 1];
        if (!a) return;
        const reach = road.width / 2 + 3;
        const lane = { a, b, road };
        for (let x = Math.min(a[0], b[0]) - reach; x < Math.max(a[0], b[0]) + reach + CELL; x += CELL) {
          for (let z = Math.min(a[1], b[1]) - reach; z < Math.max(a[1], b[1]) + reach + CELL; z += CELL) {
            const cell = this.#cells.get(key(x, z));
            if (cell) cell.push(lane);
            else this.#cells.set(key(x, z), [lane]);
          }
        }
      });
    }
  }

  /** The road whose traffic would hit something at a place, if there is one. */
  over([x, z]: Point, margin = 0): Road | undefined {
    for (const { a, b, road } of this.#cells.get(key(x, z)) ?? []) {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const away = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (away < road.width / 2 + margin && away > (road.centralReserve ?? 0) / 2 - margin) return road;
    }
    return undefined;
  }
}

const has = (road: Road, name: string): boolean => road.name.endsWith(name);

/** Plates exist for these streets only. */
const PLATES: readonly [name: string, prop: PropName][] = [
  ['Commercial Street', 'plate-commercial-street'],
  ['Commercial Road', 'plate-commercial-road'],
  ['Chepstow Road', 'plate-chepstow-road'],
  ['High Street', 'plate-high-street'],
];

const WEAR: Partial<Record<string, number>> = { centre: 0.4, riverfront: 0.1, stowhill: 0.35, pill: 0.85, docks: 0.9, maindee: 0.65, steelworks: 0.9, celtic: 0, caerleon: 0.1 };
/** Shops line these besides the pedestrian streets. */
const SHOPPING = ['Commercial Road', 'Upper Dock Street', 'Skinner Street', 'Bridge Street', 'Chepstow Road', 'High Street', 'Caerleon Road', 'Stow Hill', 'Commercial Street', 'Church Street'];

function lookOf(road: Road, pavement: number): Look | undefined {
  if (pavement < 1.4) return road.class === 'motorway' || road.class === 'trunk' || road.class === 'service' ? 'verge' : undefined;
  if (road.class === 'pedestrian') return 'pedestrian';
  if (SHOPPING.some((name) => has(road, name))) return 'shops';
  return road.class === 'residential' ? 'homes' : 'main';
}

const speedSign = (road: Road): PropName | undefined =>
  road.speedLimitMph === 20 ? 'sign-20' : road.speedLimitMph === 30 ? 'sign-30' : road.speedLimitMph === 40 ? 'sign-40' : undefined;

export function dressStreets(map: MapData, profiles: Profiles, layout = layOut(map.roads, profiles)): Dressing {
  const { roads, districts, river, rail } = map;
  const lanes = new Carriageways(map);
  const areas = districts.districts.map(({ id, border }) => ({ id, border: borderPoints(border, map) }));
  const river2d = water(river);
  const { west, east } = banks(river);
  const nodes = new Map(roads.nodes.map((node) => [node.id, node]));
  const at = new Map<string, Road[]>();
  for (const road of roads.roads) for (const id of [road.from, road.to]) at.set(id, [...(at.get(id) ?? []), road]);
  const carried = new Map(profiles.lines.map(({ id, samples }) => [id, samples]));
  const placements: Placement[] = [];
  const signals: SignalPlace[] = [];
  /** Solid things so far, to keep two streets' props out of each other. */
  const taken = new Map<number, Point[]>();

  const wet = (p: Point): boolean => contains(river2d, p) || distanceToLine(p, west) < 6 || distanceToLine(p, east) < 6;
  const onRails = (p: Point): boolean => rail.lines.some((line) => distanceToLine(p, line.points) < 3 + line.tracks * 2.5);

  /** Metres from a junction's middle that a road's strips must leave clear: the corner, and the way over the road. */
  const clearOf = (arm: Arm): number => {
    const { junction } = arm.node;
    if (junction === 'end' || junction === 'bend') return Math.max(4, arm.cut);
    return Math.max(arm.cut, arm.crossing?.to ?? 0, arm.stop) + 1.5;
  };

  for (const road of roads.roads) {
    const line = roadPoints(road, roads);
    const [from, to] = [nodes.get(road.from), nodes.get(road.to)];
    const way = layout.way(road.id);
    if (!line || !from || !to || road.tunnel) continue;
    const path = new Path(line);
    const samples = carried.get(road.id) ?? [];
    const middle = path.at(path.length / 2);
    const district = areas.find(({ border }) => contains(border, [middle.x, middle.z]))?.id ?? '';
    // Bridges and tunnels have no ground beside them. Their samples are spaced evenly.
    const spacing = path.length / Math.max(1, samples.length - 1);
    const gaps: [number, number][] = samples.flatMap((sample, i): [number, number][] => (sample[3] === 'ground' ? [] : [[(i - 1.5) * spacing, (i + 1.5) * spacing]]));
    for (const { at: s, angle } of path.bends()) {
      const reach = road.width * 0.5 * Math.tan(angle / 2) + 3;
      gaps.push([s - reach, s + reach]);
    }
    // People step off the kerb at crossings, and drivers must see them.
    for (const drop of way.drops) gaps.push(drop.kind === undefined ? [drop.from - 1, drop.to + 1] : [drop.from - 3, drop.to + 3]);
    const [start, end] = [clearOf(way.arms[0]), path.length - clearOf(way.arms[1])];
    if (end - start < 4) continue;
    const busy = road.class === 'secondary' || road.class === 'primary';

    for (const side of [1, -1] as const) {
      const pavement = side === 1 ? road.pavement.left : road.pavement.right;
      const look = lookOf(road, pavement);
      if (!look) continue;
      const verge = look === 'verge';
      const strip: Strip = {
        id: road.id, look, line, side, offset: road.width / 2, width: verge ? 8 : pavement, from: start, to: end, gaps,
        against: side === -1 && !road.oneWay,
        wear: WEAR[district] ?? 0.4,
        heritage: district === 'centre' || district === 'caerleon' || road.class === 'pedestrian',
        bus: busy && path.length > 120,
      };
      const tryout = (corners: readonly Point[], prop: PropName): boolean => {
        const solid = isSolid(prop);
        for (const corner of corners) if (lanes.over(corner, solid ? LANE_MARGIN : 0.05)) return false;
        const [p] = corners;
        if (!p) return false;
        if (verge && (wet(p) || onRails(p))) return false;
        if (!solid) return true;
        const spot = key(p[0], p[1]);
        for (const near of [spot - 1, spot, spot + 1, spot - 1024, spot + 1024]) {
          for (const [x, z] of taken.get(near) ?? []) if (Math.hypot(x - p[0], z - p[1]) < 0.5) return false;
        }
        return true;
      };
      const dresser = new Dresser(strip, tryout);
      const against = strip.against ?? false;
      // Where traffic beside this strip comes from and goes to.
      const [entry, exit] = against ? [end, start] : [start, end];
      const inwards = against ? -1 : 1;
      const ahead = against ? from : to;
      const behind = against ? to : from;

      if (road.class !== 'pedestrian') {
        const limit = speedSign(road);
        const changes = (at.get(behind.id) ?? []).some((other) => other !== road && other.speedLimitMph !== road.speedLimitMph);
        if (limit && changes) dresser.put(limit, entry + inwards * 1, 'kerb', 'traffic');
        // Fast roads are signed on both sides; a pavement on a side road takes one.
        const minor = ahead.junction === 'priority' && (at.get(ahead.id) ?? []).some((other) => RANK[other.class] > RANK[road.class]);
        const leftOfTraffic = side === 1 ? !against : against;
        if (minor && leftOfTraffic) dresser.put(road.class === 'service' ? 'sign-stop' : 'sign-give-way', exit - inwards * 0.5, 'kerb', 'traffic');
        if (/roundabout/.test(ahead.junction) && leftOfTraffic && path.length > 90) {
          dresser.put('sign-roundabout', exit - inwards * 22, 'kerb', 'traffic');
          if (verge) dresser.put(hash(road.id) % 2 ? 'sign-direction-1' : 'sign-direction-2', exit - inwards * 42, 'open', 'traffic', 0, 0.25);
        }
        if (road.oneWay && !verge) dresser.put('sign-one-way', entry + inwards * 4, 'kerb', 'traffic');
        if (road.busLane !== 'none' && leftOfTraffic) dresser.put('sign-bus-lane', entry + inwards * 14, 'kerb', 'traffic');
      } else {
        dresser.put('sign-cycles', side === 1 ? start + 0.5 : end - 0.5, 'kerb', 'traffic');
        for (const s of [start + 1.9, end - 1.9]) dresser.put('bollard-iron', s, 'kerb', 'road');
      }
      const plate = PLATES.find(([name]) => has(road, name))?.[1];
      if (plate && pavement > 0) for (const s of [start + 1.2, end - 1.2]) dresser.put(plate, s, 'wall', 'road');

      dresser.scatter();
      for (const placement of dresser.placements) {
        placements.push(placement);
        if (!isSolid(placement.prop)) continue;
        const spot = key(placement.x, placement.z);
        const list = taken.get(spot);
        if (list) list.push([placement.x, placement.z]);
        else taken.set(spot, [[placement.x, placement.z]]);
      }
    }

    // Lamps down the middle of dual carriageways.
    if ((road.centralReserve ?? 0) >= 2 && road.class !== 'primary') {
      for (let s = start + 18; s < end; s += 36) {
        if (gaps.some(([a, b]) => s > a && s < b)) continue;
        const { x, z, tx, tz } = path.at(s);
        if (!lanes.over([x, z], 0.3)) placements.push({ prop: 'lamp-road-double', x, z, turn: Math.atan2(tz, -tx) });
      }
    }
  }

  const signal = (place: Omit<SignalPlace, 'turn'>, tx: number, tz: number): void => {
    if (!lanes.over([place.x, place.z], 0.3)) signals.push({ ...place, turn: Math.atan2(tx, tz) });
  };
  for (const junction of layout.junctions) {
    const { node, arms } = junction;
    if (node.junction !== 'signals') continue;
    const kerbs = arms.flatMap((_, i) => junction.edge(i).inner);
    for (const arm of arms) {
      const { way, crossing, phase, phases, pavement } = arm;
      if (arm.control !== 'signals' || (way.road.oneWay && arm.outward)) continue;
      // Between the stop line and the crossing. Traffic comes in against `outwards`.
      const s = (crossing?.to ?? arm.stop) + POLE;
      const [ox, oz] = arm.at(s, 0);
      const [px, pz] = arm.at(s + 1, 0);
      // The clockwise side is the left of traffic coming in.
      for (const [side, width, prop] of [[1, pavement.cw, 'signal-crossing'], [-1, pavement.ccw, 'signal']] as const) {
        if (width < 1.4) continue;
        // Near the corner the kerb curves away from the road.
        let e = way.half + 0.52;
        while (e < way.half + 6 && contains(kerbs, arm.at(s, side * (e - 0.45)))) e += 0.2;
        const [x, z] = arm.at(s, side * e);
        signal({ prop, x, z, node: node.id, road: way.road.id, phase, phases }, ox - px, oz - pz);
      }
    }
  }
  for (const { road, line, half, drops } of layout.ways) {
    for (const { from, to, kind } of drops) {
      if (!kind) continue;
      // `left` is 1 for traffic that runs along the line and -1 for traffic against it.
      for (const left of road.oneWay ? [1] : [1, -1]) {
        const s = left === 1 ? from - POLE : to + POLE;
        const { x, z, tx, tz } = line.at(s);
        for (const side of kind === 'zebra' ? [left] : [left, -left]) {
          const place = { x: x + tz * side * (half + 0.52), z: z - tx * side * (half + 0.52) };
          if (kind === 'zebra') placements.push({ prop: 'belisha', ...place, turn: Math.atan2(tx * left, tz * left) });
          else signal({ prop: side === left ? 'signal-crossing' : 'signal', ...place, node: `${road.id}/crossing`, road: road.id, phase: 0, phases: 2 }, tx * left, tz * left);
        }
      }
    }
  }

  return { placements, signals };
}

/** Seconds of each part of a phase. */
const GREEN = 14;
const AMBER = 3;
const ALL_RED = 2;
const RED_AMBER = 2;

/** 0 red, 1 red and amber, 2 green, 3 amber. Traffic and pictures must agree, so both ask here. */
export function signalState(signal: Pick<SignalPlace, 'node' | 'phase' | 'phases'>, seconds: number): 0 | 1 | 2 | 3 {
  const one = RED_AMBER + GREEN + AMBER + ALL_RED;
  // Junctions do not all change at once.
  const offset = seeded(hash(signal.node))() * one;
  const now = (seconds + offset) % (one * signal.phases);
  const mine = now - signal.phase * one;
  if (mine < 0 || mine >= one - ALL_RED) return 0;
  return mine < RED_AMBER ? 1 : mine < RED_AMBER + GREEN ? 2 : 3;
}
