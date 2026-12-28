/** What a respray garage and the lock-up do with a vehicle. Knows nothing of menus. */
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { police } from '../../engine/police.ts';
import { BURNS_BELOW, type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import type { World } from '../../engine/contracts.ts';
import type { Coat } from './goods.ts';
import { type CarStore, isWelcome } from './garage.ts';

export const SEEN = 'The police have just seen you. Lose them first.';

/** Why nobody would touch it, or undefined. */
export function objection(world: World, vehicle: Vehicle): string | undefined {
  if (!isWelcome(vehicle.model) || vehicle.trailer || vehicle.pulledBy) return 'That would not fit, or be welcome, in here.';
  if (vehicle.wrecked) return 'There is nothing left to work on.';
  if ((world.get(vehicle.entity, 'damageable')?.health ?? Infinity) <= BURNS_BELOW) return 'Not while it burns.';
  if (vehicle.occupants.some((occupant) => occupant !== null && occupant !== world.player)) return 'Not with someone else in it.';
  return undefined;
}

/** Pays, paints, repairs and shakes off the police, or does nothing and says why. */
export function respray(world: World, vehicle: Vehicle, { colour, metallic, price }: Coat): string | undefined {
  const no = objection(world, vehicle);
  if (no !== undefined) return no;
  if (wallet.balance < price) return `You are £${String(price - wallet.balance)} short.`;
  if (!police.respray()) return SEEN;
  if (!wallet.spend(price)) return 'You cannot pay for it.';
  vehicles.repair(vehicle);
  const old = vehicles.painter?.read(vehicle);
  if (old) vehicles.painter?.write(vehicle, { ...old, colour, metallic, dirt: 0.02, smashed: [] });
  return undefined;
}

/** Turns the vehicle into data in one go, so that it is never in two places. */
export function store(world: World, cars: CarStore, vehicle: Vehicle): string | undefined {
  const no = objection(world, vehicle);
  if (no !== undefined) return no;
  if (cars.isFull) return 'All four places are taken.';
  const car = { name: vehicle.name ?? vehicle.model, state: vehicles.describe(vehicle) };
  if (vehicle.occupants.includes(world.player)) vehicles.eject();
  vehicles.remove(vehicle.entity);
  cars.put(car);
  return undefined;
}

/** Cars from the garage that are in the streets. Whoever leaves one behind finds it in its place again. */
export class CarsOut {
  readonly #cars: CarStore;
  readonly #out = new Set<EntityId>();

  constructor(cars: CarStore) {
    this.#cars = cars;
  }

  /** `heading` is clockwise from north, as for all vehicles. Undefined if that place is empty. */
  take(bay: number, road: Readonly<Vec3>, heading: number): Vehicle | undefined {
    const car = this.#cars.take(bay);
    if (!car) return undefined;
    const vehicle = vehicles.recreate(car.state, road, heading);
    this.#out.add(vehicle.entity);
    return vehicle;
  }

  forget(entity: EntityId): void {
    this.#out.delete(entity);
  }

  /** Brings back those that `left` says are left behind, if nobody is in them. */
  collect(left: (vehicle: Vehicle) => boolean): void {
    for (const entity of this.#out) {
      const vehicle = vehicles.of(entity);
      if (!vehicle || vehicle.wrecked) this.#out.delete(entity);
      else if (vehicle.occupants.every((occupant) => occupant === null) && left(vehicle)) {
        this.#out.delete(entity);
        this.#cars.put({ name: vehicle.name ?? vehicle.model, state: vehicles.describe(vehicle) });
        vehicles.remove(entity);
      }
    }
  }

  /** What to save: those in the garage, and those outside as far as there is room for them. */
  get saved(): ReturnType<CarStore['read']> {
    const outside = [...this.#out].flatMap((entity) => {
      const vehicle = vehicles.of(entity);
      return vehicle && !vehicle.wrecked ? [{ name: vehicle.name ?? vehicle.model, state: vehicles.describe(vehicle) }] : [];
    });
    return this.#cars.read(outside);
  }

  /** From now on there is only what was saved. */
  restore(data: unknown): void {
    for (const entity of this.#out) {
      const vehicle = vehicles.of(entity);
      if (!vehicle) continue;
      if (vehicle.occupants.some((occupant) => occupant !== null)) vehicles.eject();
      vehicles.remove(entity);
    }
    this.#out.clear();
    this.#cars.restore(data, vehicles.models);
  }
}
