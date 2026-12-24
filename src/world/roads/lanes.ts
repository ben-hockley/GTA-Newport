/** Where traffic drives: the lanes of every road, and the paths between them through every junction. */
import type { Road } from '../../../tools/map/types.ts';
import type { Lane, LaneFile, Place, StopLine, Turn } from '../../../tools/roads/types.ts';
import { type Arm, armLane, clamp, ease, gapBetween, type Junction, type Layout, type Way, wayHeight } from './layout.ts';
import type { Surface } from './surface.ts';

const MPH = 0.44704;
/** Sideways acceleration that drivers put up with, which limits the speed of turns. */
const SIDEWAYS = 2.6;
const FULL_LANE = 3.65;

export interface LaneStrip {
  /** Runs from the road's `from` to its `to`. */
  forward: boolean;
  /** 0 is nearest the kerb. */
  index: number;
  /** Metres left of the road's line. */
  left: number;
  width: number;
  bus: boolean;
}

/** The lanes across a road, and the lines between them. */
export function lanesOf(road: Road): LaneStrip[] {
  const { forward, backward } = road.lanes;
  const reserve = road.centralReserve ?? 0;
  const half = road.width / 2;
  const strips: LaneStrip[] = [];
  const add = (count: number, ahead: boolean, width: number, outside: number): void => {
    const bus = road.busLane === 'both' || road.busLane === (ahead ? 'forward' : 'backward');
    for (let index = 0; index < count; index++) {
      const left = half - outside - width * (index + 0.5);
      strips.push({ forward: ahead, index, left: ahead ? left : -left, width, bus: bus && index === 0 });
    }
  };
  if (reserve > 0) {
    const side = (road.width - reserve) / 2;
    for (const [count, ahead] of [[forward, true], [backward, false]] as const) {
      const width = Math.min(FULL_LANE, side / count);
      add(count, ahead, width, side - width * count);
    }
  } else if (road.oneWay) {
    const width = Math.min(FULL_LANE, road.width / forward);
    add(forward, true, width, (road.width - width * forward) / 2);
  } else {
    const width = road.width / (forward + backward);
    add(forward, true, width, 0);
    add(backward, false, width, 0);
  }
  return strips;
}

/** Stretches of a road with parked cars along its left or right kerb. */
export interface ParkingStrip {
  way: Way;
  side: 1 | -1;
  from: number;
  to: number;
}

export const BAY = { length: 5.6, width: 1.95 };
const TAPER = 12;
/** Terraced streets where people park at the kerb. */
const PARKING_STREETS = [
  'ruperra-street', 'lower-dock-1', 'lower-dock-2', 'frederick-1', 'frederick-2', 'courtybella', 'capel-crescent', 'victoria-avenue',
  'corporation-1', 'corporation-2', 'rodney-road', 'duckpool-road', 'church-street', 'friars-road', 'gaer-street', 'gaer-road', 'masefield', 'christchurch-1',
];

export function parkingStrips(layout: Layout): ParkingStrip[] {
  const strips: ParkingStrip[] = [];
  for (const way of layout.ways) {
    if (!PARKING_STREETS.includes(way.road.id)) continue;
    // Clear of the junctions, so that drivers can see round the corners.
    let from = way.start + 10;
    const drops = way.drops.toSorted((a, b) => a.from - b.from);
    let side: 1 | -1 = way.road.id.length % 2 ? 1 : -1;
    for (const { from: a, to: b } of [...drops, { from: way.end + 9, to: way.end + 9 }]) {
      const to = a - 19;
      const bays = Math.floor((to - from) / BAY.length);
      for (let first = 0; first < bays; ) {
        // Changing sides now and then slows traffic down, as councils like it to.
        const count = Math.min(9, bays - first);
        const start = from + first * BAY.length;
        if (count >= 2) strips.push({ way, side, from: start, to: start + count * BAY.length });
        side = side === 1 ? -1 : 1;
        first += count + 5;
      }
      from = b + 19;
    }
  }
  return strips;
}

