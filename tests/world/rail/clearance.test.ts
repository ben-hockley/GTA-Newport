import RAPIER from '@dimforge/rapier3d-compat';
import { expect, it } from 'vitest';
import { queryGroups } from '../../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { addRailway, railway } from './site.ts';

it('leaves room for a train on all four tracks: at platforms, on bridges and in the tunnel', async () => {
  const physics = await createPhysicsWorld();
  addRailway(physics);
  physics.step();
  // As wide and high as a car, a hand above the rails.
  const box = new RAPIER.Cuboid(1.41, 1.75, 0.25);
  const place = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
  const blocked: string[] = [];
  railway.tracks.forEach((path, track) => {
    for (let s = railway.map.from + 5; s < railway.map.to - 5; s += 0.5) {
      const { x, y, z, tx, tz } = path.at(s, place);
      const half = Math.atan2(-tx, -tz) / 2;
      if (physics.intersectionWithShape({ x, y: y + 2.3, z }, { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, box, undefined, queryGroups('static'))) blocked.push(`track ${String(track)} at ${s.toFixed(0)}: ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  });
  expect(blocked).toEqual([]);
});
