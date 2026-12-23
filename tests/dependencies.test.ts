import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { init as initRecast, NavMesh } from 'recast-navigation';
import { REVISION } from 'three/webgpu';
import { expect, test } from 'vitest';

test('three, Rapier and recast-navigation are pinned to exact versions', () => {
  const { dependencies } = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  ) as { dependencies: Record<string, string> };

  expect(dependencies).toMatchObject({
    three: '0.188.0',
    '@dimforge/rapier3d-compat': '0.21.0',
    'recast-navigation': '0.44.0',
  });
  expect(REVISION).toBe('188');
});

test('Rapier loads and a body falls along -y', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 10, 0));
  world.createCollider(RAPIER.ColliderDesc.ball(0.5), body); // gives the body its mass
  for (let i = 0; i < 60; i++) world.step();
  expect(body.translation().y).toBeLessThan(6);
  world.free();
});

test('recast-navigation loads', async () => {
  await initRecast();
  const navMesh = new NavMesh();
  expect(navMesh.getMaxTiles()).toBe(0);
  navMesh.destroy();
});