/** Where a lane runs at a distance along its road. Lanes bend round parked cars and splitter islands. */
export function laneAt(way: Way, lane: LaneStrip, along: number, parking: readonly ParkingStrip[]): { left: number; width: number } {
  let { left, width } = lane;
  for (const strip of parking) {
    if (strip.way !== way) continue;
    const away = Math.max(strip.from - along, along - strip.to, 0);
    const share = clamp(1 - away / TAPER, 0, 1);
    if (share === 0) continue;
    // What is left of the road is shared equally.
    const room = way.road.width - BAY.width;
    const middle = (-strip.side * BAY.width) / 2;
    const target = middle + (lane.forward ? room / 4 : -room / 4);
    const eased = share * share * (3 - 2 * share);
    left += (target - left) * eased;
    width += (room / 2 - width) * eased;
  }
  for (const arm of way.arms) {
    if (arm.splitter === undefined) continue;
    const s = arm.outward ? along : way.line.length - along;
    left += Math.sign(left) * 0.75 * clamp(1 - (s - arm.splitter.to) / 9, 0, 1);
  }
  return { left, width };
}

/** Room for the kerb lane of a dual carriageway to join the next one, or leave it, where a lane ends. */
const MERGE = 60;

/** Lanes that one end of a dual carriageway has and the road straight after it does not. They are at the kerb. */
function lost(layout: Layout, arm: Arm, forward: boolean): number {
  const [a, b, more] = layout.junction(arm.node.id).arms;
  const other = a === arm ? b : a;
  if (!other || more || arm.way.road.centralReserve === undefined || other.way.road.centralReserve === undefined) return 0;
  const same = other.outward !== arm.outward;
  const count = (road: Road, ahead: boolean): number => (ahead ? road.lanes.forward : road.lanes.backward);
  return Math.max(0, count(arm.way.road, forward) - count(other.way.road, same ? forward : !forward));
}

const distance = (a: Place, b: Place): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const lengthOf = (points: readonly Place[]): number =>
  points.reduce((sum, point, i) => sum + (i > 0 ? distance(points[i - 1] ?? point, point) : 0), 0);
const round = (value: number): number => Number(value.toFixed(2));
const rounded = (points: readonly Place[]): Place[] => points.map(([x, y, z]) => [round(x), round(y), round(z)]);

/** Drops points that a straight line passes within 3 cm of. */
function thin(points: Place[]): Place[] {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 3) return points;
  let worst = 0;
  let at = 0;
  const size = distance(first, last) || 1;
  points.forEach((p, i) => {
    const t = clamp(((p[0] - first[0]) * (last[0] - first[0]) + (p[1] - first[1]) * (last[1] - first[1]) + (p[2] - first[2]) * (last[2] - first[2])) / size ** 2, 0, 1);
    const away = distance(p, [first[0] + (last[0] - first[0]) * t, first[1] + (last[1] - first[1]) * t, first[2] + (last[2] - first[2]) * t]);
    if (away > worst) {
      worst = away;
      at = i;
    }
  });
  if (worst < 0.03) return [first, last];
  return [...thin(points.slice(0, at + 1)), ...thin(points.slice(at)).slice(1)];
}

/** One end of a lane at a junction. */
interface End {
  lane: Lane;
  strip: LaneStrip;
  arm: Arm;
  at: Place;
  /** Direction of travel. */
  tx: number;
  tz: number;
}

