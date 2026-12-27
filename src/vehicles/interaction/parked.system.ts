import type { StreamedChunk, System, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { HANDLING } from '../physics/handling.ts';
import { type Bay, BAYS } from './bays.ts';

const GROUND = queryGroups('static');
const TAKEN = queryGroups('vehicles');
const DOWN = { x: 0, y: -1, z: 0 };
const isIn = ({ minX, minZ, size }: StreamedChunk, { x, z }: Readonly<{ x: number; z: number }>): boolean =>
  x >= minX && x < minX + size && z >= minZ && z < minZ + size;

/**
 * Metres that a wheel may be off the slope that the others are on. A wall is higher. The paving of the next chunk may
 * not be there yet, which makes 0.1. `tests/world/districts/parking.test.ts` looks at every bay far more closely.
 */
const UNEVEN = 0.25;
/** Steepest slope to park on. */
const STEEP = 0.25;

/** Whether all four wheels of a model would stand on one even slope. `y` is about the height of the ground. */
export function standsLevel(physics: World['physics'], { model, x, y, z, heading }: Omit<Bay, 'locked'>, hit = new CastHit()): boolean {
  const handling = HANDLING.get(model);
  if (!handling) return false;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const [along, aside] = [handling.wheelbase / 2, Math.max(handling.track.front, handling.track.rear) / 2];
  const heights: number[] = [];
  for (const [a, b] of [[along, -aside], [along, aside], [-along, -aside], [-along, aside]] as const) {
    if (!castRay(physics, { x: x + sin * a + cos * b, y: y + 1.6, z: z - cos * a + sin * b }, DOWN, 3.2, GROUND, hit)) return false;
    heights.push(hit.point.y);
  }
  const [frontLeft = 0, frontRight = 0, rearLeft = 0, rearRight = 0] = heights;
  const uneven = Math.max(Math.abs(frontLeft + rearRight - frontRight - rearLeft) / 2, Math.abs((frontLeft + frontRight + rearLeft + rearRight) / 4 - y));
  const slope = Math.max(Math.abs(frontLeft + frontRight - rearLeft - rearRight) / (4 * along), Math.abs(frontLeft + rearLeft - frontRight - rearRight) / Math.max(4 * aside, 1));
  return uneven < UNEVEN && slope < STEEP;
}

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
    // Better an empty bay than a car that hangs over a wall.
    if (!standsLevel(world.physics, { ...bay, y }, this.#hit)) return;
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
