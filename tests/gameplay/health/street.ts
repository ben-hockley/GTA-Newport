/** Open ground with the player, people, vehicles, health and ragdolls, wired up as in the game. No picture. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Group, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three/webgpu';
import type { CharacterAnimator } from '../../../src/characters/animation/animator.ts';
import { animators } from '../../../src/characters/animation/crowd.ts';
import type { Person as Drawn } from '../../../src/characters/appearance/person.ts';
import { createSkeleton } from '../../../src/characters/appearance/skeleton.ts';
import { PersonBody } from '../../../src/characters/people/body.ts';
import { PlayerActor } from '../../../src/characters/player/actor.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import '../../../src/characters/ragdoll/ragdoll.system.ts';
import { actors } from '../../../src/engine/actors.ts';
import type { CameraRig, Damageable, DamageHit, EntityId, InputState, Settings, System } from '../../../src/engine/contracts.ts';
import { InterpolatedTransform } from '../../../src/engine/interpolation.ts';
import { collisionGroups, type LayerName } from '../../../src/engine/layers.ts';
import { people, type PersonRole } from '../../../src/engine/people.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { systems } from '../../../src/engine/registry.ts';
import { onTeleport } from '../../../src/engine/teleport.ts';
import { type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import '../../../src/gameplay/health/health.system.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { clips, Walker } from '../../characters/animation/people.ts';

export const DT = 1 / 60;
const UP = new Vector3(0, 1, 0);
const still: Intent = { x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false };

function make(id: string): System {
  const definition = systems.list().find((each) => each.id === id);
  if (!definition) throw new Error(`no system ${id}`);
  return definition.create();
}

export class Street {
  readonly world: GameWorld;
  readonly fleet: Fleet;
  readonly motor: Motor;
  readonly player: PlayerActor;
  readonly intent: Intent = { ...still };
  readonly folk: PersonBody[] = [];
  readonly damage: { target: EntityId; type: string; lost: number }[] = [];
  readonly deaths: { entity: EntityId; killer: EntityId | null; cause: string }[] = [];
  readonly crimes: string[] = [];
  readonly money: number[] = [];
  readonly #before = [make('characters/ragdoll')];
  readonly #after = [make('characters/ragdoll-results'), make('gameplay/health')];
  readonly #camera = new PerspectiveCamera();
  readonly #place = new InterpolatedTransform();
  readonly #turn = new Quaternion();
  readonly #stop: (() => void)[] = [];
  #latest: PersonBody | undefined;

  private constructor(physics: RAPIER.World) {
    const world = new GameWorld({ input: {} as InputState, camera: {} as CameraRig, settings: {} as Settings, scene: new Scene(), physics });
    this.world = world;
    this.fleet = new Fleet(world);
    vehicles.provide(this.fleet);
    this.motor = new Motor(physics, world.player);
    const walker = new Walker();
    this.player = new PlayerActor(world.player, walker.animator, clips, this.motor);
    animators.add(walker.animator, true);
    world.attach(world.player, 'transform', this.#place);
    people.provide({
      create: ({ seed, role = 'civilian' }) => {
        const skeleton = createSkeleton(seed % 2 ? 'female' : 'male', 0);
        const object = new Group();
        const [hips] = skeleton.bones;
        if (hips) object.add(hips);
        this.#latest = new PersonBody(world, { object, skeleton, dispose: () => { object.removeFromParent(); } } as unknown as Drawn, clips, seed, role);
        return this.#latest;
      },
    });
    const { events } = world;
    this.#stop.push(
      actors.add(this.player),
      onTeleport(({ x, z }) => {
        this.motor.place({ x, y: 0, z }, this.motor.heading);
      }),
      events.on('damage', ({ target, hit, healthLost }) => this.damage.push({ target, type: hit.type, lost: healthLost })),
      events.on('death', ({ entity, killer, cause }) => this.deaths.push({ entity, killer, cause })),
      events.on('crime', ({ type }) => this.crimes.push(type)),
      events.on('moneyChanged', ({ balance }) => this.money.push(balance)),
    );
  }

  static async create(ground = true): Promise<Street> {
    const street = new Street(await createPhysicsWorld());
    if (ground) street.box([400, 0.5, 400], [0, -0.5, 0]);
    for (const system of [...street.#before, ...street.#after]) await system.init(street.world);
    street.world.physics.step();
    street.motor.place({ x: 60, y: 0, z: 60 }, 0);
    return street;
  }

  box(half: readonly [number, number, number], at: readonly [number, number, number], { turn = 0, tilt = 0, layer = 'static' }: { turn?: number; tilt?: number; layer?: LayerName } = {}): RAPIER.RigidBody {
    const { physics } = this.world;
    const spun = new Quaternion().setFromAxisAngle(UP, turn).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt));
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at).setRotation(spun));
    physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups(layer)).setSensor(layer === 'water'), body);
    return body;
  }

  person(x: number, z: number, { heading = 0, y = 0, seed = this.folk.length, role }: { heading?: number; y?: number; seed?: number; role?: PersonRole } = {}): PersonBody {
    people.create({ seed, role: role ?? 'civilian' });
    const person = this.#latest;
    if (!person) throw new Error('nobody was made');
    person.place({ x, y, z }, heading);
    person.solid = true;
    this.folk.push(person);
    return person;
  }

  /** Towards the north unless `heading` says otherwise, at this many km/h. */
  car(x: number, z: number, kmh: number, { model = 'hatchback', heading = 0, driver = null as EntityId | null } = {}): Vehicle {
    const vehicle = this.fleet.spawn(model, { x, y: 0, z }, heading);
    const speed = kmh / 3.6;
    vehicle.body.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: -Math.cos(heading) * speed }, true);
    vehicle.occupants[0] = driver;
    return vehicle;
  }

  health(entity: EntityId): Damageable {
    const found = this.world.get(entity, 'damageable');
    if (!found) throw new Error('no health');
    return found;
  }

  hurt(entity: EntityId, hit: Partial<DamageHit> & { amount: number }): void {
    const at = actors.of(entity)?.object.position ?? new Vector3();
    this.health(entity).applyDamage({ type: 'bullet', source: null, point: { x: at.x, y: at.y + 1.2, z: at.z }, impulse: { x: 0, y: 0, z: 0 }, ...hit });
  }

  /** One step with one frame. */
  step(): void {
    const { motor, player, world } = this;
    for (const system of this.#before) system.fixedUpdate?.(DT);
    if (player.held) this.#place.record(player.object.position, player.object.quaternion);
    else {
      motor.step(DT, this.intent);
      this.#place.record(motor.body.position, this.#turn.setFromAxisAngle(UP, motor.heading));
      player.animator.velocity.copy(motor.velocity);
    }
    this.fleet.step(DT);
    world.physics.step();
    this.fleet.settle();
    for (const system of this.#after) system.fixedUpdate?.(DT);

    for (const system of [...this.#before, ...this.#after]) system.update?.(DT, 1);
    if (!player.held) this.#place.apply(player.object, 1);
    for (const person of this.folk) person.draw(1);
    animators.update(DT, this.#camera);
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      this.step();
      each?.();
    }
  }

  /** The highest and lowest joint of someone, in metres. */
  heights(animator: CharacterAnimator): [low: number, high: number] {
    let [low, high] = [Infinity, -Infinity];
    const at = new Vector3();
    const { rig, object } = animator;
    for (let i = 0; i < rig.at.length / 3; i++) {
      at.fromArray(rig.at, i * 3).applyQuaternion(object.quaternion).add(object.position);
      low = Math.min(low, at.y);
      high = Math.max(high, at.y);
    }
    return [low, high];
  }

  dispose(): void {
    for (const system of [...this.#after, ...this.#before]) system.dispose();
    for (const person of this.folk) person.dispose();
    for (const stop of this.#stop) stop();
    animators.remove(this.player.animator);
    this.fleet.dispose();
    vehicles.provide(undefined);
    people.provide(undefined);
    this.world.physics.free();
  }
}