export function buildLanes(layout: Layout, parking: readonly ParkingStrip[], surface: Surface): LaneFile {
  const lanes: Lane[] = [];
  const stops: StopLine[] = [];
  const arriving = new Map<Arm, End[]>();
  const leaving = new Map<Arm, End[]>();
  const push = (map: Map<Arm, End[]>, end: End): void => {
    map.set(end.arm, [...(map.get(end.arm) ?? []), end]);
  };

  for (const way of layout.ways) {
    const { road, line } = way;
    if (road.class === 'pedestrian') continue;
    const [a, b] = way.arms;
    const [start, end] = [armLane(a), line.length - armLane(b)];
    const strips = lanesOf(road);
    const idOf = ({ forward, index }: LaneStrip): string => `${road.id}/${forward ? 'f' : 'b'}${String(index)}`;
    for (const strip of strips) {
      const points: Place[] = [];
      const merges = way.arms.map((arm, i) => {
        const beside = strips.find((s) => s.forward === strip.forward && s.index === lost(layout, arm, strip.forward));
        return { at: i === 0 ? start : end, left: beside && strip.index < beside.index ? beside.left : strip.left };
      });
      const count = Math.max(2, Math.ceil((end - start) / 2));
      let width = strip.width;
      for (let i = 0; i <= count; i++) {
        const along = start + ((end - start) * (strip.forward ? i : count - i)) / count;
        const { x, z, tx, tz } = line.at(along);
        const here = laneAt(way, strip, along, parking);
        for (const merge of merges) here.left += (merge.left - strip.left) * ease(1 - Math.abs(along - merge.at) / MERGE);
        width = Math.min(width, here.width);
        const [px, pz] = [x + tz * here.left, z - tx * here.left];
        const inside = along >= way.start && along <= way.end;
        const guess = wayHeight(way, along, here.left);
        points.push([px, inside ? guess : (surface.heightAt(px, pz, guess + 2.5) ?? guess), pz]);
      }
      const beside = (index: number): string | undefined => {
        const other = strips.find((s) => s.forward === strip.forward && s.index === index);
        return other && idOf(other);
      };
      const [left, right] = [beside(strip.index - 1), beside(strip.index + 1)];
      const lane: Lane = {
        id: idOf(strip),
        use: strip.bus ? 'bus' : 'car',
        points: rounded(thin(points)),
        length: round(lengthOf(points)),
        width: round(width),
        speed: round(road.speedLimitMph * MPH),
        next: [],
        ...(left !== undefined && { left }),
        ...(right !== undefined && { right }),
        road: road.id,
        forward: strip.forward,
        index: strip.index,
      };
      lanes.push(lane);
      const [firstArm, lastArm] = strip.forward ? [a, b] : [b, a];
      const direction = (arm: Arm, inwards: boolean): { tx: number; tz: number } => {
        const { tx, tz } = line.at(arm.along(armLane(arm)));
        const sign = arm.outward === inwards ? -1 : 1;
        return { tx: tx * sign, tz: tz * sign };
      };
      push(leaving, { lane, strip, arm: firstArm, at: points[0] ?? [0, 0, 0], ...direction(firstArm, false) });
      push(arriving, { lane, strip, arm: lastArm, at: points.at(-1) ?? [0, 0, 0], ...direction(lastArm, true) });
      if (lastArm.control !== 'none') {
        const signal = lastArm.control === 'signals' ? { phase: lastArm.phase, phases: lastArm.phases } : {};
        stops.push({ lane: lane.id, at: lane.length, kind: lastArm.control, id: lastArm.node.id, ...signal });
      }
      for (const drop of way.drops) {
        const line0 = strip.forward ? drop.from - 1.6 : drop.to + 1.6;
        const at = strip.forward ? line0 - start : end - line0;
        stops.push({ lane: lane.id, at: round(at), kind: drop.kind ?? 'zebra', id: `${road.id}/crossing`, ...(drop.kind === 'pelican' && { phase: 0, phases: 2 }) });
      }
    }
  }

  for (const junction of layout.junctions) {
    const own = junction.radius > 0 ? around(junction, arriving, leaving, surface) : through(junction, arriving, leaving, surface);
    findConflicts(own);
    lanes.push(...own);
  }
  return { lanes, stops };
}

/** A smooth path from one place and direction to another. */
function bend(from: Pick<End, 'at' | 'tx' | 'tz'>, to: Pick<End, 'at' | 'tx' | 'tz'>, surface: Surface): Place[] {
  const [a, b] = [from.at, to.at];
  const size = Math.hypot(b[0] - a[0], b[2] - a[2]);
  // As near to an arc as this curve comes.
  const turn = Math.abs(Math.atan2(from.tx * to.tz - from.tz * to.tx, from.tx * to.tx + from.tz * to.tz));
  const reach = size * (turn < 0.2 ? 0.34 : Math.min(0.6, ((2 / 3) * Math.tan(turn / 4)) / Math.sin(turn / 2)));
  const count = Math.max(2, Math.ceil(size / 1.2));
  return Array.from({ length: count + 1 }, (_, i): Place => {
    if (i === 0) return a;
    if (i === count) return b;
    const t = i / count;
    const u = 1 - t;
    const [p, q, r, s] = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
    const x = a[0] * p + (a[0] + from.tx * reach) * q + (b[0] - to.tx * reach) * r + b[0] * s;
    const z = a[2] * p + (a[2] + from.tz * reach) * q + (b[2] - to.tz * reach) * r + b[2] * s;
    const guess = a[1] * u + b[1] * t;
    return [x, surface.heightAt(x, z, guess + 2.5) ?? guess, z];
  });
}

