import { pathToFileURL } from 'node:url';
import {
  bankOf,
  borderPoints,
  bounds,
  contains,
  cross,
  distanceToLine,
  inBounds,
  length,
  riverAt,
  roadPoints,
  segments,
  signedArea,
  water,
} from './geometry.ts';
import { loadMap } from './load.ts';
import type { Crossing, MapData, Mix, Point, River, Road, Roads } from './types.ts';

/** How far a bridge may cross the river from the z given in `river.json`. */
const crossingTolerance = 15;
const stationTolerance = 30;
const ringLength = { min: 5000, max: 7000 };
const centreRouteCount = 5;

function duplicates(what: string, items: readonly { id: string }[]): string[] {
  const seen = new Set<string>();
  return items.flatMap(({ id }) => {
    if (seen.has(id)) return [`${what} ${id} is listed twice`];
    seen.add(id);
    return [];
  });
}

function checkRiver(river: River): string[] {
  const problems = duplicates('Crossing', river.crossings);
  river.centreline.forEach((point, i) => {
    const before = river.centreline[i - 1];
    if (before && point.z <= before.z) {
      problems.push(`River point ${String(i)} is not south of the one before it`);
    }
    if (point.width <= 0) problems.push(`River point ${String(i)} has no width`);
  });
  if (river.centreline[0]?.z !== bounds.minZ || river.centreline.at(-1)?.z !== bounds.maxZ) {
    problems.push('The river does not run from the north edge to the south edge');
  }
  return problems;
}

function checkMix(name: string, mix: Mix): string[] {
  const shares = Object.values(mix);
  const total = shares.reduce((sum, share) => sum + share, 0);
  return Math.abs(total - 1) > 1e-6 || shares.some((share) => share <= 0)
    ? [`${name} mix must be positive shares that add up to 1`]
    : [];
}

function checkDistricts(map: MapData): string[] {
  const { districts } = map;
  const problems = duplicates('District', districts.districts);
  const key = ([x, z]: Point): string => `${x.toFixed(3)},${z.toFixed(3)}`;
  /** Every side of every district, by direction, with the district it belongs to. */
  const sides = new Map<string, string>();
  let area = 0;

  for (const district of districts.districts) {
    const { id } = district;
    problems.push(
      ...checkMix(`${id} building`, district.buildings),
      ...checkMix(`${id} crowd`, district.crowd),
      ...checkMix(`${id} vehicle`, district.vehicles),
    );
    if (![1, 2, 3].includes(district.streamingPriority)) {
      problems.push(`${id} needs a streaming priority of 1, 2 or 3`);
    }

    const border = borderPoints(district.border, map);
    const districtSides = segments(border, true);
    if (!border.every(inBounds)) problems.push(`${id} goes past the edge of the map`);
    if (districtSides.some((a, i) => districtSides.slice(i + 1).some((b) => cross(a, b)))) {
      problems.push(`${id} has a border that crosses itself`);
    }
    const districtArea = signedArea(border);
    if (districtArea <= 0) problems.push(`${id} must list its corners clockwise`);
    area += districtArea;

    for (const [a, b] of districtSides) {
      const direction = `${key(a)} > ${key(b)}`;
      const other = sides.get(direction);
      if (other) problems.push(`${id} and ${other} overlap along ${direction}`);
      sides.set(direction, id);
    }
  }

  const onEdge = ([a, b]: [Point, Point]): boolean =>
    (a[0] === b[0] && (a[0] === bounds.minX || a[0] === bounds.maxX)) ||
    (a[1] === b[1] && (a[1] === bounds.minZ || a[1] === bounds.maxZ));
  for (const district of districts.districts) {
    for (const [a, b] of segments(borderPoints(district.border, map), true)) {
      // Neighbours both run clockwise, so they share a side in opposite directions.
      if (!onEdge([a, b]) && !sides.has(`${key(b)} > ${key(a)}`)) {
        problems.push(`${district.id} has no neighbour along ${key(a)} > ${key(b)}`);
      }
    }
  }

  const mapArea = (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ);
  if (Math.abs(area - mapArea) > 1) {
    problems.push(`Districts cover ${area.toFixed(0)} m² of the map's ${mapArea.toFixed(0)} m²`);
  }
  for (const side of ['north', 'south', 'west', 'east']) {
    if (!districts.edges.some((edge) => edge.side === side && edge.barrier)) {
      problems.push(`Nothing closes off the ${side} edge`);
    }
  }
  return problems;
}

