import type { Box3 } from 'three/webgpu';
import { Object3D } from 'three/webgpu';
import type { Drivable, EntityId, System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Vehicle, vehicles, type VehicleWear } from '../../engine/vehicles.ts';
import { RoadVehicle } from '../physics/vehicle.ts';
import { isModel, type LoosePart } from '../visual/catalogue.ts';
import { visuals } from '../visual/visuals.ts';
import { Blast } from './blast.ts';
import { DamagedCar } from './car.ts';
import { Fittings, Scrap } from './fittings.ts';
import { Impacts } from './impacts.ts';
import { chanceFrom } from './chance.ts';

/** Gives every vehicle health, dents it, sets it on fire and blows it up. docs/damage.md explains it. */
class VehicleDamage implements System {
  #world: World | undefined;
  #impacts: Impacts | undefined;
  #scrap: Scrap | undefined;
  readonly #cars = new Map<EntityId, { readonly car: DamagedCar; seen: number; shown: number }>();
  readonly #random = chanceFrom(34);
  readonly #body = new Object3D();
  #step = 0;
  /** For vehicles that are so new that they have no damage yet. */
  readonly #waiting = new WeakMap<Vehicle, VehicleWear>();
  #stop: (() => void)[] = [];

  init(world: World): void {
    this.#world = world;
    this.#impacts = new Impacts(world.physics, this.#random, (vehicle) => vehicles.of(vehicle)?.occupants[0] ?? null);
    this.#scrap = new Scrap(world.physics);
    this.#stop = [
      world.events.on('explosion', new Blast(world).go),
      () => {
        vehicles.repair = () => undefined;
        vehicles.recorder = undefined;
      },
    ];
    const repair = ({ entity, trailer }: Vehicle): void => {
      const known = this.#cars.get(entity);
      if (!known) return;
      known.car.repair();
      known.car.vehicle.raise();
      const look = visuals.of(known.car.vehicle);
      if (look) for (const door of Object.keys(look.smashed)) look.smashed[door as keyof typeof look.smashed] = false;
      if (trailer) repair(trailer);
    };
    vehicles.repair = repair;
    vehicles.recorder = {
      read: (vehicle) => this.#cars.get(vehicle.entity)?.car.describe() ?? this.#waiting.get(vehicle),
      write: (vehicle, wear) => {
        const known = this.#cars.get(vehicle.entity);
        if (known) known.car.wear(wear);
        else this.#waiting.set(vehicle, wear);
      },
    };
  }

  fixedUpdate(dt: number): void {
    const [world, impacts, scrap] = [this.#world, this.#impacts, this.#scrap];
    if (!world || !impacts || !scrap) return;
    this.#step++;
    world.each('drivable', this.#meet);
    for (const [entity, { car, seen }] of this.#cars) {
      if (seen !== this.#step) {
        car.dispose();
        this.#cars.delete(entity);
        continue;
      }
      impacts.look(car);
      car.step(dt);
      if (car.fittings.moving) car.fittings.step(dt, car.vehicle, this.#random);
    }
    scrap.fixedUpdate(dt);
  }

  /** Kept as one function, so that a step makes no new ones. */
  readonly #meet = (_: Drivable, entity: EntityId): void => {
    const known = this.#cars.get(entity);
    if (known) {
      known.seen = this.#step;
      return;
    }
    const [world, scrap, vehicle] = [this.#world, this.#scrap, vehicles.of(entity)];
    if (!world || !scrap || !(vehicle instanceof RoadVehicle) || !isModel(vehicle.model)) return;
    const boxOf = (part: LoosePart, out: Box3): boolean => visuals.boxOf(vehicle, part, out);
    const car = new DamagedCar(world, vehicle, new Fittings(vehicle.model, vehicle, scrap, boxOf), this.#random);
    const wear = this.#waiting.get(vehicle);
    if (wear) car.wear(wear);
    this.#waiting.delete(vehicle);
    this.#cars.set(entity, { car, seen: this.#step, shown: 0 });
    world.attach(entity, 'damageable', car);
  };

  update(_: number, alpha: number): void {
    this.#scrap?.update(alpha);
    for (const known of this.#cars.values()) {
      const { car } = known;
      if (car.version === 0) {
        if (car.health === car.maxHealth) continue;
      }
      car.vehicle.applyBody(this.#body, alpha);
      car.smoke(this.#body.position, this.#body.quaternion);
      const look = visuals.of(car.vehicle);
      if (!look) continue;
      const { damage } = look;
      damage.swings = car.fittings.swings;
      damage.off = car.fittings.off;
      if (known.shown === car.version) continue;
      known.shown = car.version;
      damage.crush = car.crush;
      damage.soot = car.soot;
      damage.panes = car.panes;
      damage.lamps = car.lamps;
      damage.flat = car.vehicle.flat;
    }
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    for (const [entity, { car }] of this.#cars) {
      car.dispose();
      this.#world?.detach(entity, 'damageable');
    }
    this.#cars.clear();
    this.#scrap?.dispose();
  }
}

// Right after the vehicles know where the physics step has taken them, and before anything reacts to hits.
systems.register({ id: 'vehicles/damage', order: SystemOrder.physics + 20, create: () => new VehicleDamage() });
