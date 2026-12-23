import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import type { BufferGeometry } from 'three/webgpu';
import { collisionGroups } from '../../engine/layers.ts';
import type { HeightField } from './heights.ts';

/**
 * Rapier loses about half of the vertical rays that run exactly along a line of the grid, and the
 * lines are at whole metres, where people put things. A shift too small to notice avoids that.
 */
const NUDGE = 0.003;

/** One height field for the whole map, because wheels would catch on the seams between several. */
export function addGround(physics: PhysicsWorld, { shape, values }: HeightField, walls: BufferGeometry): RigidBody {
  const { columns, rows, step, minX, minZ } = shape;
  // Rapier stores heights column by column: all the samples from north to south, then the next to the east.
  const heights = new Float32Array(values.length);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i++) heights[column * rows + row] = values[i] ?? 0;
  }
  const width = (columns - 1) * step;
  const depth = (rows - 1) * step;
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  physics.createCollider(
    RAPIER.ColliderDesc.heightfield(
      rows - 1,
      columns - 1,
      heights,
      { x: width, y: 1, z: depth },
      RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES,
    )
      .setTranslation(minX + width / 2 + NUDGE, 0, minZ + depth / 2 + NUDGE)
      .setCollisionGroups(collisionGroups('static')),
    body,
  );
  const index = walls.getIndex();
  if (index) {
    physics.createCollider(
      RAPIER.ColliderDesc.trimesh(
        Float32Array.from(walls.getAttribute('position').array),
        Uint32Array.from(index.array),
      ).setCollisionGroups(collisionGroups('static')),
      body,
    );
  }
  return body;
}
