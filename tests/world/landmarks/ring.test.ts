/** The ring road as a driver feels it: a whole lap at speed, with every sign, barrier and tunnel in place. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { buildSite } from './site.ts';

interface Lane { id: string; road?: string; points: [number, number, number][]; length: number; next: string[] }
const lanes = new Map((JSON.parse(readFileSync('data/generated/nav/lanes.json', 'utf8')) as { lanes: Lane[] }).lanes.map((lane) => [lane.id, lane]));
const STEP = 1 / 60;

/** The shortest way for traffic from lane to lane. */
function route(from: string, to: string): Lane[] {
  const best = new Map([[from, { cost: 0, before: '' }]]);
  const open = new Set([from]);
  while (open.size > 0) {
    let id = '';
    for (const each of open) if (id === '' || (best.get(each)?.cost ?? 0) < (best.get(id)?.cost ?? 0)) id = each;
    open.delete(id);
    if (id === to) break;
    const { cost } = best.get(id) ?? { cost: 0 };
    for (const next of lanes.get(id)?.next ?? []) {
      const total = cost + (lanes.get(next)?.length ?? Infinity);
      if (total >= (best.get(next)?.cost ?? Infinity)) continue;
      best.set(next, { cost: total, before: id });
      open.add(next);
    }
  }
  const found: Lane[] = [];
  for (let id = to; id !== ''; id = best.get(id)?.before ?? '') {
    const lane = lanes.get(id);
    if (!lane || !best.has(id)) throw new Error(`No way from ${from} to ${to}`);
    found.unshift(lane);
  }
  return found;
}

/** Points two metres apart along lanes that follow each other. */
function pathOf(way: readonly Lane[]): Vector3[] {
  const corners = way.flatMap(({ points }) => points).map((point) => new Vector3(...point));
  const path: Vector3[] = [];
  for (const [i, b] of corners.entries()) {
    const a = corners[i - 1];
    const size = a?.distanceTo(b) ?? 0;
    if (a && size < 0.01) continue;
    const count = Math.max(1, Math.round(size / 2));
    for (let k = 1; k <= count; k++) path.push(a ? a.clone().lerp(b, k / count) : b.clone());
  }
  return path;
}

