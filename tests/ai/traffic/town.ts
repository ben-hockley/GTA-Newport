/** Newport's roads with traffic on them, without a page. */
import RAPIER from '@dimforge/rapier3d-compat';
import nav from '../../../data/generated/nav/lanes.json';
import places from '../../../data/generated/nav/places.json';
import districts from '../../../data/map/districts.json';
import landmarks from '../../../data/map/landmarks.json';
import rail from '../../../data/map/rail.json';
import river from '../../../data/map/river.json';
import roads from '../../../data/map/roads.json';
import type { Car } from '../../../src/ai/traffic/car.ts';
import { Demand } from '../../../src/ai/traffic/demand.ts';
import { roadModels, SIZES } from '../../../src/ai/traffic/models.ts';
import { Network } from '../../../src/ai/traffic/network.ts';
import { Parking } from '../../../src/ai/traffic/parking.ts';
import { Population, type View } from '../../../src/ai/traffic/population.ts';
import { Simulation, type Surroundings } from '../../../src/ai/traffic/simulation.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { signalState } from '../../../src/engine/signals.ts';
import type { MapData } from '../../../tools/map/types.ts';
import type { LaneFile, PlaceFile } from '../../../tools/roads/types.ts';

export const createNetwork = (): Network =>
  new Network(nav as unknown as LaneFile, new Set(roads.roads.filter((road) => (road.centralReserve ?? 0) > 0).map(({ id }) => id)));

export const createDemand = (network: Network): Demand =>
  new Demand(network, { landmarks: landmarks.landmarks, river, districts, roads, rail } as unknown as MapData);

export const createParking = (network: Network): Parking => new Parking(network, places as unknown as PlaceFile);

/** Somebody who stands there and looks around slowly. Nothing is ever hidden from them. */
export class Watcher implements View {
  x: number;
  z: number;
  playerX: number;
  playerZ: number;
  speed = 0;
  angle = 0;

  constructor(x: number, z: number) {
    this.x = this.playerX = x;
    this.z = this.playerZ = z;
  }

  frames(x: number, _: number, z: number): boolean {
    const [dx, dz] = [x - this.x, z - this.z];
    return dx * Math.cos(this.angle) + dz * Math.sin(this.angle) > 0.6 * Math.hypot(dx, dz);
  }

  hides(): boolean {
    return false;
  }
}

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
  population: Population | undefined;
  watcher: Watcher | undefined;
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

  /** Fills the roads around someone. Without `solid` roads no car may be in full physics, so the player is far away. */
  fill(watcher: Watcher, hours: number, seed: number): Population {
    const { network } = this.simulation;
    const parking = createParking(network);
    this.simulation.parking = parking;
    this.simulation.hooks.end = (car) => { this.simulation.remove(car); };
    const population = new Population(this.simulation, createDemand(network), parking, roadModels(this.fleet.models), randomFrom(seed));
    population.hours = hours;
    this.population = population;
    this.watcher = watcher;
    return population;
  }

  /** Cars that stand by the kerb and do not belong to the traffic, as `src/vehicles/interaction/bays.ts` has them. */
  stand(cars: readonly (readonly [model: string, x: number, y: number, z: number, heading: number])[]): void {
    const standing = cars.map(([model, x, y, z, heading]) => this.fleet.spawn(model, { x, y: y + 0.05, z }, heading));
    this.outside.gather = (things, dt): void => {
      for (const { entity, model, position, rotation: { x, y, z, w } } of standing) {
        const size = SIZES.get(model);
        if (size) things.add(entity, 'vehicle', position, 0, 0, size.length / 2, size.width / 2, -2 * (x * z + w * y), -(1 - 2 * (x * x + y * y)), dt);
      }
    };
  }

  /** The physics world is outside JavaScript's memory. */
  dispose(): void {
    this.physics.free();
  }

  run(seconds: number, each?: () => void): void {
    const steps = Math.round(seconds / FIXED_STEP);
    for (let i = 0; i < steps; i++) {
      this.seconds += FIXED_STEP;
      if (this.watcher) this.population?.step(this.watcher);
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
