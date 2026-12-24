import type { Vehicle } from '../../engine/vehicles.ts';
import type { VehicleLook, VehicleRenderer } from './renderer.ts';

/**
 * How the rest of `src/vehicles/` changes the way a vehicle looks:
 *
 *     const look = visuals.of(vehicle);
 *     if (look) look.open['door-front-right'] = 0.6;
 *
 * Undefined until the first frame in which the vehicle is drawn.
 */
class Visuals {
  #renderer: VehicleRenderer | undefined;

  /** Called by the system that draws them. */
  provide(renderer: VehicleRenderer | undefined): void {
    this.#renderer = renderer;
  }

  of(vehicle: Vehicle): VehicleLook | undefined {
    return this.#renderer?.of(vehicle);
  }
}

export const visuals = new Visuals();
