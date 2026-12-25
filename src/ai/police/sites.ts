/** Where police come from: a lane near the player that nobody can see, rather ahead of them than behind. */
import type { Vec3 } from '../../engine/contracts.ts';
import type { Car } from '../crowd/cars.ts';
import type { Random } from '../crowd/random.ts';
import { createSpot } from '../traffic/network.ts';
import { Route, type Roads } from './roads.ts';
import { SPAWN } from './rules.ts';

export interface Site {
  /** On the road. */
  x: number;
  y: number;
  z: number;
  /** Clockwise from north. */
  heading: number;
}

/** What the player can see and what else is on the road. */
export interface Look {
  /** Whether the player could see something as big as a van at this place. */
  visible(x: number, y: number, z: number): boolean;
  readonly cars: readonly Car[];
}

/** Places to try at once. */
const TRIES = 10;
/** Metres kept from other vehicles. */
const ROOM = 11;

/** Seconds of the player's drive that they reckon with. */
const LEAD = 5;

const spot = createSpot();
const route = new Route();
const goal = { x: 0, y: 0, z: 0 };

/** Undefined if there is no good place now. Try again a little later. */
export function site(roads: Roads, player: Readonly<Vec3>, velocity: Readonly<Vec3>, look: Look, random: Random, near: number = SPAWN.near, far: number = SPAWN.far): Site | undefined {
  const speed = Math.hypot(velocity.x, velocity.z);
  const fast = speed > 5;
  const [wx, wz] = fast ? [velocity.x / speed, velocity.z / speed] : [0, 0];
  let best: Site | undefined;
  let most = -Infinity;
  for (let i = 0; i < TRIES; i++) {
    // Those who flee at speed would never see a car that started behind them.
    const way = fast ? Math.atan2(wz, wx) + (random() - 0.5) * 2.6 : random() * Math.PI * 2;
    const away = near + 12 + random() * (far - near - 12);
    const place = roads.nearest({ x: player.x + Math.cos(way) * away, y: player.y, z: player.z + Math.sin(way) * away }, wx, wz, 45);
    if (!place || place.track.isJunction || place.track.length < 12) continue;
    // Not half in a junction.
    place.track.at(Math.min(place.track.length - 5, Math.max(5, place.s)), spot);
    const { x, y, z, tx, tz } = spot;
    const [dx, dz] = [x - player.x, z - player.z];
    const distance = Math.hypot(dx, dz);
    if (distance < near || distance > far * 1.15) continue;
    if (look.cars.some((car) => Math.abs(car.x - x) < ROOM && Math.abs(car.z - z) < ROOM && Math.abs(car.y - y) < 4)) continue;
    // Going the player's way if they flee, or towards them if they stand.
    const along = fast ? tx * wx + tz * wz : -(tx * dx + tz * dz) / distance;
    const ahead = fast ? (dx * wx + dz * wz) / distance : 0;
    const worth = along * 0.8 + ahead + (1 - distance / far) + random() * 0.4;
    if (worth <= most || look.visible(x, y, z)) continue;
    most = worth;
    best = { x, y, z, heading: Math.atan2(tx, -tz) };
  }
  return best && start(roads, best, player, velocity, look);
}

/** On the lane, and facing the way, in which it will set off, so that no chase begins with a turn in the road. */
function start(roads: Roads, from: Site, { x, y, z }: Readonly<Vec3>, velocity: Readonly<Vec3>, look: Look): Site {
  goal.x = x + velocity.x * LEAD;
  goal.y = y;
  goal.z = z + velocity.z * LEAD;
  if (!roads.plan(from, Math.sin(from.heading), -Math.cos(from.heading), goal, route)) return from;
  const [a, b] = [route.points[2], route.points[4]];
  if (route.count < 8 || !a || !b || look.visible(a.x, a.y, a.z)) return from;
  return { x: a.x, y: a.y, z: a.z, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) };
}
