import { BatchedMesh, type BufferGeometry, Group, type Material, Mesh } from 'three/webgpu';
import { type BuildingFactory, levelAt } from '../../world/buildings/block.ts';
import type { Plot } from '../../world/buildings/plot.ts';

/** Ways to draw the same buildings, to compare what they cost. The game uses `merged`. */
export const WAYS = ['merged', 'batched', 'separate'] as const;

/**
 * Every building as a shape of its own, at the level for where the camera is now: in one
 * `BatchedMesh` per material, or as meshes. Without the simpler shadow shapes that blocks have.
 */
export async function eachBuilding(factory: BuildingFactory, plots: readonly Plot[], way: 'batched' | 'separate', x: number, z: number): Promise<Group> {
  const all = new Group();
  const shapes = new Map<Material, { geometry: BufferGeometry; mesh: Mesh }[]>();
  for (const plot of plots) {
    const distance = Math.max(0, Math.hypot(plot.x - x, plot.z - z) - Math.hypot(plot.width, plot.depth) / 2);
    const group = await factory.build([plot], levelAt(distance));
    for (const child of group.children) {
      if (!(child instanceof Mesh) || child.name === 'shadow') continue;
      const mesh = child as Mesh<BufferGeometry, Material>;
      const { geometry, material } = mesh;
      mesh.castShadow = mesh.name !== 'sign' && mesh.name !== 'decal';
      const own = shapes.get(material) ?? [];
      own.push({ geometry, mesh });
      shapes.set(material, own);
    }
    if (way === 'separate') {
      group.children.filter(({ name }) => name === 'shadow').forEach((shadow) => shadow.removeFromParent());
      all.add(group);
    }
  }
  if (way === 'separate') return all;
  for (const [material, own] of shapes) {
    const total = (of: (geometry: BufferGeometry) => number): number => own.reduce((sum, { geometry }) => sum + of(geometry), 0);
    const batch = new BatchedMesh(own.length, total((g) => g.getAttribute('position').count), total((g) => g.getIndex()?.count ?? 0), material);
    batch.sortObjects = false;
    for (const { geometry, mesh } of own) {
      mesh.parent?.updateMatrixWorld(true);
      batch.setMatrixAt(batch.addInstance(batch.addGeometry(geometry)), mesh.matrixWorld);
      geometry.dispose();
    }
    batch.castShadow = own.some(({ mesh }) => mesh.castShadow);
    batch.receiveShadow = true;
    batch.frustumCulled = false;
    all.add(batch);
  }
  return all;
}
