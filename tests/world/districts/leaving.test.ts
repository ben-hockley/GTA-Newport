/** A van leaves one bay of every row that had to be moved, in the game's own physics. `parking.test.ts` finds the way for all of them. */
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import type { Vehicle } from '../../../src/engine/vehicles.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { allBays, laneMiddles, ParkingCheck, type Pose } from '../../../tools/districts/parking.ts';
import { solidNewport } from '../../../tools/districts/solids.ts';

/** Drives a van along a way, slowly: sets its pedals once before every step. Returns the metres that are left when it gets there or is stuck. */
function* driveAlong(van: Vehicle, way: readonly Pose[]): Generator<undefined, number> {
  const ahead = new Vector3();
  const axle = new Vector3();
  /** The way is cut where the van changes direction. */
  const isForwards = (i: number): boolean => {
    const [from, to] = [way[Math.max(0, i - 1)], way[Math.max(1, i)]];
    return !from || !to || (to.x - from.x) * Math.sin(from.heading) - (to.z - from.z) * Math.cos(from.heading) > 0;
  };
  const togo = (i: number): number => way.slice(i + 1).reduce((sum, to, k) => sum + Math.hypot(to.x - (way[i + k]?.x ?? 0), to.z - (way[i + k]?.z ?? 0)), 0);
  /** Steps left to turn the wheels in while it stands. */
  let [next, slow, turning] = [1, 0, 30];
  const end = way.length - 1;
  while (slow < 600) {
    const forwards = isForwards(next);
    axle.set(0, 0, 1.55).applyQuaternion(van.rotation).add(van.position);
    const cut = (i: number): boolean => i === end || isForwards(i + 1) !== forwards;
    /** How far on a point of the way lies in the direction of travel. */
    const on = (i: number): number => {
      const { x: px, z: pz, heading: turn } = way[i] ?? { x: 0, z: 0, heading: 0 };
      return ((px - axle.x) * Math.sin(turn) - (pz - axle.z) * Math.cos(turn)) * (forwards ? 1 : -1);
    };
    while (!cut(next) && on(next) < 0.1) [next, slow] = [next + 1, 0];
    if (cut(next) && on(next) < 0.15) {
      if (next === end) break;
      van.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: false });
      yield;
      if (Math.abs(van.speed) < 0.1) [next, slow, turning] = [next + 1, 0, 30];
      else slow++;
      continue;
    }
    let aim = next;
    while (!cut(aim) && on(aim) < 1.6) aim++;
    const { x: ax, z: az, heading: turn } = way[aim] ?? { x: axle.x, z: axle.z, heading: 0 };
    // Past the end of a cut, straight on.
    const beyond = Math.max(0, 1.6 - on(aim)) * (forwards ? 1 : -1);
    ahead.set(ax + Math.sin(turn) * beyond, axle.y, az - Math.cos(turn) * beyond).sub(axle).applyQuaternion(new Quaternion().copy(van.rotation).invert());
    const bend = (2 * ahead.x) / Math.max(0.5, ahead.x ** 2 + ahead.z ** 2);
    const steer = Math.atan(3.1 * bend) / ((38 * Math.PI) / 180);
    const speed = van.speed * (forwards ? 1 : -1);
    const wanted = Math.min(2, 0.5 + 0.6 * Math.max(0, on(aim)));
    const push = turning-- > 0 ? 0 : Math.max(0, Math.min(1, (wanted - speed) * 1.2 + 0.1));
    van.setControls({ throttle: forwards ? push : -push, brake: turning > 0 ? 1 : Math.max(0, Math.min(1, speed - wanted - 0.2)), steer, handbrake: false });
    yield;
    slow++;
  }
  const { x: ex, z: ez } = way[next] ?? axle;
  return togo(next) + Math.hypot(ex - axle.x, ez - axle.z);
}

let physics: PhysicsWorld;
const [bays, lanes] = [allBays(), laneMiddles()];
beforeAll(async () => { physics = await solidNewport(); }, 120_000);

// Those of one round are far from each other, so that they can set off together.
test.each([
  [[['Alacrity House', 110, 343], ['Celtic Manor, north', 1080, -645], ['the docks', -100, 1128.6], ['Maindee', 597, 640], ['the Civic Centre, north', -500, -42], ['the Royal Gwent, west', -239, 593]]],
  [[['Kingsway, west', 13, 445.7], ['Celtic Manor, middle', 1078, -633.6], ['the Civic Centre, south', -443, -75], ['the Royal Gwent, middle', -236, 598]]],
  [[['Kingsway, east', 44, 455], ['Celtic Manor, south', 1078, -628.1], ['the Royal Gwent, east', -209, 589]]],
  [[['Friars Walk', 9.3, 368]]],
] as const)('vans drive from their bays to the road: %j', (round) => {
  let last = 0;
  const fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
  const step = (): void => {
    fleet.step(1 / 60);
    physics.step();
    fleet.settle();
  };
  const trips = round.map(([name, x, z]) => {
    const [bay] = bays.toSorted((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    if (!bay) expect.fail('no bay');
    expect(Math.hypot(bay.x - x, bay.z - z), name).toBeLessThan(2);
    const way = new ParkingCheck(physics, lanes).wayOut(bay) ?? expect.fail(`no way from ${name}`);
    const van = fleet.spawn('van', { x: bay.x, y: bay.y + 0.02, z: bay.z }, bay.heading);
    return { name, van, drive: driveAlong(van, way) };
  });
  for (let i = 0; i < 60; i++) step();
  const left = new Map<string, number>();
  while (left.size < trips.length) {
    for (const { name, van, drive } of trips) {
      if (left.has(name)) continue;
      const { done, value } = drive.next();
      if (!done) continue;
      left.set(name, value);
      fleet.remove(van.entity);
    }
    step();
  }
  for (const [name, metres] of left) expect(metres, `metres left to the road from ${name}`).toBeLessThan(2);
}, 120_000);