function checkLandmarks(map: MapData): string[] {
  const { landmarks, districts, river } = map;
  const problems = duplicates('Landmark', landmarks);
  const riverArea = water(river);
  for (const { id, x, z, bank, district: districtId } of landmarks) {
    const point: Point = [x, z];
    if (!inBounds(point)) {
      problems.push(`${id} is off the map`);
      continue;
    }
    if (contains(riverArea, point)) problems.push(`${id} is in the river`);
    if (bankOf(river, point) !== bank) problems.push(`${id} is not on the ${bank} bank`);
    const district = districts.districts.find((d) => d.id === districtId);
    if (!district || !contains(borderPoints(district.border, map), point)) {
      problems.push(`${id} is not inside the district ${districtId}`);
    }
  }
  return problems;
}

/** Checks that a line starts on one bank, ends on the other and crosses where it should. */
function checkCrossing(id: string, line: Point[], crossing: Crossing, river: River): string[] {
  const problems: string[] = [];
  const riverArea = water(river);
  const first = line[0];
  const last = line.at(-1);
  if (!first || !last || !inBounds(first) || !inBounds(last)) return [`${id} leaves the map`];
  if (contains(riverArea, first) || contains(riverArea, last)) {
    problems.push(`${id} ends in the river, short of the bank`);
  }
  if (bankOf(river, first) === bankOf(river, last)) {
    problems.push(`${id} does not join both banks`);
  }
  const middle: Point = [riverAt(river, crossing.z).x, crossing.z];
  if (distanceToLine(middle, line) > crossingTolerance) {
    problems.push(`${id} misses ${crossing.name}`);
  }
  return problems;
}

function entersWater(line: readonly Point[], river: River): boolean {
  const riverArea = water(river);
  const shore = segments(riverArea, true);
  return (
    line.some((point) => contains(riverArea, point)) ||
    segments(line).some((segment) => shore.some((bank) => cross(segment, bank)))
  );
}

/** The nodes that can be reached from `start`. */
function reach(start: string, next: ReadonlyMap<string, readonly string[]>): Set<string> {
  const reached = new Set([start]);
  for (const node of reached) {
    for (const neighbour of next.get(node) ?? []) reached.add(neighbour);
  }
  return reached;
}

/** The nodes along a list of roads, or undefined if the roads do not join up or go the wrong way. */
function follow(ids: readonly string[], roads: Roads): string[] | undefined {
  const path = ids.map((id) => roads.roads.find((road) => road.id === id));
  const starts = path[0]?.oneWay ? [path[0].from] : [path[0]?.from, path[0]?.to];
  for (const start of starts) {
    if (start === undefined) continue;
    const nodes = [start];
    for (const road of path) {
      const here = nodes.at(-1);
      if (road && road.from === here) nodes.push(road.to);
      else if (road && road.to === here && !road.oneWay) nodes.push(road.from);
      else break;
    }
    if (nodes.length === path.length + 1) return nodes;
  }
  return undefined;
}

function checkRoad(road: Road, line: Point[], river: River): string[] {
  const problems: string[] = [];
  const { id, lanes } = road;
  if (!line.every(inBounds)) problems.push(`${id} goes past the edge of the map`);
  if (road.width <= 0 || road.speedLimitMph <= 0) problems.push(`${id} needs a width and a speed limit`);
  if (lanes.forward < 1 || (road.oneWay ? lanes.backward !== 0 : lanes.backward < 1)) {
    problems.push(`${id} has lanes that do not match its direction`);
  }
  if (road.crossing === undefined) {
    if (line.every(inBounds) && entersWater(line, river)) {
      problems.push(`${id} enters the river without a bridge`);
    }
    return problems;
  }
  const crossing = river.crossings.find((c) => c.id === road.crossing);
  if (!crossing) return [...problems, `${id} uses an unknown crossing, ${road.crossing}`];
  return [...problems, ...checkCrossing(id, line, crossing, river)];
}

