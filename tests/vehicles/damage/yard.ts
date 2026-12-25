/** Vehicles that can be damaged, on a flat world without a page. */
import RAPIER from '@dimforge/rapier3d-compat';
import type { Components, DamageHit, EntityId, System, Vec3, World } from '../../../src/engine/contracts.ts';
import { EventBus, type GameEvents } from '../../../src/engine/events.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { systems } from '../../../src/engine/registry.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import '../../../src/vehicles/damage/damage.system.ts';
import type { DamagedCar } from '../../../src/vehicles/damage/car.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';

const NOTHING: Readonly<Vec3> = { x: 0, y: 0, z: 0 };

export class Yard {
  readonly events = new EventBus();
  readonly fleet: Fleet;
  readonly physics: RAPIER.World;
  readonly world: World;
  /** Every explosion, and when it was. */
  readonly explosions: { readonly at: number; readonly position: Vec3 }[] = [];
  readonly crimes: GameEvents['crime']['type'][] = [];
  readonly deaths: EntityId[] = [];
  time = 0;
  readonly #damage: System;

  private constructor(physics: RAPIER.World) {
    this.physics = physics;
    const components = new Map<string, unknown>();
    let last = 1;
    const world = {
      physics,
      events: this.events,
      player: 1 as EntityId,
      createEntity: () => ++last as EntityId,
      destroyEntity: (entity: EntityId) => {
        for (const key of [...components.keys()]) if (key.startsWith(`${String(entity)} `)) components.delete(key);
      },
      attach: (entity: EntityId, kind: string, component: unknown) => { components.set(`${String(entity)} ${kind}`, component); },
      detach: (entity: EntityId, kind: string) => { components.delete(`${String(entity)} ${kind}`); },
      get: (entity: EntityId, kind: string) => components.get(`${String(entity)} ${kind}`),
      each: (kind: string, visit: (component: unknown, entity: EntityId) => void) => {
        for (const [key, component] of components) if (key.endsWith(` ${kind}`)) visit(component, Number.parseInt(key) as EntityId);
      },
    };
    this.world = world as unknown as World;
    this.fleet = new Fleet(this.world);
    vehicles.provide(this.fleet);
    const definition = systems.list().find(({ id }) => id === 'vehicles/damage');
    if (!definition) throw new Error('There is no damage');
    this.#damage = definition.create();
    void this.#damage.init(this.world);
    this.events.on('explosion', ({ position }) => this.explosions.push({ at: this.time, position: { ...position } }));
    this.events.on('crime', ({ type }) => this.crimes.push(type));
    this.events.on('death', ({ entity }) => this.deaths.push(entity));
  }

  static async create(): Promise<Yard> {
    const yard = new Yard(await createPhysicsWorld());
    yard.box([500, 0.5, 500], [0, -0.5, 0], 'asphalt');
    yard.run(0.05);
    return yard;
  }

  box(half: readonly [number, number, number], at: readonly [number, number, number], surface?: string): void {
    const body = this.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at));
    if (surface) body.userData = { surface };
    this.physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups('static')), body);
  }

  spawn(model: string, x = 0, z = 0, heading = 0): { vehicle: RoadVehicle; car: DamagedCar } {
    const vehicle = this.fleet.spawn(model, { x, y: 0, z }, heading);
    this.run(0.5);
    return { vehicle, car: this.world.get(vehicle.entity, 'damageable') as DamagedCar };
  }

  /** Someone with health who only notes what hits them. */
  person(x: number, z: number): { readonly entity: EntityId; health: number; readonly hits: DamageHit[] } {
    const entity = this.world.createEntity();
    const person = { entity, health: 100, maxHealth: 100, hits: [] as DamageHit[], applyDamage(hit: DamageHit): void { this.hits.push({ ...hit }); this.health = Math.max(0, this.health - hit.amount); } };
    this.world.attach(entity, 'damageable', person);
    const body = this.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.9, z));
    body.userData = { entity };
    this.physics.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3).setCollisionGroups(collisionGroups('characters')), body);
    this.run(0.05);
    return person;
  }

  run(seconds: number): void {
    for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) {
      this.fleet.step(FIXED_STEP);
      this.physics.step();
      this.fleet.settle();
      this.#damage.fixedUpdate?.(FIXED_STEP);
      this.time += FIXED_STEP;
    }
  }

  /** Drives off at once, along its heading. */
  launch({ body, rotation }: RoadVehicle, speed: number): void {
    const heading = 2 * Math.atan2(-rotation.y, rotation.w);
    body.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: -Math.cos(heading) * speed }, true);
    // Being pushed off is not a crash.
    this.run(0.05);
  }

  hurt(entity: EntityId, hit: Partial<DamageHit>): void {
    this.world.get(entity as never, 'damageable' satisfies keyof Components)?.applyDamage({ amount: 10, type: 'bullet', source: null, point: NOTHING, impulse: NOTHING, ...hit });
  }

  dispose(): void {
    this.#damage.dispose();
    this.fleet.dispose();
    vehicles.provide(undefined);
  }
}
