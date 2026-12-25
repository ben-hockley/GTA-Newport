import type { Box3 } from 'three/webgpu';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { LoosePart } from './catalogue.ts';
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

  /** Copies the size and place of a part on its car to `out`. Returns false if nothing is known about it. */
  boxOf(vehicle: Vehicle, part: LoosePart, out: Box3): boolean {
    const box = this.#renderer?.boxOf(vehicle, part);
    if (box) out.copy(box);
    return box !== undefined;
  }
}

export const visuals = new Visuals();
