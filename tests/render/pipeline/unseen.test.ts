import { BoxGeometry, BufferAttribute, Group, Mesh, MeshStandardNodeMaterial, Scene } from 'three/webgpu';
import { expect, test } from 'vitest';
import { Unseen } from '../../../src/render/pipeline/unseen.ts';

/** Names of the meshes that would be compiled. */
function visible(scene: Scene): string[] {
  const names: string[] = [];
  scene.traverseVisible((object) => {
    if (object instanceof Mesh) names.push(object.name);
  });
  return names.sort();
}

function mesh(name: string, material: MeshStandardNodeMaterial, geometry = new BoxGeometry()): Mesh {
  const made = new Mesh(geometry, material);
  made.name = name;
  return made;
}

test('shows one hidden mesh of each kind, and hides them again', () => {
  const [stone, glass, steel] = [new MeshStandardNodeMaterial(), new MeshStandardNodeMaterial(), new MeshStandardNodeMaterial()];
  const scene = new Scene();
  const far = new Group();
  far.visible = false;
  far.add(mesh('more stone', stone), mesh('glass', glass), mesh('more glass', glass));
  const steelwork = mesh('steel', steel);
  steelwork.visible = false;
  scene.add(mesh('stone', stone), far, steelwork);

  const unseen = new Unseen();
  expect(unseen.show(scene, () => visible(scene))).toEqual(['glass', 'steel', 'stone']);
  expect(visible(scene)).toEqual(['stone']);
  expect(far.children.every((child) => child.visible)).toBe(true);
  // Not twice.
  expect(unseen.show(scene, () => visible(scene))).toEqual(['stone']);
});

test('other kinds of numbers need another shader', () => {
  const material = new MeshStandardNodeMaterial();
  const small = new BoxGeometry();
  small.setAttribute('normal', new BufferAttribute(new Int8Array(24 * 4), 4, true));
  const scene = new Scene();
  const hidden = mesh('small numbers', material, small);
  hidden.visible = false;
  scene.add(mesh('large numbers', material), hidden);
  expect(new Unseen().show(scene, () => visible(scene))).toEqual(['large numbers', 'small numbers']);
});

test('hides them again after an error', () => {
  const scene = new Scene();
  const hidden = mesh('hidden', new MeshStandardNodeMaterial());
  hidden.visible = false;
  scene.add(hidden);
  expect(() => new Unseen().show(scene, () => { throw new Error('no'); })).toThrow('no');
  expect(hidden.visible).toBe(false);
});