function checkRoads(roads: Roads, river: River): string[] {
  const problems = [...duplicates('Road node', roads.nodes), ...duplicates('Road', roads.roads)];
  const forwards = new Map<string, string[]>();
  const backwards = new Map<string, string[]>();
  const joined = new Map<string, number>();
  const link = (from: string, to: string): void => {
    forwards.set(from, [...(forwards.get(from) ?? []), to]);
    backwards.set(to, [...(backwards.get(to) ?? []), from]);
  };

  for (const road of roads.roads) {
    const line = roadPoints(road, roads);
    if (!line) {
      problems.push(`${road.id} joins a node that does not exist`);
      continue;
    }
    problems.push(...checkRoad(road, line, river));
    link(road.from, road.to);
    if (!road.oneWay) link(road.to, road.from);
    for (const node of [road.from, road.to]) joined.set(node, (joined.get(node) ?? 0) + 1);
  }

  for (const { id, deadEnd, junction } of roads.nodes) {
    const count = joined.get(id) ?? 0;
    if ((junction === 'end') !== (count === 1) || (junction === 'bend' && count !== 2)) {
      problems.push(`Road node ${id} is not a real ${junction}: it joins ${String(count)} road(s)`);
    }
    if (count === 0) problems.push(`Road node ${id} has no roads`);
    if (count === 1 && !deadEnd) problems.push(`Road node ${id} is a dead end without a reason`);
    if (count > 1 && deadEnd) problems.push(`Road node ${id} is tagged as a dead end but is not one`);
  }

  // If one node reaches every other and every other reaches it, a route joins any two.
  const start = roads.nodes[0]?.id;
  if (start !== undefined) {
    const out = reach(start, forwards);
    const back = reach(start, backwards);
    for (const { id } of roads.nodes) {
      if (!out.has(id)) problems.push(`No route from ${start} to ${id}`);
      if (!back.has(id)) problems.push(`No route from ${id} to ${start}`);
    }
  }

  for (const crossing of river.crossings) {
    if (crossing.carries === 'road' && !roads.roads.some((road) => road.crossing === crossing.id)) {
      problems.push(`No road uses ${crossing.name}`);
    }
  }
  return [...problems, ...checkSlips(roads), ...checkRing(roads)];
}

/** Finds slip roads on the wrong side, whose traffic would have to cross the other carriageway. */
function checkSlips(roads: Roads): string[] {
  /** The way traffic drives past one end of a road, as a unit vector. */
  const heading = (road: Road, atStart: boolean): Point => {
    const line = roadPoints(road, roads) ?? [];
    const [a = [0, 0], b = [0, 0]] = atStart ? line : line.slice(-2);
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
  };
  return roads.nodes.flatMap(({ id, junction }) => {
    if (junction !== 'grade-separated') return [];
    const joined = roads.roads.filter(({ from, to }) => from === id || to === id);
    const main = joined.filter((road) => road.class === 'motorway').flatMap((road) => {
      const [x, z] = heading(road, road.from === id);
      return [[x, z], [-x, -z]] as Point[];
    });
    return joined.flatMap((road) => {
      if (road.class === 'motorway') return [];
      if (!road.oneWay) return [`${road.id} joins the motorway but is not one-way`];
      const leaves = road.from === id;
      const [x, z] = heading(road, leaves);
      // The carriageway it leaves or joins runs nearly the same way.
      const [mx, mz] = main.reduce<Point>((best, way) => (way[0] * x + way[1] * z > best[0] * x + best[1] * z ? way : best), [0, 0]);
      const left = x * mz - z * mx;
      return (leaves ? left : -left) > 0 ? [] : [`${road.id} is on the wrong side of the motorway`];
    });
  });
}

