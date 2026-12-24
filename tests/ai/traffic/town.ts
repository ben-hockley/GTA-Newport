/** Newport's roads with traffic on them, without a page. */
import RAPIER from '@dimforge/rapier3d-compat';
import nav from '../../../data/generated/nav/lanes.json';
import roads from '../../../data/map/roads.json';
import type { Car } from '../../../src/ai/traffic/car.ts';
import { Network } from '../../../src/ai/traffic/network.ts';
import { Simulation, type Surroundings } from '../../../src/ai/traffic/simulation.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { signalState } from '../../../src/world/props/streets.ts';
import type { LaneFile } from '../../../tools/roads/types.ts';

export const createNetwork = (): Network =>
  new Network(nav as unknown as LaneFile, new Set(roads.roads.filter((road) => (road.centralReserve ?? 0) > 0).map(({ id }) => id)));

export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export class Town {
  readonly physics: RAPIER.World;
  readonly fleet: Fleet;
  readonly simulation: Simulation;
  seconds = 0;
  readonly outside: { -readonly [K in keyof Surroundings]: Surroundings[K] } = {
    signal: (signal) => signalState(signal, this.seconds),
    crossing: () => false,
    gather: () => undefined,
  };

  private constructor(physics: RAPIER.World, network: Network, seed: number) {
    this.physics = physics;
    let last = 1;
    this.fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
    this.simulation = new Simulation(network, this.fleet, this.outside, randomFrom(seed));
  }

  /** `solid` adds the roads to the physics. Without them cars may only follow their lines. */
  static async create(network: Network, seed = 1, solid = false): Promise<Town> {
    const town = new Town(await createPhysicsWorld(), network, seed);
    if (solid) {
      const { mesh } = await import('../../world/roads/data.ts');
      const body = town.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      body.userData = { surface: 'asphalt' };
      for (const layer of mesh.layers.keys()) {
        const { positions, index } = mesh.shape(layer);
        town.physics.createCollider(
          RAPIER.ColliderDesc.trimesh(Float32Array.from(positions), Uint32Array.from(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')),
          body,
        );
      }
      town.physics.step();
    }
    return town;
  }

  run(seconds: number, each?: () => void): void {
    const steps = Math.round(seconds / FIXED_STEP);
    for (let i = 0; i < steps; i++) {
      this.seconds += FIXED_STEP;
      this.simulation.step(FIXED_STEP);
      this.fleet.step(FIXED_STEP);
      this.physics.step();
      this.fleet.settle();
      each?.();
    }
  }
}

/** Metres by which two cars overlap, or less than 0. */
export function overlap(a: Car, b: Car): number {
  const axes = [a, b].map(({ vehicle: { rotation: { x, y, z, w } } }) => {
    const [fx, fz] = [-2 * (x * z + w * y), -(1 - 2 * (x * x + y * y))];
    const size = Math.hypot(fx, fz);
    return [fx / size, fz / size] as const;
  });
  const [dx, dy, dz] = [b.vehicle.position.x - a.vehicle.position.x, b.vehicle.position.y - a.vehicle.position.y, b.vehicle.position.z - a.vehicle.position.z];
  if (Math.abs(dy) > 2 || Math.hypot(dx, dz) > a.half + b.half + 2) return -1;
  let least = Infinity;
  for (const [fx, fz] of axes) {
    for (const [ux, uz] of [[fx, fz], [-fz, fx]] as const) {
      let reach = 0;
      [a, b].forEach((car, i) => {
        const [gx, gz] = axes[i] ?? [0, 0];
        reach += Math.abs(gx * ux + gz * uz) * car.half + Math.abs(-gz * ux + gx * uz) * (car.size.width / 2);
      });
      least = Math.min(least, reach - Math.abs(dx * ux + dz * uz));
    }
  }
  return least;
}
