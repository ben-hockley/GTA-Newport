/** Makes the ground and the structures of a district solid, one chunk at a time. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { collisionGroups } from '../../engine/layers.ts';
import { chunkIndex } from '../streaming/grid.ts';
import type { Near } from './built.ts';
import type { Paving } from './types.ts';

const SURFACE: Record<Paving, 'asphalt' | 'paving' | 'grass'> = {
  'asphalt-worn': 'asphalt',
  'paving-slabs': 'paving',
  'paving-granite': 'paving',
  'block-paving': 'paving',
  'granite-setts': 'paving',
  grass: 'grass',
};

/** What the player stands on in one chunk. `chunk` is its number in the grid of `../streaming/grid.ts`. */
export function addSolids(physics: PhysicsWorld, { ground, blocks }: Pick<Near, 'ground' | 'blocks'>, chunk: number): RigidBody[] {
  const bodies: RigidBody[] = [];
  const kinds = new Map<string, { points: number[]; index: number[] }>();
  for (const { paving, tiles, position, index } of ground) {
    for (const tile of tiles) {
      if (tile.chunk !== chunk || tile.count === 0) continue;
      const kind = kinds.get(SURFACE[paving]) ?? { points: [], index: [] };
      kinds.set(SURFACE[paving], kind);
      const known = new Map<number, number>();
      for (let i = tile.start; i < tile.start + tile.count; i++) {
        const corner = index[i] ?? 0;
        let at = known.get(corner);
        if (at === undefined) {
          at = kind.points.length / 3;
          known.set(corner, at);
          kind.points.push(position[corner * 3] ?? 0, position[corner * 3 + 1] ?? 0, position[corner * 3 + 2] ?? 0);
        }
        kind.index.push(at);
      }
    }
  }
  for (const [surface, { points, index }] of kinds) {
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    body.userData = { surface };
    // Pavings meet at the same corners. Joined, wheels do not catch on the edges between them.
    const flags = RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES | RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES;
    physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(points), Uint32Array.from(index), flags).setCollisionGroups(collisionGroups('static')), body);
    bodies.push(body);
  }
  const own = blocks.filter(({ x, z }) => chunkIndex(x, z) === chunk);
  if (own.length > 0) {
    // One collider for all blocks: Rapier's JavaScript side goes through every collider in every step.
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    body.userData = { surface: 'concrete' };
    const shapes = own.map(({ hx, hy, hz }) => new RAPIER.Cuboid(hx, hy, hz));
    const turns = own.map(({ turn: [x, y, z, w] }) => ({ x, y, z, w }));
    physics.createCollider(RAPIER.ColliderDesc.compound(shapes, own.map(({ x, y, z }) => ({ x, y, z })), turns).setCollisionGroups(collisionGroups('static')), body);
    bodies.push(body);
  }
  return bodies;
}
