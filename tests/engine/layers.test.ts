import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { collisionGroups, Layer, type LayerName, queryGroups } from '../../src/engine/layers.ts';

const layers = Object.keys(Layer) as LayerName[];

beforeAll(async () => {
  await RAPIER.init();
});

/** Drops a ball of one layer onto a floor of another, and says whether it landed. */
function lands(ball: LayerName, floor: LayerName): boolean {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.5, 5).setCollisionGroups(collisionGroups(floor)));
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 2, 0));
  world.createCollider(RAPIER.ColliderDesc.ball(0.5).setCollisionGroups(collisionGroups(ball)), body);
  for (let i = 0; i < 120; i++) world.step();
  const landed = body.translation().y > 0;
  world.free();
  return landed;
}

test('Rapier collides the pairs of layers that should touch, and no others', () => {
  const touching = layers.flatMap((a, i) =>
    layers.slice(i).filter((b) => lands(a, b)).map((b) => `${a}-${b}`),
  );
  expect(touching).toEqual([
    'static-vehicles',
    'static-characters',
    'static-ragdolls',
    'static-projectiles',
    'vehicles-vehicles',
    'vehicles-characters',
    'vehicles-ragdolls',
    'vehicles-projectiles',
    'vehicles-triggers',
    'vehicles-water',
    'characters-characters',
    'characters-projectiles',
    'characters-triggers',
    'characters-water',
    'ragdolls-ragdolls',
    'ragdolls-projectiles',
    'ragdolls-water',
    'projectiles-water',
  ]);
});

test('a ray cast hits only the layers it asks for', () => {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  layers.forEach((layer, i) => {
    world.createCollider(
      RAPIER.ColliderDesc.ball(0.4).setTranslation(0, 0, -i - 1).setCollisionGroups(collisionGroups(layer)),
    );
  });
  world.step();
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const firstHit = (...wanted: LayerName[]): string | undefined => {
    const hit = world.castRay(ray, 100, true, undefined, queryGroups(...wanted));
    return hit ? layers[Math.round(-hit.collider.translation().z) - 1] : undefined;
  };
  for (const layer of layers) expect(firstHit(layer)).toBe(layer);
  expect(firstHit('water', 'characters')).toBe('characters');
  expect(firstHit()).toBeUndefined();
  world.free();
});
