/** Doors that swing by themselves, after someone has let go of them. */
import { sounds } from '../../engine/sounds.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { OpeningPart } from '../visual/catalogue.ts';
import { visuals } from '../visual/visuals.ts';

/** Seconds that a door takes to fall shut. */
const SWING = 0.45;

interface Swing {
  readonly vehicle: Vehicle;
  readonly part: OpeningPart;
  open: number;
  wait: number;
}

export class Doors {
  #swings: Swing[] = [];

  /** Moves a door that someone holds. */
  set(vehicle: Vehicle, part: OpeningPart, open: number): void {
    if (this.#swings.length > 0) this.#swings = this.#swings.filter((each) => each.vehicle !== vehicle || each.part !== part);
    const look = visuals.of(vehicle);
    if (look) look.open[part] = open;
  }

  /** Lets go of a door that is this far open. It falls shut after a while. */
  drop(vehicle: Vehicle, part: OpeningPart, open: number, wait: number): void {
    if (open <= 0) return;
    this.set(vehicle, part, open);
    this.#swings.push({ vehicle, part, open, wait });
  }

  fixedUpdate(dt: number): void {
    if (this.#swings.length === 0) return;
    for (const swing of this.#swings) {
      swing.wait -= dt;
      if (swing.wait > 0) continue;
      swing.open = Math.max(0, swing.open - dt / SWING);
      const look = visuals.of(swing.vehicle);
      if (look) look.open[swing.part] = swing.open;
      if (swing.open === 0) sounds.play('car-door-close', { at: swing.vehicle.position });
    }
    this.#swings = this.#swings.filter(({ open }) => open > 0);
  }
}
