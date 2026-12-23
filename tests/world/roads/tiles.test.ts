import { BufferAttribute, BufferGeometry, Sphere } from 'three/webgpu';
import { expect, test } from 'vitest';
import { cutIntoTiles } from '../../../src/world/roads/tiles.ts';
import { mesh } from './data.ts';

test('tiles hold every triangle once, inside their bounds', () => {
  const { positions, index } = mesh.shape('asphalt');
  const whole = new BufferGeometry();
  whole.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  whole.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
  const tiles = cutIntoTiles(whole);
  expect(tiles.length).toBeLessThanOrEqual(60);
  expect(tiles.reduce((sum, tile) => sum + (tile.index?.count ?? 0), 0)).toBe(index.length);
  for (const { index: own, boundingSphere } of tiles) {
    for (let i = 0; i < (own?.count ?? 0); i += 97) {
      const at = (own?.getX(i) ?? 0) * 3;
      const [x, y, z] = [positions[at] ?? NaN, positions[at + 1] ?? NaN, positions[at + 2] ?? NaN];
      const { center, radius } = boundingSphere ?? new Sphere();
      expect(Math.hypot(x - center.x, y - center.y, z - center.z)).toBeLessThanOrEqual(radius + 0.01);
    }
  }
});
