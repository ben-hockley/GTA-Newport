/** What the buildings of a chunk are solid like. Worked out in a worker, and made into colliders here. */
import RAPIER, { type Collider, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { collisionGroups } from '../../engine/layers.ts';
import { solidsOf } from '../buildings/collision.ts';
import { placementOf } from '../buildings/merge.ts';
import type { Plot } from '../buildings/plot.ts';

/** Buildings in one collider. More take longer to add at once, and fewer make every physics step slower. */
const GROUP = 25;
/** Numbers for each box: its middle, half its size, and its turn. */
const BOX = 7;

/** A few buildings that become one collider, in world metres. */
export interface SolidGroup {
  boxes: Float32Array<ArrayBuffer>;
  /** Corners of all convex shapes, x, y and z in turn. */
  points: Float32Array<ArrayBuffer>;
  /** Where the corners of each shape end in `points`. */
  ends: Uint32Array<ArrayBuffer>;
}

export function solidGroups(plots: readonly Plot[]): SolidGroup[] {
  return Array.from({ length: Math.ceil(plots.length / GROUP) }, (_, i) => groupOf(plots.slice(i * GROUP, (i + 1) * GROUP))).filter(({ boxes, ends }) => boxes.length + ends.length > 0);
}

function groupOf(plots: readonly Plot[]): SolidGroup {
  const boxes: number[] = [];
  const points: number[] = [];
  const ends: number[] = [];
  for (const plot of plots) {
    const { right, out, origin } = placementOf(plot);
    const add = (to: number[], x: number, y: number, z: number): void => {
      to.push(origin[0] + right[0] * x + out[0] * z, origin[1] + y, origin[2] + right[1] * x + out[1] * z);
    };
    for (const solid of solidsOf(plot)) {
      if (solid.shape === 'box') {
        const { min, max } = solid;
        add(boxes, (min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
        // A box looks the same turned by half a circle, so the plot's own turn will do.
        boxes.push((max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2, plot.turn);
      } else {
        for (let i = 0; i < solid.points.length; i += 3) add(points, solid.points[i] ?? 0, solid.points[i + 1] ?? 0, solid.points[i + 2] ?? 0);
        ends.push(points.length);
      }
    }
  }
  return { boxes: Float32Array.from(boxes), points: Float32Array.from(points), ends: Uint32Array.from(ends) };
}

/** What a worker hands over instead of copying. */
export const solidBuffers = (groups: readonly SolidGroup[]): ArrayBuffer[] => groups.flatMap(({ boxes, points, ends }) => [boxes.buffer, points.buffer, ends.buffer]);

/**
 * One collider for the whole group. Rapier's JavaScript side goes through every collider in every step, so
 * one for each wall and roof cost more than the physics itself.
 */
export function addGroup(physics: PhysicsWorld, { boxes, points, ends }: SolidGroup): Collider {
  const shapes: RAPIER.Shape[] = [];
  const places: RAPIER.Vector[] = [];
  const turns: RAPIER.Rotation[] = [];
  for (let i = 0; i < boxes.length; i += BOX) {
    const [x = 0, y = 0, z = 0, width = 0, height = 0, depth = 0, turn = 0] = boxes.subarray(i, i + BOX);
    shapes.push(new RAPIER.Cuboid(width, height, depth));
    places.push({ x, y, z });
    turns.push({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) });
  }
  let start = 0;
  for (const end of ends) {
    shapes.push(new RAPIER.ConvexPolyhedron(points.slice(start, end), null));
    places.push({ x: 0, y: 0, z: 0 });
    turns.push({ x: 0, y: 0, z: 0, w: 1 });
    start = end;
  }
  return physics.createCollider(RAPIER.ColliderDesc.compound(shapes, places, turns).setCollisionGroups(collisionGroups('static')));
}
