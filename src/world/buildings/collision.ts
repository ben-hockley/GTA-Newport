import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { collisionGroups } from '../../engine/layers.ts';
import { generateBuilding } from './generate.ts';
import { placementOf } from './merge.ts';
import type { Plot, Solid } from './plot.ts';

/** One fixed body for all these buildings. Remove it with `physics.removeRigidBody`. */
export function addBuildings(physics: PhysicsWorld, plots: readonly Plot[]): RigidBody {
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const groups = collisionGroups('static');
  for (const plot of plots) {
    for (const solid of solidsOf(plot)) {
      const desc = describe(plot, solid);
      if (desc) physics.createCollider(desc.setCollisionGroups(groups), body);
    }
  }
  return body;
}

/** What a building is solid like. Works without the kit, because it needs no detail. */
export const solidsOf = (plot: Plot): Solid[] => generateBuilding(plot, 3, new Map()).solids;

function describe(plot: Plot, solid: Solid): RAPIER.ColliderDesc | null {
  const { right, out, origin } = placementOf(plot);
  const world = (x: number, y: number, z: number): [number, number, number] => [
    origin[0] + right[0] * x + out[0] * z,
    origin[1] + y,
    origin[2] + right[1] * x + out[1] * z,
  ];
  if (solid.shape === 'hull') {
    const points = new Float32Array(solid.points.length);
    for (let i = 0; i < points.length; i += 3) points.set(world(solid.points[i] ?? 0, solid.points[i + 1] ?? 0, solid.points[i + 2] ?? 0), i);
    return RAPIER.ColliderDesc.convexHull(points);
  }
  const { min, max } = solid;
  const [x, y, z] = world((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  // A box looks the same turned by half a circle, so the plot's own turn will do.
  return RAPIER.ColliderDesc.cuboid((max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2)
    .setTranslation(x, y, z)
    .setRotation({ x: 0, y: Math.sin(plot.turn / 2), z: 0, w: Math.cos(plot.turn / 2) });
}
