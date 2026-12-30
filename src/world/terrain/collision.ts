import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import type { BufferGeometry } from 'three/webgpu';
import { collisionGroups } from '../../engine/layers.ts';
import { AROUND, floorAt, open } from '../rail/portals.ts';
import type { HeightField } from './heights.ts';

/**
 * Rapier loses about half of the vertical rays that run exactly along a line of the grid, and the
 * lines are at whole metres, where people put things. A shift too small to notice avoids that.
 */
const NUDGE = 0.003;

/**
 * The hill over the railway's tunnel. A height field can have no hole, so there it is lowered below the tracks, and this
 * stands in for the squares that changed, except those that the tunnel's mouths leave open.
 */
function shell({ shape, sample }: { shape: HeightField['shape']; sample: (column: number, row: number) => number }): { points: Float32Array; index: Uint32Array } {
  const { minX, minZ, step } = shape;
  const points: number[] = [];
  const index: number[] = [];
  const known = new Map<number, number>();
  const corner = (column: number, row: number): number => {
    const key = column + row * shape.columns;
    const found = known.get(key) ?? points.length / 3;
    if (!known.has(key)) {
      points.push(minX + column * step, sample(column, row), minZ + row * step);
      known.set(key, found);
    }
    return found;
  };
  for (let row = AROUND.row[0]; row < AROUND.row[1]; row++) {
    for (let column = AROUND.column[0]; column < AROUND.column[1]; column++) {
      const lowered = [[0, 0], [1, 0], [0, 1], [1, 1]].some(([i = 0, j = 0]) => floorAt(column + i, row + j) !== undefined);
      if (!lowered || open(column, row)) continue;
      const [nw, ne, sw, se] = [corner(column, row), corner(column + 1, row), corner(column, row + 1), corner(column + 1, row + 1)];
      index.push(nw, sw, ne, ne, sw, se);
    }
  }
  return { points: Float32Array.from(points), index: Uint32Array.from(index) };
}

/** One height field for the whole map, because wheels would catch on the seams between several. */
export function addGround(physics: PhysicsWorld, field: HeightField, walls: BufferGeometry): RigidBody {
  const { shape, values } = field;
  const { columns, rows, step, minX, minZ } = shape;
  // Rapier stores heights column by column: all the samples from north to south, then the next to the east.
  const heights = new Float32Array(values.length);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i++) heights[column * rows + row] = values[i] ?? 0;
  }
  for (let column = AROUND.column[0]; column <= AROUND.column[1]; column++) {
    for (let row = AROUND.row[0]; row <= AROUND.row[1]; row++) {
      const low = floorAt(column, row);
      if (low !== undefined) heights[column * rows + row] = low;
    }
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
  const hill = shell({ shape, sample: (column, row) => field.sample(column, row) });
  physics.createCollider(RAPIER.ColliderDesc.trimesh(hill.points, hill.index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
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
