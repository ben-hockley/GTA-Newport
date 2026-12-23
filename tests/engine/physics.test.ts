import RAPIER, { type World } from '@dimforge/rapier3d-compat';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { collisionGroups, queryGroups } from '../../src/engine/layers.ts';
import { CastHit, castRay, castShape, createPhysicsWorld } from '../../src/engine/physics.ts';

const DOWN = { x: 0, y: -1, z: 0 };
const ABOVE = { x: 0, y: 10, z: 0 };
const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
const GROUND = queryGroups('static');
const SOLID = queryGroups('static', 'vehicles');

let world: World;

/** Ground with its top at 0, and a 2 m box resting on it. */
beforeEach(async () => {
  world = await createPhysicsWorld();
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(50, 1, 50)
      .setTranslation(0, -1, 0)
      .setCollisionGroups(collisionGroups('static')),
  );
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 1, 0));
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(1, 1, 1).setCollisionGroups(collisionGroups('vehicles')),
    body,
  );
  world.step();
});

afterEach(() => {
  world.free();
});

test('a ray reports the distance, point and normal of the first hit', () => {
  const hit = new CastHit();
  expect(castRay(world, ABOVE, DOWN, 100, SOLID, hit)).toBe(true);
  expect(hit.distance).toBeCloseTo(8);
  expect(hit.point.y).toBeCloseTo(2);
  expect(hit.normal.y).toBeCloseTo(1);
  expect(hit.collider).not.toBeNull();
});

test('a ray sees only the layers asked for, and passes through the excluded body', () => {
  const hit = new CastHit();
  castRay(world, ABOVE, DOWN, 100, GROUND, hit);
  expect(hit.distance).toBeCloseTo(10);

  castRay(world, ABOVE, DOWN, 100, SOLID, hit);
  const box = hit.collider?.parent() ?? undefined;
  castRay(world, ABOVE, DOWN, 100, SOLID, hit, box);
  expect(hit.distance).toBeCloseTo(10);
});

test('a miss clears the last hit', () => {
  const hit = new CastHit();
  castRay(world, ABOVE, DOWN, 100, SOLID, hit);
  expect(castRay(world, ABOVE, DOWN, 5, SOLID, hit)).toBe(false);
  expect(hit.collider).toBeNull();
});

test('a swept ball stops when its surface touches', () => {
  const ball = new RAPIER.Ball(0.5);
  const hit = new CastHit();
  // The middle of the ball passes beside the box, but its side does not.
  const start = { x: 1.3, y: 10, z: 0 };
  expect(castShape(world, ball, start, NO_ROTATION, DOWN, 100, SOLID, hit)).toBe(true);
  expect(hit.distance).toBeCloseTo(7.6); // 0.3 m past the edge, so it sinks 0.1 m further.
  expect(hit.point.y).toBeCloseTo(2);
  expect(hit.normal.y).toBeGreaterThan(0);
  expect(castShape(world, ball, start, NO_ROTATION, DOWN, 100, GROUND, hit)).toBe(true);
  expect(hit.distance).toBeCloseTo(9.5);
});
