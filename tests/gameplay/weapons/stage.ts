/** The player with every weapon on open ground, the camera behind them, and whatever a test puts there. No picture. */
import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three/webgpu';
import { PlayerActor } from '../../../src/characters/player/actor.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import { actors } from '../../../src/engine/actors.ts';
import { ShoulderView } from '../../../src/engine/camera/shoulder.ts';
import type { Damageable, DamageHit, EntityId } from '../../../src/engine/contracts.ts';
import { DEFAULT_BINDINGS } from '../../../src/engine/input/bindings.ts';
import { Input } from '../../../src/engine/input/input.ts';
import { collisionGroups, type Layer } from '../../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { settings } from '../../../src/engine/settings.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import { Arsenal } from '../../../src/gameplay/weapons/arsenal.ts';
import { Ballistics } from '../../../src/gameplay/weapons/ballistics.ts';
import { WEAPONS, type WeaponId } from '../../../src/gameplay/weapons/catalogue.ts';
import { Effects } from '../../../src/gameplay/weapons/effects/effects.ts';
import { Fighter } from '../../../src/gameplay/weapons/fighter.ts';
import { Fires } from '../../../src/gameplay/weapons/fires.ts';
import { Guns } from '../../../src/gameplay/weapons/guns.ts';
import { seeded } from '../../../src/gameplay/weapons/random.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { clips, Walker } from '../../characters/animation/people.ts';

export const DT = 1 / 60;
const UP = new Vector3(0, 1, 0);

/** Someone who only takes what comes. */
export class Dummy implements Damageable {
  readonly maxHealth = 100;
  health = 100;
  readonly hits: { amount: number; type: string; part: string | undefined; x: number; y: number }[] = [];
  readonly entity: EntityId;
  readonly body: RigidBody;

  constructor(world: GameWorld, x: number, z: number) {
    this.entity = world.createEntity();
    this.body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0, z));
    this.body.userData = { entity: this.entity };
    world.physics.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3).setTranslation(0, 0.9, 0).setCollisionGroups(collisionGroups('characters')), this.body);
    world.attach(this.entity, 'damageable', this);
  }

  applyDamage({ amount, type, bodyPart, point }: Readonly<DamageHit>): void {
    this.hits.push({ amount, type, part: bodyPart, x: point.x, y: point.y });
    this.health = Math.max(0, this.health - amount);
  }
}

export class Stage {
  readonly world: GameWorld;
  readonly input: Input;
  readonly motor: Motor;
  readonly actor: PlayerActor;
  readonly view: ShoulderView;
  readonly camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  readonly arsenal = new Arsenal();
  readonly ballistics: Ballistics;
  readonly fighter: Fighter;
  readonly fires: Fires;
  readonly fleet: Fleet;
  /** Where bullets have hit something. */
  readonly impacts: Vector3[] = [];
  readonly events: { readonly kind: string; readonly type: string }[] = [];
  readonly #guns: Guns;
  readonly effects: Effects;
  readonly #walker: Walker;
  readonly #subject: NonNullable<ShoulderView['subject']>;
  readonly #intent: Intent = { x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false };

  private constructor(physics: RAPIER.World) {
    this.input = new Input(DEFAULT_BINDINGS, settings);
    const world = new GameWorld({ input: this.input.gameplay, camera: { camera: this.camera, pushView: () => () => undefined, shake: () => undefined }, settings, scene: new Scene(), physics });
    this.world = world;
    this.fleet = new Fleet(world);
    vehicles.provide(this.fleet);
    this.motor = new Motor(physics, world.player);
    this.view = new ShoulderView(physics, world.input, settings);
    this.#walker = new Walker();
    this.actor = new PlayerActor(world.player, this.#walker.animator, clips, this.motor, this.view);
    actors.add(this.actor);
    this.#subject = { feet: new Vector3(), shoulders: 1.5, heading: 0, speed: 0, sprint: 0, body: this.motor.body.rigid };
    this.view.subject = this.#subject;
    const random = seeded(7);
    this.effects = new Effects(world, random);
    const impact = this.effects.impact.bind(this.effects);
    this.effects.impact = (hit, ...rest) => {
      this.impacts.push(hit.point.clone());
      impact(hit, ...rest);
    };
    this.ballistics = new Ballistics(world);
    this.#guns = new Guns(world, this.ballistics, this.effects, random);
    this.fires = new Fires(world, this.ballistics, this.effects, random);
    this.fighter = new Fighter(world, { arsenal: this.arsenal, ballistics: this.ballistics, guns: this.#guns, fires: this.fires, effects: this.effects, random });
    for (const { id } of WEAPONS) this.arsenal.give(id, 90);
    world.events.on('shotFired', ({ weapon }) => this.events.push({ kind: 'shot', type: weapon }));
    world.events.on('crime', ({ type }) => this.events.push({ kind: 'crime', type }));
  }

  static async create(): Promise<Stage> {
    const stage = new Stage(await createPhysicsWorld());
    stage.box([200, 0.5, 200], [0, -0.5, 0]);
    stage.world.physics.step();
    return stage;
  }

  box(half: readonly [number, number, number], at: readonly [number, number, number], { yaw = 0, layer = 'static' }: { yaw?: number; layer?: keyof typeof Layer } = {}): RigidBody {
    const { physics } = this.world;
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at).setRotation(new Quaternion().setFromAxisAngle(UP, yaw)));
    physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups(layer)), body);
    return body;
  }

  /** Puts the player somewhere with a weapon, looking north unless it says otherwise. */
  stand(x: number, z: number, weapon: WeaponId, yaw = 0, pitch = 0): void {
    this.motor.place({ x, y: 0, z }, yaw);
    this.arsenal.hold(weapon);
    this.fighter.changed();
    this.view.look(yaw, pitch);
    this.step();
    this.view.look(yaw, pitch);
  }

  press(key: string, down = true): void {
    this.input.set(key, down ? 1 : 0);
  }

  /** Down for one step. */
  tap(key: string): void {
    this.press(key);
    this.step();
    this.press(key, false);
  }

  /** One step with one frame. */
  step(): void {
    const { motor, actor, input, world } = this;
    input.beginFrame(DT);
    input.beginStep();
    if (!actor.held) {
      const intent = this.#intent;
      const [x, y] = [world.input.axis('moveX'), world.input.axis('moveY')];
      const { yaw } = this.view;
      intent.x = x * Math.cos(yaw) - y * Math.sin(yaw);
      intent.z = -x * Math.sin(yaw) - y * Math.cos(yaw);
      intent.ahead = y;
      actor.lead(intent);
      motor.step(DT, intent);
    }
    this.fleet.step(DT);
    world.physics.step();
    this.fleet.settle();
    this.ballistics.harm.fixedUpdate(DT);
    this.#guns.fixedUpdate(DT);
    this.fighter.fixedUpdate(DT);
    this.fires.fixedUpdate(DT);
    input.endStep();
    const { animator } = actor;
    animator.velocity.set(motor.velocity.x, 0, motor.velocity.z);
    animator.crouched = motor.crouched;
    actor.object.position.copy(motor.body.position);
    actor.object.quaternion.setFromAxisAngle(UP, motor.heading);
    this.fighter.update(DT);
    this.fires.update(DT);
    this.effects.update(DT);
    this.#walker.animator.update(DT);
    const subject = this.#subject;
    subject.feet.copy(motor.body.position);
    subject.shoulders = motor.crouched ? 0.95 : 1.5;
    subject.heading = motor.heading;
    this.view.update(this.camera, DT);
    this.camera.updateMatrixWorld();
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      this.step();
      each?.();
    }
  }
}
