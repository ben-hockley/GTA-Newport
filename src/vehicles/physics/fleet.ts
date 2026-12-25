import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import type { VehicleSource } from '../../engine/vehicles.ts';
import { Coupling } from './coupling.ts';
import { HANDLING } from './handling.ts';
import { RoadVehicle } from './vehicle.ts';

/** Every vehicle in the world. */
export class Fleet implements VehicleSource {
  readonly models: readonly string[] = [...HANDLING.keys()];
  /** Multiplies the grip of every tyre. 1 is a dry road. */
  roadGrip = 1;
  readonly #world: Pick<World, 'physics' | 'createEntity' | 'destroyEntity' | 'attach'>;
  readonly #vehicles = new Map<EntityId, RoadVehicle>();

  constructor(world: Pick<World, 'physics' | 'createEntity' | 'destroyEntity' | 'attach'>) {
    this.#world = world;
  }

  get count(): number {
    return this.#vehicles.size;
  }

  spawn(model: string, road: Readonly<Vec3>, heading: number): RoadVehicle {
    const handling = HANDLING.get(model);
    if (!handling) throw new Error(`There is no vehicle "${model}" in data/handling/. There are: ${this.models.join(', ')}`);
    const entity = this.#world.createEntity();
    const vehicle = new RoadVehicle(this.#world.physics, entity, model, handling, road, heading);
    this.#vehicles.set(entity, vehicle);
    this.#world.attach(entity, 'transform', vehicle);
    this.#world.attach(entity, 'drivable', vehicle);
    // The trailer comes after its tractor, which passes the pedals on in each step.
    const { hitch } = handling;
    if (hitch?.trailer !== undefined) new Coupling(this.#world.physics, vehicle, this.spawn(hitch.trailer, road, heading));
    return vehicle;
  }

  /** Both halves, if it is one of an articulated lorry. */
  remove(entity: EntityId): void {
    const vehicle = this.#vehicles.get(entity);
    if (!vehicle) return;
    this.#vehicles.delete(entity);
    const other = vehicle.coupling?.other(vehicle);
    this.#world.destroyEntity(entity);
    vehicle.dispose();
    if (other) this.remove(other.entity);
  }

  of(entity: EntityId): RoadVehicle | undefined {
    return this.#vehicles.get(entity);
  }

  /** Before the physics world moves on. */
  step(dt: number): void {
    for (const vehicle of this.#vehicles.values()) vehicle.step(dt, this.roadGrip);
  }

  /** After it has. */
  settle(): void {
    for (const vehicle of this.#vehicles.values()) vehicle.settle();
  }

  dispose(): void {
    for (const entity of [...this.#vehicles.keys()]) this.remove(entity);
  }
}
