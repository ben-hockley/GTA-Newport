import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { queryGroups } from '../../src/engine/layers.ts';
import { CastHit, castRay } from '../../src/engine/physics.ts';
import { VIEWS } from '../../src/ui/title/views.ts';
import { buildSite } from '../world/landmarks/site.ts';

/** The district of each place, and something of it that the menu must leave in sight. */
const PLACES: readonly (readonly [view: string, district: string, sight: Vector3])[] = [
  ['buyers-walk', 'centre', new Vector3(66, 10.5, 341)],
  ['station', 'station', new Vector3(-178, 14, -65)],
  ['park-pavilion', 'stowhill', new Vector3(-359, 38, 693)],
];

test.each(PLACES)('%s: the player stands on the ground out of the picture, and the menu leaves the place in sight', async (name, district, sight) => {
  const view = VIEWS.find((each) => each.name === name);
  if (!view) throw new Error(`No view ${name}`);
  const { physics } = await buildSite(district);
  const player = new Vector3(...view.player);
  const hit = new CastHit();
  expect(castRay(physics, player, new Vector3(0, -1, 0), 20, queryGroups('static'), hit), 'ground below the player').toBe(true);
  expect(hit.distance).toBeGreaterThan(0.2);
  expect(hit.distance).toBeLessThan(2.5);

  for (const { eye, target } of [view.from, view.to]) {
    const camera = new PerspectiveCamera(view.fov, 16 / 9, 0.1, 1000);
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    const seen = sight.clone().project(camera);
    expect(seen.z).toBeLessThan(1);
    expect(seen.x).toBeGreaterThan(0);
    expect(seen.x).toBeLessThan(0.8);
    expect(Math.abs(seen.y)).toBeLessThan(0.8);
    const forward = camera.getWorldDirection(new Vector3());
    expect(player.clone().sub(camera.position).dot(forward), 'the player is behind the camera').toBeLessThan(-1);
    expect(castRay(physics, camera.position, new Vector3(0, -1, 0), 20, queryGroups('static'), hit), 'ground below the camera').toBe(true);
    expect(hit.distance).toBeGreaterThan(1);
  }
}, 60_000);
