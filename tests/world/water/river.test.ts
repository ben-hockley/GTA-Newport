import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { Matrix4, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { collisionGroups, type LayerName, queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../../src/engine/physics.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { HIGH_WATER, LOW_WATER } from '../../../src/world/terrain/format.ts';
import { createQuayWalls } from '../../../src/world/terrain/quay-wall.ts';
import { addAccess, buildSlipways, type LadderBody, placeLadders, placeSlipways } from '../../../src/world/water/access.ts';
import { dockAt, docks } from '../../../src/world/water/basins.ts';
import { Buoyancy, type WaterBody } from '../../../src/world/water/buoyancy.ts';
import { Course, placeOnRiver, speedOver } from '../../../src/world/water/course.ts';
import { FLOW_AREA, RIVER_AREA } from '../../../src/world/water/maps.ts';
import { ground, lines, quays } from '../terrain/data.ts';

const DT = 1 / 60;
const slipways = placeSlipways(ground);
const ladders = placeLadders(quays, ground);

async function createRiver(level: number, stream = 0.6) {
  const physics = await createPhysicsWorld();
  addGround(physics, ground, createQuayWalls(quays));
  addAccess(physics, ladders, buildSlipways(slipways));
  const course = new Course(ground);
  const river = new Buoyancy(
    physics, RIVER_AREA, level,
    (x, z, out) => {
      course.flowAt(x, z, stream, out);
    },
    (x, z) => dockAt(x, z) !== undefined,
  );
  const splashes: number[] = [];
  const wakes: number[] = [];
  river.effects = { splash: (_x, _z, _radius, speed) => splashes.push(speed), wake: (_x, _z, _radius, speed) => wakes.push(speed) };
  const run = (seconds: number, each?: (time: number) => void): void => {
    for (let i = 0; i < seconds * 60; i++) {
      river.update(level, DT);
      physics.step();
      each?.(i * DT);
    }
  };
  const add = (shape: RAPIER.ColliderDesc, mass: number, layer: LayerName, y: number): RigidBody => {
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(110, y, 60));
    physics.createCollider(shape.setMass(mass).setCollisionGroups(collisionGroups(layer)), body);
    return body;
  };
  return { physics, river, run, add, splashes, wakes };
}

test('nothing dry is ever below high water', () => {
  for (const { samples } of lines) for (const [, , y] of samples) expect(y).toBeGreaterThan(HIGH_WATER + 0.8);
});

/** Its edges too, which `dockAt` leaves out. */
const inDock = (x: number, z: number): boolean =>
  docks.some(({ area }) => x >= area.minX && x <= area.maxX && z >= area.minZ && z <= area.maxZ);

test('no dock is ever as low as the river', () => {
  expect(docks.length).toBeGreaterThan(0);
  for (const { level } of docks) expect(level).toBeGreaterThan(HIGH_WATER + 0.3);
});

test('at low tide things float on the dock, up to its gates, and not in the river outside', async () => {
  const { physics, run, add } = await createRiver(LOW_WATER);
  const [dock] = docks;
  if (!dock) throw new Error('there is no dock');
  const water = new Buoyancy(physics, dock.area, dock.level, (_x, _z, out) => {
    out.x = out.z = 0;
  });
  const crate = (x: number, z: number): RigidBody => {
    const body = add(RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4), 300, 'projectiles', 0);
    body.setTranslation({ x, y: 0, z }, true);
    return body;
  };
  const [basin, lock, outside] = [crate(-200, 1360), crate(8, 1360), crate(24, 1360)];
  run(12, () => {
    water.update(dock.level, DT);
  });
  for (const body of [basin, lock]) expect(Math.abs(body.translation().y - dock.level)).toBeLessThan(0.4);
  // Neither has drifted.
  expect(lock.translation().x).toBeCloseTo(8, 0);
  expect(outside.translation().y).toBeLessThan(LOW_WATER + 0.4);
  expect(dockAt(24, 1360)).toBeUndefined();
});

test('the flow map covers all of the river', () => {
  const { minX, columns, step } = FLOW_AREA;
  const { shape } = ground;
  for (let row = 0; row < shape.rows; row++) {
    for (let column = 0; column < shape.columns; column++) {
      if (ground.sample(column, row) > HIGH_WATER) continue;
      const x = shape.minX + column * step;
      if (inDock(x, shape.minZ + row * step)) continue;
      expect(x).toBeGreaterThan(minX + step);
      expect(x).toBeLessThan(minX + (columns - 2) * step);
    }
  }
});