/**
 * The path of a turn: straight on, round the corner and straight on again. `radius` is the most the
 * corner allows; without one the turn is as wide as possible.
 */
function corner(from: End, to: End, surface: Surface, radius = Infinity): Place[] {
  const [dx, dz] = [to.at[0] - from.at[0], to.at[2] - from.at[2]];
  const sine = from.tx * to.tz - from.tz * to.tx;
  // How far ahead of the start, and behind the end, the two directions meet.
  const ahead = (dx * to.tz - dz * to.tx) / sine;
  const behind = (dz * from.tx - dx * from.tz) / sine;
  if (Math.abs(sine) < 0.2 || ahead < 1 || behind < 1) return bend(from, to, surface);
  const turn = Math.abs(Math.atan2(sine, from.tx * to.tx + from.tz * to.tz));
  const tangent = Math.min(ahead, behind, radius * Math.tan(turn / 2));
  const move = (end: End, by: number): Pick<End, 'at' | 'tx' | 'tz'> => {
    const [x, z] = [end.at[0] + end.tx * by, end.at[2] + end.tz * by];
    return { at: by === 0 ? end.at : [x, surface.heightAt(x, z, end.at[1] + 2.5) ?? end.at[1], z], tx: end.tx, tz: end.tz };
  };
  const [start, end] = [move(from, ahead - tangent), move(to, tangent - behind)];
  const straight = (a: Place, b: Place): Place[] => {
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2);
    return Array.from({ length: Math.max(0, count) }, (_, i): Place => {
      const [x, z] = [a[0] + ((b[0] - a[0]) * i) / count, a[2] + ((b[2] - a[2]) * i) / count];
      return i === 0 ? a : [x, surface.heightAt(x, z, Math.max(a[1], b[1]) + 2.5) ?? a[1], z];
    });
  };
  const path = [...straight(from.at, start.at), ...bend(start, end, surface), ...straight(end.at, to.at).slice(1), to.at];
  return path.filter((p, i) => i === 0 || distance(p, path[i - 1] ?? p) > 0.01);
}

/** Half a car's width and a little room. */
const ELBOW = 1.1;

