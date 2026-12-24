import type { StreamedChunk, System, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { type Bay, BAYS } from './bays.ts';

const GROUND = queryGroups('static');
const TAKEN = queryGroups('vehicles');
const DOWN = { x: 0, y: -1, z: 0 };
const isIn = ({ minX, minZ, size }: StreamedChunk, { x, z }: Readonly<{ x: number; z: number }>): boolean =>
  x >= minX && x < minX + size && z >= minZ && z < minZ + size;

/** Puts parked cars into their bays when the ground under them is there, and takes them away before it goes. */
class ParkedCars implements System {
  readonly #cars = new Map<Bay, Vehicle>();
  readonly #hit = new CastHit();
  #stop: (() => void)[] = [];

  init(world: World): void {
    this.#stop = [
      world.events.on('chunkLoaded', ({ chunk }) => {
        for (const bay of BAYS) if (isIn(chunk, bay) && !this.#cars.has(bay)) this.#park(world, bay);
      }),
      world.events.on('chunkUnloaded', ({ chunk }) => {
        // Wherever it is by now, and never with someone in it.
        for (const [bay, car] of this.#cars) {
          if (!isIn(chunk, car.position) || car.occupants.some((occupant) => occupant !== null)) continue;
          vehicles.remove(car.entity);
          this.#cars.delete(bay);
        }
      }),
    ];
  }

  #park(world: World, bay: Bay): void {
    const from = { x: bay.x, y: bay.y + 1.6, z: bay.z };
    // Pages without streets announce chunks too.
    if (!castRay(world.physics, from, DOWN, 2.6, GROUND, this.#hit)) return;
    const { y } = this.#hit.point;
    if (castRay(world.physics, from, DOWN, from.y - y, TAKEN, this.#hit)) return;
    const car = vehicles.spawn(bay.model, { x: bay.x, y: y + 0.02, z: bay.z }, bay.heading);
    car.locked = bay.locked;
    this.#cars.set(bay, car);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#cars.clear();
  }
}

systems.register({ id: 'vehicles/parked', order: SystemOrder.vehicles + 20, create: () => new ParkedCars() });