test('the stream follows the river to the sea, and drags along the banks', () => {
  const place = placeOnRiver(110, 0, { dx: 0, dz: 0, along: 0, across: 0 });
  expect(place.dz).toBeGreaterThan(0.9);
  expect(Math.hypot(place.dx, place.dz)).toBeCloseTo(1, 6);
  // East of the middle is to the left of someone who drifts south.
  expect(placeOnRiver(150, 0, { ...place }).across).toBeGreaterThan(20);
  expect(speedOver(-11)).toBe(1);
  expect(speedOver(-4)).toBeLessThan(0.6);
  expect(speedOver(0)).toBe(0);
});

test('a car floats at first, then fills and sinks to the bed', async () => {
  const { run, add, splashes, river } = await createRiver(HIGH_WATER);
  const car = add(RAPIER.ColliderDesc.cuboid(0.9, 0.6, 2.1), 1300, 'vehicles', 1);
  run(5);
  expect(splashes).toHaveLength(1);
  expect(car.translation().y).toBeGreaterThan(HIGH_WATER - 0.6);
  expect(car.translation().y).toBeLessThan(HIGH_WATER + 0.6);
  // While it floats, the water stays out of it.
  const hulls = [new Matrix4(), new Matrix4()];
  expect(river.dryHulls({ x: 110, z: 60 }, hulls)).toBe(1);
  const { x, y, z } = car.translation();
  const seat = new Vector3(x, y, z).applyMatrix4(hulls[0] ?? new Matrix4());
  expect(seat.length()).toBeLessThan(0.01);
  const beside = new Vector3(x + 3, y, z + 3).applyMatrix4(hulls[0] ?? new Matrix4());
  expect(Math.max(...beside.toArray().map(Math.abs))).toBeGreaterThan(1);
  run(35);
  expect(river.dryHulls({ x: 110, z: 60 }, hulls)).toBe(0);
  const at = car.translation();
  expect(at.y).toBeLessThan(ground.heightAt(at.x, at.z) + 1.5);
});

test('people and light things float, stones do not, and all of them drift with the stream', async () => {
  const { run, add } = await createRiver(HIGH_WATER);
  const person = add(RAPIER.ColliderDesc.capsule(0.6, 0.22), 75, 'ragdolls', -2);
  const crate = add(RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4), 200, 'projectiles', 0);
  crate.setTranslation({ x: 114, y: 0, z: 60 }, true);
  const stone = add(RAPIER.ColliderDesc.ball(0.2), 85, 'projectiles', 0);
  stone.setTranslation({ x: 106, y: 0, z: 60 }, true);
  let [lowest, highest] = [Infinity, -Infinity];
  run(20, (time) => {
    if (time < 15) return;
    lowest = Math.min(lowest, crate.translation().y);
    highest = Math.max(highest, crate.translation().y);
  });
  expect(person.translation().y).toBeGreaterThan(HIGH_WATER - 0.9);
  expect(crate.translation().y).toBeGreaterThan(HIGH_WATER - 0.4);
  // It has stopped bobbing.
  expect(highest - lowest).toBeLessThan(0.02);
  expect(stone.translation().y).toBeLessThan(HIGH_WATER - 5);
  expect(crate.translation().z).toBeGreaterThan(64);
});

test('a car on the mud at low tide is lifted by the next tide only if it is still dry', async () => {
  const { river, physics, add } = await createRiver(LOW_WATER);
  const car = add(RAPIER.ColliderDesc.cuboid(0.9, 0.6, 2.1), 1300, 'vehicles', -4);
  car.setTranslation({ x: 58, y: -3.5, z: 60 }, true);
  let level = LOW_WATER;
  for (let i = 0; i < 40 * 60; i++) {
    level = Math.min(HIGH_WATER, level + 0.004);
    river.update(level, DT);
    physics.step();
  }
  const { x, y, z } = car.translation();
  expect(y).toBeLessThan(ground.heightAt(x, z) + 1.6);
});