/** The widest path from one lane to another that does not touch a kerb. */
function clear(junction: Junction, from: End, to: End, surface: Surface): Place[] {
  const kerbs = junction.arms.map((_, i) => junction.edge(i).inner);
  const room = (path: readonly Place[]): number => {
    let least = ELBOW;
    for (const [x, , z] of path.slice(1, -1)) {
      for (const kerb of kerbs) {
        for (let i = 1; i < kerb.length; i++) {
          const [p, q] = [kerb[i - 1], kerb[i]];
          if (!p || !q) continue;
          const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
          const t = clamp(((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
          least = Math.min(least, Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t));
        }
      }
    }
    return least;
  };
  let best = corner(from, to, surface);
  let most = room(best);
  const others = [() => bend(from, to, surface), ...[16, 13, 10.5, 8.5, 7, 5.5, 4.5, 3.5, 2.5].map((radius) => () => corner(from, to, surface, radius))];
  for (const make of others) {
    if (most >= ELBOW) break;
    const path = make();
    const space = room(path);
    if (space > most) [best, most] = [path, space];
  }
  return best;
}

/** The speed at which the tightest part of a path is comfortable. */
function comfortable(points: readonly Place[], limit: number): number {
  let speed = limit;
  for (let i = 2; i < points.length - 2; i++) {
    const [a, b, c] = [points[i - 2], points[i], points[i + 2]];
    if (!a || !b || !c) continue;
    const [ux, uz, vx, vz] = [b[0] - a[0], b[2] - a[2], c[0] - b[0], c[2] - b[2]];
    const turn = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
    if (turn > 1e-3) speed = Math.min(speed, Math.sqrt((SIDEWAYS * Math.hypot(ux, uz)) / turn));
  }
  return Math.max(3, speed);
}

function connector(id: string, node: string, turn: Turn, points: Place[], width: number, limit: number, use: Lane['use']): Lane {
  return {
    id,
    use,
    points: rounded(thin(points)),
    length: round(lengthOf(points)),
    width: round(width),
    speed: round(comfortable(points, limit)),
    next: [],
    node,
    turn,
  };
}

function through(junction: Junction, arriving: Map<Arm, End[]>, leaving: Map<Arm, End[]>, surface: Surface): Lane[] {
  const { node, arms, main } = junction;
  const made: Lane[] = [];
  const join = (from: End, to: End, turn: Turn): void => {
    const id = `${from.lane.id}>${to.lane.id}`;
    if (made.some((lane) => lane.id === id)) return;
    const bus = from.strip.bus || to.strip.bus;
    const limit = Math.min(from.lane.speed, to.lane.speed);
    const path = node.junction === 'grade-separated' ? bend(from, to, surface) : clear(junction, from, to, surface);
    const lane = connector(id, node.id, turn, path, Math.min(from.lane.width, to.lane.width), limit, bus ? 'bus' : 'car');
    lane.next.push(to.lane.id);
    lane.priority = from.arm.control === 'none' && (turn !== 'right' || main.includes(to.arm));
    if (node.junction === 'grade-separated') {
      lane.priority = [from.arm, to.arm].every(({ way }) => way.road.class === 'motorway');
    }
    from.lane.next.push(id);
    made.push(lane);
  };
  if (node.junction === 'end') {
    const [arm] = arms;
    // Where a road leaves the map, traffic does too.
    if (!arm || node.deadEnd === 'map-edge') return made;
    const [from, to] = [arriving.get(arm)?.at(-1), leaving.get(arm)?.at(-1)];
    if (from && to) join(from, to, 'u-turn');
    return made;
  }
  for (const a of arms) {
    const all = arriving.get(a) ?? [];
    for (const b of arms) {
      if (a === b) continue;
      const out = leaving.get(b) ?? [];
      const [from, to] = [all, out].map((ends) => ends.filter(({ strip }) => !strip.bus));
      const [firstIn, firstOut] = [from?.[0], to?.[0]];
      if (!from || !to || !firstIn || !firstOut) continue;
      // From straight back at 0, clockwise. Straight on is half a turn.
      const gap = gapBetween(a, b);
      const off = Math.abs(gap - Math.PI);
      const turn: Turn = off < 0.6 || (arms.length === 2) ? 'straight' : gap < Math.PI ? 'left' : 'right';
      if (node.junction === 'grade-separated') {
        if (off > 1.75 || (a.way.road.class !== 'motorway' && b.way.road.class !== 'motorway')) continue;
        if (a.way.road.class !== b.way.road.class) {
          // The nearest lanes on either side.
          const near = (end: End, other: End): number => Math.hypot(end.at[0] - other.at[0], end.at[2] - other.at[2]);
          const pairs = from.flatMap((p) => to.map((q) => [p, q] as const)).sort(([p, q], [r, s]) => near(p, q) - near(r, s));
          const best = pairs[0];
          if (best) join(best[0], best[1], gap < Math.PI ? 'left' : 'right');
          continue;
        }
      }
      const [lastIn, lastOut] = [from.at(-1), to.at(-1)];
      if (turn === 'left') join(firstIn, firstOut, turn);
      else if (turn === 'right' && lastIn && lastOut) join(lastIn, lastOut, turn);
      else if (turn === 'straight') {
        // Lanes come and go at the kerb of a dual carriageway, and in the middle of other roads.
        const dual = arms.length === 2 && [a, b].every(({ way }) => way.road.centralReserve !== undefined);
        const shift = dual ? to.length - from.length : 0;
        from.forEach((end, i) => {
          join(end, to[clamp(i + shift, 0, to.length - 1)] ?? firstOut, turn);
        });
        // A lane that starts here is fed by the one beside it.
        if (dual) for (const end of to.slice(0, Math.max(0, shift))) join(firstIn, end, turn);
        else for (const end of to.slice(from.length)) if (lastIn) join(lastIn, end, turn);
        const [bus, onwards] = [all.find(({ strip }) => strip.bus), out[0]];
        if (bus && onwards) join(bus, onwards, turn);
        else if (!bus && onwards?.strip.bus) join(firstIn, onwards, turn);
      }
    }
  }
  // Every lane needs a way out and a way in.
  const spare = (ends: readonly End[], used: (end: End) => boolean, link: (end: End) => void): void => {
    for (const end of ends) if (!used(end)) link(end);
  };
  const cost = (from: End, to: End): number => {
    const [dx, dz] = [to.at[0] - from.at[0], to.at[2] - from.at[2]];
    return Math.hypot(dx, dz) - 0.5 * (dx * from.tx + dz * from.tz);
  };
  const ways = (end: End, outwards: boolean): End[] =>
    arms
      .filter((arm) => arm !== end.arm && (node.junction !== 'grade-separated' || arm.way.road.class === end.arm.way.road.class))
      .flatMap((arm) => (outwards ? leaving : arriving).get(arm) ?? [])
      .filter(({ strip }) => !strip.bus);
  const turnOf = (from: End, to: End): Turn => {
    const gap = gapBetween(from.arm, to.arm);
    return Math.abs(gap - Math.PI) < 0.6 ? 'straight' : gap < Math.PI ? 'left' : 'right';
  };
  for (const arm of arms) {
    spare(arriving.get(arm) ?? [], ({ lane }) => lane.next.length > 0, (end) => {
      const to = ways(end, true).sort((p, q) => cost(end, p) - cost(end, q))[0];
      if (to) join(end, to, turnOf(end, to));
    });
    spare(leaving.get(arm) ?? [], ({ lane }) => made.some(({ next }) => next.includes(lane.id)), (end) => {
      const from = ways(end, false).sort((p, q) => cost(p, end) - cost(q, end))[0];
      if (from) join(from, end, turnOf(from, end));
    });
  }
  return made;
}

/** Clockwise circulating lanes, and the ways on and off them. */
function around(junction: Junction, arriving: Map<Arm, End[]>, leaving: Map<Arm, End[]>, surface: Surface): Lane[] {
  const { node, arms, radius, island } = junction;
  const made: Lane[] = [];
  const cars = arms.filter((arm) => arm.way.road.class !== 'pedestrian');
  const double = radius - island > 8 && node.junction === 'roundabout';
  /** Outer first. */
  const rings = double ? [radius - 2.6, island + 2.5] : [node.junction === 'roundabout' ? (radius + island) / 2 : 5.4];
  const speed = node.junction === 'roundabout' ? 8.5 : 5;
  const width = double ? 3.8 : 4;

  interface Event {
    angle: number;
    arm: Arm;
    enter: boolean;
  }
  const events: Event[] = [];
  cars.forEach((a, i) => {
    const b = cars[(i + 1) % cars.length];
    if (!b) return;
    const gap = cars.length === 1 ? Math.PI * 2 : gapBetween(a, b);
    const spread = (arm: Arm): number => Math.min(0.35, (arm.way.half * 0.55) / radius);
    const room = gap - spread(a) - spread(b);
    const ease = clamp(room * 0.4, 0, node.junction === 'roundabout' ? 0.34 : 0.3);
    let [on, off] = [a.angle + spread(a) + ease, a.angle + gap - spread(b) - ease];
    // Too close together for both: meet halfway.
    if (off - on < 0.04) [on, off] = [(on + off) / 2 - 0.02, (on + off) / 2 + 0.02];
    if (arriving.has(a)) events.push({ angle: on, arm: a, enter: true });
    if (leaving.has(b)) events.push({ angle: off, arm: b, enter: false });
  });
  const turn = Math.PI * 2;
  const norm = (angle: number): number => ((angle % turn) + turn) % turn;
  const sorted = events.map((event) => ({ ...event, angle: norm(event.angle) })).sort((p, q) => p.angle - q.angle);

  rings.forEach((r, ring) => {
    const spot = (angle: number): Pick<End, 'at' | 'tx' | 'tz'> => {
      const [x, z] = [node.x + Math.cos(angle) * r, node.z + Math.sin(angle) * r];
      return { at: [x, surface.heightAt(x, z, junction.height(x, z) + 0.5) ?? junction.height(x, z), z], tx: -Math.sin(angle), tz: Math.cos(angle) };
    };
    const pieces = sorted.map((event, i) => {
      const next = sorted[(i + 1) % sorted.length] ?? event;
      const sweep = norm(next.angle - event.angle) || turn;
      const count = Math.max(1, Math.ceil((sweep * r) / 1.5));
      const points = Array.from({ length: count + 1 }, (_, k) => spot(event.angle + (sweep * k) / count).at);
      const lane = connector(`@${node.id}/${String(ring)}/${String(i)}`, node.id, 'around', points, width, speed, 'car');
      lane.priority = true;
      made.push(lane);
      return lane;
    });
    pieces.forEach((lane, i) => {
      const following = pieces[(i + 1) % pieces.length];
      if (following) lane.next.push(following.id);
      const beside = (other: number): string => `@${node.id}/${String(other)}/${String(i)}`;
      if (double && ring === 0) lane.right = beside(1);
      if (double && ring === 1) lane.left = beside(0);
    });
    sorted.forEach((event, i) => {
      const here = spot(event.angle);
      const after = pieces[i];
      const before = pieces[(i - 1 + pieces.length) % pieces.length];
      if (!after || !before) return;
      const ends = ((event.enter ? arriving : leaving).get(event.arm) ?? []);
      const usable = ends.filter(({ strip }) => !strip.bus);
      const pool = usable.length > 0 ? usable : ends;
      for (const end of pool) {
        const mine = double ? Math.min(end.strip.index, 1) === ring || (pool.length === 1 && !event.enter) : true;
        if (!mine) continue;
        const path = event.enter ? bend(end, here, surface) : bend(here, end, surface);
        const id = event.enter ? `${end.lane.id}>${after.id}` : `${before.id}>${end.lane.id}`;
        const lane = connector(id, node.id, event.enter ? 'enter' : 'leave', path, Math.min(width, end.lane.width), speed, 'car');
        lane.priority = !event.enter;
        lane.next.push(event.enter ? after.id : end.lane.id);
        (event.enter ? end.lane : before).next.push(lane.id);
        made.push(lane);
      }
      // Buses leave their lane at the line, or join it after the junction.
      for (const end of ends) {
        if (pool.includes(end) || ring !== 0) continue;
        const path = event.enter ? bend(end, here, surface) : bend(here, end, surface);
        const id = event.enter ? `${end.lane.id}>${after.id}` : `${before.id}>${end.lane.id}`;
        const lane = connector(id, node.id, event.enter ? 'enter' : 'leave', path, end.lane.width, speed, 'bus');
        lane.next.push(event.enter ? after.id : end.lane.id);
        (event.enter ? end.lane : before).next.push(lane.id);
        made.push(lane);
      }
    });
  });
  return made;
}

/** How close two paths may come before their traffic would touch. */
const TOUCH = 2.1;

function findConflicts(lanes: readonly Lane[]): void {
  const dense = lanes.map(({ points }) =>
    points.flatMap((p, i): Place[] => {
      const q = points[i + 1];
      if (!q) return [p];
      const count = Math.max(1, Math.ceil(distance(p, q) / 1.5));
      return Array.from({ length: count }, (_, k): Place => [p[0] + ((q[0] - p[0]) * k) / count, p[1], p[2] + ((q[2] - p[2]) * k) / count]);
    }),
  );
  lanes.forEach((a, i) => {
    for (let j = i + 1; j < lanes.length; j++) {
      const b = lanes[j];
      // Paths that part from the same lane follow each other, and so do ones that carry on.
      if (!b || a.id.split('>')[0] === b.id.split('>')[0] || a.next.includes(b.id) || b.next.includes(a.id)) continue;
      const [p, q] = [dense[i] ?? [], dense[j] ?? []];
      if (!p.some(([x, , z]) => q.some(([u, , w]) => Math.abs(x - u) < TOUCH && Math.hypot(x - u, z - w) < TOUCH))) continue;
      (a.conflicts ??= []).push(b.id);
      (b.conflicts ??= []).push(a.id);
    }
  });
}
