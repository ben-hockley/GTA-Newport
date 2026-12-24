import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { Fleet } from './fleet.ts';

let fleet: Fleet | undefined;

/** Pushes the vehicles, after everyone has set their controls. */
class VehiclePhysics implements System {
  #unsubscribe: (() => void) | undefined;

  init(world: World): void {
    const own = new Fleet(world);
    fleet = own;
    vehicles.provide(own);
    this.#unsubscribe = world.events.on('weatherChanged', ({ roadGrip }) => {
      own.roadGrip = roadGrip;
    });
  }

  fixedUpdate(dt: number): void {
    fleet?.step(dt);
  }

  dispose(): void {
    this.#unsubscribe?.();
    vehicles.provide(undefined);
    fleet?.dispose();
    fleet = undefined;
  }
}

/** Notes where the physics step has taken them. */
class VehicleResults implements System {
  init(): void {
    // The other system has made the fleet.
  }

  fixedUpdate(): void {
    fleet?.settle();
  }

  dispose(): void {
    // The other system owns the fleet.
  }
}

systems.register({ id: 'vehicles/physics', order: SystemOrder.vehicles + 50, create: () => new VehiclePhysics() });
systems.register({ id: 'vehicles/results', order: SystemOrder.physics + 10, create: () => new VehicleResults() });
