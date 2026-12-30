/** What the taxi and the vigilante have in common: when a shift is over, whatever else happens. */
import type { World } from '../../engine/contracts.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { Held, running } from './running.ts';
import { drivenBy } from './wheel.ts';

export class Shift {
  readonly vehicle: Vehicle;
  /** Seconds for which the player has been out of the car. */
  out = 0;
  readonly #done: () => void;
  /** Seconds for which they may be. */
  readonly #patience: number;

  private constructor(vehicle: Vehicle, patience: number, done: () => void) {
    this.vehicle = vehicle;
    this.#patience = patience;
    this.#done = done;
  }

  /** Undefined while another activity goes on. */
  static begin(id: string, vehicle: Vehicle, patience: number): Shift | undefined {
    const done = running.begin(id);
    return done && new Shift(vehicle, patience, done);
  }

  /** Once per fixed step. Returns why it is over, or nothing. */
  step(dt: number, world: World, quits: boolean): string | undefined {
    const { vehicle } = this;
    if (vehicle.wrecked || vehicles.of(vehicle.entity) !== vehicle) return 'Your car is a wreck.';
    this.out = drivenBy(world) === vehicle ? 0 : this.out + dt;
    if (this.out > this.#patience) return 'You left your car.';
    return quits ? 'You called it a day.' : undefined;
  }

  get foot(): string {
    return this.out > 0 ? `Get back in: ${String(Math.ceil(this.#patience - this.out))}` : 'Hold Z to finish';
  }

  end(): void {
    this.#done();
  }
}

/** Whole seconds, such as "1:40". */
export function minutes(seconds: number): string {
  const left = Math.ceil(Math.max(0, seconds));
  return `${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, '0')}`;
}

/** The button that begins and ends a shift in cars of one model, and the hint about it for those who get in. */
export class Whistle {
  readonly #model: string;
  readonly #held = new Held();
  #inside: Vehicle | undefined;

  constructor(model: string) {
    this.#model = model;
  }

  /** What the player drives, if it is one of those. */
  get vehicle(): Vehicle | undefined {
    return this.#inside;
  }

  /** `offer` is called when the player gets into such a car while nothing else goes on. */
  step(dt: number, world: World, offer: () => void): boolean {
    const driven = drivenBy(world);
    const vehicle = driven?.model === this.#model && !driven.wrecked ? driven : undefined;
    if (vehicle !== this.#inside) {
      this.#inside = vehicle;
      if (vehicle && running.id === undefined) offer();
    }
    return this.#held.step(dt, vehicle !== undefined && world.input.held('crouch'));
  }
}