test('other folders find the water with a ray', async () => {
  const { physics, run } = await createRiver(-5, 0.5);
  run(0.1);
  const hit = new CastHit();
  expect(castRay(physics, { x: 110, y: 20, z: 60 }, { x: 0, y: -1, z: 0 }, 60, queryGroups('water'), hit)).toBe(true);
  expect(hit.point.y).toBeCloseTo(-5, 2);
  const water = hit.collider?.parent()?.userData as WaterBody;
  expect(water.surface).toBe('water');
  const flow = { x: 0, z: 0 };
  water.flowAt(110, 60, flow);
  expect(flow.z).toBeGreaterThan(0.3);
});

test('a swimmer that moves leaves a wake, though characters are kinematic', async () => {
  const { physics, run, wakes } = await createRiver(HIGH_WATER);
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(110, HIGH_WATER - 0.3, 60));
  physics.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3).setCollisionGroups(collisionGroups('characters')), body);
  run(3, (time) => {
    body.setNextKinematicTranslation({ x: 110 + time * 1.8, y: HIGH_WATER - 0.3, z: 60 });
  });
  expect(wakes.length).toBeGreaterThan(4);
});

test('one can walk out of the river on every slipway, at low and high water', async () => {
  const { physics, run } = await createRiver(LOW_WATER);
  run(0.1);
  for (const { line } of slipways) {
    const [foot, top] = [line.at(-1), line[0]];
    if (!foot || !top) throw new Error('a slipway has no line');
    expect(foot[1]).toBeLessThan(LOW_WATER - 0.5);
    expect(top[1]).toBeGreaterThan(HIGH_WATER + 0.8);
    expect(ground.heightAt(foot[0], foot[2])).toBeLessThan(foot[1] + 0.3);
    const controller = physics.createCharacterController(0.02);
    controller.enableAutostep(0.35, 0.2, false);
    controller.enableSnapToGround(0.4);
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(foot[0], foot[1] + 1.1, foot[2]));
    const capsule = physics.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3).setCollisionGroups(collisionGroups('characters')), body);
    const [dx, dz] = [top[0] - foot[0], top[2] - foot[2]];
    const length = Math.hypot(dx, dz);
    physics.step();
    for (let i = 0; i < (length / 2.4 + 3) * 60; i++) {
      controller.computeColliderMovement(capsule, { x: (dx / length) * 3 * DT, y: -1 * DT, z: (dz / length) * 3 * DT }, undefined, queryGroups('static'));
      const [at, by] = [body.translation(), controller.computedMovement()];
      body.setNextKinematicTranslation({ x: at.x + by.x, y: at.y + by.y, z: at.z + by.z });
      physics.step();
    }
    const end = body.translation();
    expect(Math.hypot(end.x - foot[0], end.z - foot[2])).toBeGreaterThan(length);
    expect(end.y).toBeGreaterThan(HIGH_WATER + 1);
    physics.removeRigidBody(body);
    physics.removeCharacterController(controller);
  }
});

test('ladders reach from below low water or the mud up to the quay, and rays can find them', async () => {
  const { physics, run } = await createRiver(LOW_WATER);
  run(0.1);
  expect(ladders.length).toBeGreaterThan(8);
  const hit = new CastHit();
  for (const { x, z, outX, outZ, bottom, top } of ladders) {
    expect(bottom).toBeLessThan(Math.max(LOW_WATER, ground.heightAt(x, z)));
    // In reach of someone who swims at high water.
    expect(top - HIGH_WATER).toBeLessThan(2.5);
    const from = { x: x + outX, y: HIGH_WATER, z: z + outZ };
    expect(castRay(physics, from, { x: -outX, y: 0, z: -outZ }, 2, queryGroups('static'), hit)).toBe(true);
    const { ladder } = hit.collider?.parent()?.userData as LadderBody;
    expect(ladder.top).toBe(top);
    expect(hit.normal.x * outX + hit.normal.z * outZ).toBeGreaterThan(0.99);
  }
});

test('no slipway or ladder is in the way of a road', () => {
  const places = [...slipways.flatMap(({ line }) => line.map(([x, , z]) => [x, z] as const)), ...ladders.map(({ x, z }) => [x, z] as const)];
  let closest = Infinity;
  for (const { samples } of lines) {
    for (const [rx, rz] of samples) for (const [x, z] of places) closest = Math.min(closest, Math.hypot(rx - x, rz - z));
  }
  expect(closest).toBeGreaterThan(9);
});
