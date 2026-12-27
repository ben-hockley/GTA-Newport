import { BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { expect, test } from 'vitest';
import { Chosen } from '../../../src/world/landmarks/chosen.ts';

function pieces(): { chosen: Chosen; drawn: () => number[]; version: () => number } {
  const mesh = new Mesh(new BufferGeometry(), new MeshBasicNodeMaterial());
  const chosen = new Chosen(mesh, Uint32Array.of(0, 1, 2, 3, 4, 5), new Map([['a', { start: 0, count: 3 }], ['b', { start: 3, count: 3 }]]));
  const index = (): NonNullable<BufferGeometry['index']> => {
    if (!mesh.geometry.index) throw new Error('no index');
    return mesh.geometry.index;
  };
  return { chosen, drawn: () => [...index().array].slice(0, mesh.geometry.drawRange.count), version: () => index().version };
}

test('draws the chosen pieces', () => {
  const { chosen, drawn } = pieces();
  expect(chosen.mesh.visible).toBe(false);
  chosen.choose(['b']);
  expect(chosen.mesh.visible).toBe(true);
  expect(drawn()).toEqual([3, 4, 5]);
  chosen.choose(['b', 'a']);
  expect(drawn()).toEqual([3, 4, 5, 0, 1, 2]);
  chosen.choose([]);
  expect(chosen.mesh.visible).toBe(false);
  chosen.choose(['b', 'a']);
  expect(chosen.mesh.visible).toBe(true);
  expect(drawn()).toEqual([3, 4, 5, 0, 1, 2]);
});

test('sends nothing to the graphics card while the choice of its own pieces stays the same', () => {
  const { chosen, version } = pieces();
  chosen.choose(['a']);
  const sent = version();
  chosen.choose(['a']);
  chosen.choose(['a', 'of another mesh']);
  expect(version()).toBe(sent);
  chosen.choose(['b']);
  expect(version()).toBe(sent + 1);
});

test('is not marked as dynamic, because three.js would send all of it for every pass', () => {
  const { chosen } = pieces();
  expect(chosen.mesh.geometry.index?.usage).not.toBe(DynamicDrawUsage);
});