function checkRing(roads: Roads): string[] {
  const problems: string[] = [];
  const loop = follow(roads.ring, roads);
  if (!loop || loop[0] !== loop.at(-1)) {
    problems.push('The ring road is not a closed loop that can be driven');
  } else {
    const metres = roads.ring.reduce((sum, id) => {
      const road = roads.roads.find((r) => r.id === id);
      return sum + length((road && roadPoints(road, roads)) ?? []);
    }, 0);
    if (metres < ringLength.min || metres > ringLength.max) {
      problems.push(`The ring road is ${metres.toFixed(0)} m long, not roughly 6 km`);
    }
  }

  if (roads.centreRoutes.length !== centreRouteCount) {
    problems.push(`There must be ${String(centreRouteCount)} road routes into the centre`);
  }
  for (const route of roads.centreRoutes) {
    const nodes = follow(route.roads, roads);
    if (!nodes) problems.push(`The route ${route.name} does not join up`);
    else if (!loop?.includes(nodes[0] ?? '')) {
      problems.push(`The route ${route.name} does not start on the ring road`);
    }
  }
  return problems;
}

function checkRail({ rail, landmarks, river }: MapData): string[] {
  const problems = duplicates('Rail line', rail.lines);
  for (const { id, points, crossing: crossingId, tunnels } of rail.lines) {
    for (const end of (tunnels ?? []).flatMap(({ from, to }) => [from, to])) {
      if (!points.some(([x, z]) => x === end[0] && z === end[1])) {
        problems.push(`${id} has a tunnel that does not start and end at its points`);
      }
    }
    if (!points.every(inBounds)) {
      problems.push(`${id} goes past the edge of the map`);
    } else if (crossingId === undefined) {
      if (entersWater(points, river)) problems.push(`${id} enters the river without a bridge`);
    } else {
      const crossing = river.crossings.find((c) => c.id === crossingId);
      if (crossing) problems.push(...checkCrossing(id, points, crossing, river));
      else problems.push(`${id} uses an unknown crossing, ${crossingId}`);
    }
  }
  for (const crossing of river.crossings) {
    if (crossing.carries === 'rail' && !rail.lines.some((line) => line.crossing === crossing.id)) {
      problems.push(`No railway uses ${crossing.name}`);
    }
  }
  for (const station of rail.stations) {
    const place = landmarks.find((landmark) => landmark.id === station.landmark);
    const line = rail.lines.find((l) => l.id === station.line);
    if (!place || !line || distanceToLine([place.x, place.z], line.points) > stationTolerance) {
      problems.push(`The station ${station.landmark} is not on the line ${station.line}`);
    }
  }
  return problems;
}

/** Finds roads that cross each other or the railway without saying which is on top. */
function checkLevels({ roads, rail }: MapData): string[] {
  const problems: string[] = [];
  const lines = roads.roads.map((road) => ({ road, sides: segments(roadPoints(road, roads) ?? []) }));
  const meet = (a: [Point, Point][], b: [Point, Point][]): boolean =>
    a.some((side) => b.some((other) => cross(side, other)));

  lines.forEach(({ road, sides }, i) => {
    for (const other of lines.slice(i + 1)) {
      // A tunnel is under everything.
      const sameLevel =
        (road.tunnel ?? false) === (other.road.tunnel ?? false) &&
        (road.level ?? 0) === (other.road.level ?? 0);
      if (sameLevel && meet(sides, other.sides)) {
        problems.push(`${road.id} and ${other.road.id} cross without a junction or a bridge`);
      }
    }
    const crossesRail = rail.lines.some((line) => meet(sides, segments(line.points)));
    if (crossesRail && !road.rail) problems.push(`${road.id} crosses the railway on the level`);
    if (!crossesRail && road.rail) problems.push(`${road.id} does not cross the railway`);
  });
  return problems;
}

/** Everything wrong with the map. */
export function validateMap(map: MapData): string[] {
  const riverProblems = checkRiver(map.river);
  // The other checks measure against the river, so they mean nothing until it is right.
  if (riverProblems.length > 0) return riverProblems;
  return [
    ...checkDistricts(map),
    ...checkLandmarks(map),
    ...checkRoads(map.roads, map.river),
    ...checkRail(map),
    ...checkLevels(map),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = validateMap(loadMap());
  for (const problem of problems) console.error(`✗ ${problem}`);
  console.log(`${String(problems.length)} problem(s) found`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}