/** As fast as one may go at each point: up to `top`, slower in bends, and braking in time for them. */
function speedsOf(path: readonly Vector3[], top: number, grip: number): number[] {
  const speeds = path.map((at, i) => {
    const [a, b] = [path[Math.max(0, i - 4)], path[Math.min(path.length - 1, i + 4)]];
    if (!a || !b) return top;
    const [ax, az, bx, bz] = [at.x - a.x, at.z - a.z, b.x - at.x, b.z - at.z];
    const turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
    const radius = turn < 0.01 ? Infinity : (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2 / turn;
    return Math.min(top, Math.sqrt(grip * radius));
  });
  for (let i = speeds.length - 2; i >= 0; i--) {
    const gap = path[i + 1]?.distanceTo(path[i] ?? new Vector3()) ?? 0;
    speeds[i] = Math.min(speeds[i] ?? top, Math.sqrt((speeds[i + 1] ?? top) ** 2 + 2 * 4 * gap));
  }
  return speeds;
}

interface Result { time: number; slowest: number; off: number; stuck: [number, number] | undefined; at: Vector3 }

/** Follows a path to its end. */
function follow(physics: PhysicsWorld, model: string, path: readonly Vector3[], top: number, grip = 4.5): Result {
  let last = 0;
  const fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
  const [first, second] = [path[0], path[3]];
  if (!first || !second) throw new Error('A path needs two points');
  const car: RoadVehicle = fleet.spawn(model, first.clone().setY(first.y + 0.5), Math.atan2(second.x - first.x, first.z - second.z));
  const speeds = speedsOf(path, top, grip);
  const forward = new Vector3();
  const result: Result = { time: 0, slowest: Infinity, off: 0, stuck: undefined, at: new Vector3() };
  let at = 0;
  let still = 0;
  while (at < path.length - 6 && result.time < 420) {
    const away = (i: number): number => { const point = path[i]; return point ? Math.hypot(point.x - car.position.x, point.z - car.position.z) : Infinity; };
    while (at < path.length - 1 && away(at + 1) <= away(at)) at++;
    let ahead = at;
    while (ahead < path.length - 1 && away(ahead) < 3 + car.speed * 0.3) ahead++;
    const aim = path[ahead];
    const wanted = speeds[at] ?? top;
    if (!aim) break;
    forward.set(0, 0, -1).applyQuaternion(car.rotation);
    const [dx, dz] = [aim.x - car.position.x, aim.z - car.position.z];
    const angle = Math.atan2(forward.x * dz - forward.z * dx, forward.x * dx + forward.z * dz);
    // As the police drive, in src/ai/police/pilot.ts: the wheels follow a slide, and power waits for the bend's end.
    const bend = Math.atan((2.4 * Math.sin(angle) * 2.5) / (Math.max(3, Math.hypot(dx, dz)) + 1.25));
    const slide = car.speed > 3 ? Math.atan2(car.velocity.z * forward.x - car.velocity.x * forward.z, car.speed) : 0;
    const steer = Math.max(-1, Math.min(1, (bend + (Math.abs(slide) > 0.06 ? slide : 0)) / Math.min(0.63, 28 / Math.max(1, car.speed) ** 2 + 0.14)));
    const over = wanted - car.speed;
    car.setControls({
      throttle: over > 0 ? Math.min(0.12 + over * 0.4, Math.max(0.1, 1.1 - Math.abs(steer) * 0.65 - Math.abs(slide) * 2.5)) : 0,
      brake: over < -0.8 ? Math.min(1, -over * 0.3) : 0, steer, handbrake: false,
    });
    fleet.step(STEP);
    physics.step();
    fleet.settle();
    result.time += STEP;
    result.off = Math.max(result.off, away(at));
    if (result.time > 8) result.slowest = Math.min(result.slowest, car.speed);
    still = car.speed < 1 && result.time > 5 ? still + STEP : 0;
    if (still > 4) { result.stuck = [Math.round(car.position.x), Math.round(car.position.z)]; break; }
  }
  result.at.copy(car.position);
  fleet.dispose();
  return result;
}

describe('the ring road', () => {
  let physics: PhysicsWorld;
  beforeAll(async () => { ({ physics } = await buildSite('ring')); }, 180_000);

  const LAP = ['m4-3/f0', 'm4-bridge/f0', 'slip-off-coldra-w/f0', 'a48-1/f0', 'a48-3/f0', 'city-bridge/f0', 'a48-8/f0', 'a48-11/f0', 'slip-on-tredegar-park-n/f0', 'm4-3/f0'];
  const around = (stops: readonly string[]): Lane[] => stops.slice(1).flatMap((to, i) => route(stops[i] ?? '', to).slice(i === 0 ? 0 : 1));

  test('a lap is about four minutes long at 100 km/h, and a careful driver hits nothing on it', () => {
    const way = around(LAP).slice(0, -1);
    const long = way.reduce((sum, { length }) => sum + length, 0);
    expect(long / (100 / 3.6)).toBeGreaterThan(180);
    expect(long / (100 / 3.6)).toBeLessThan(255);
    // This one slows down for the bends of ten roundabouts and two slip roads, and never goes over 100.
    const result = follow(physics, 'sports', pathOf(way), 100 / 3.6);
    expect(result.stuck).toBeUndefined();
    expect(result.off).toBeLessThan(5.5);
    expect(result.slowest).toBeGreaterThan(3);
    expect(result.time).toBeLessThan(330);
  }, 120_000);

  test('a lorry fits through every lane of the motorway and the A48', () => {
    physics.step();
    const [box, turn] = [new RAPIER.Cuboid(1.25, 1.55, 1), new Quaternion()];
    const hits: string[] = [];
    let count = 0;
    for (const { id, points } of lanes.values()) {
      if (!/^(m4-|a48-|city-bridge|slip-)/.test(id)) continue;
      for (const [i, b] of points.entries()) {
        const a = points[i - 1];
        if (!a) continue;
        const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        turn.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-dx, -dz));
        const hit = physics.castShape({ x: a[0], y: a[1] + 2, z: a[2] }, turn, { x: dx, y: dy, z: dz }, box, 0, 1, true);
        count++;
        if (hit) hits.push(`${id} at ${String(Math.round(a[0] + dx * hit.time_of_impact))}, ${String(Math.round(a[2] + dz * hit.time_of_impact))}`);
      }
    }
    expect(count).toBeGreaterThan(300);
    expect(hits).toEqual([]);
  });

  test.each([['west', 'm4-1/b1', -1], ['east', 'm4-8/f1', 1]] as const)('who drives off the map to the %s is stopped in the dark of a tunnel', (_, id, way) => {
    const lane = lanes.get(id);
    if (!lane) throw new Error(`There is no lane ${id}`);
    const path = pathOf([lane]);
    const [a, b] = [path.at(-4), path.at(-1)];
    if (!a || !b) throw new Error('A lane needs points');
    const on = b.clone().sub(a).normalize();
    for (let i = 1; i < 60; i++) path.push(b.clone().addScaledVector(on, i * 2));
    const { stuck, at } = follow(physics, 'hatchback', path, 25);
    expect(stuck).toBeDefined();
    // Past the edge, and still on the floor of the tunnel.
    expect(at.x * way).toBeGreaterThan(way > 0 ? 1350 : 1150);
    expect(at.x * way).toBeLessThan(way > 0 ? 1400 : 1200);
    expect(at.y - b.y).toBeGreaterThan(-2);
  }, 60_000);
});
