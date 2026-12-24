/** The player, vehicles and the way between them, without a page. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Object3D, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three/webgpu';
import { PlayerActor } from '../../../src/characters/player/actor.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import { Driver } from '../../../src/dev/doors/driver.ts';
import { actors } from '../../../src/engine/actors.ts';
import type { CameraView, World } from '../../../src/engine/contracts.ts';
import { DEFAULT_BINDINGS } from '../../../src/engine/input/bindings.ts';
import { Input } from '../../../src/engine/input/input.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { settings } from '../../../src/engine/settings.ts';
import { type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import { Boarding } from '../../../src/vehicles/interaction/boarding.ts';
import { Posture } from '../../../src/vehicles/interaction/posture.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { clips, Walker } from '../../characters/animation/people.ts';

export const DT = 1 / 60;
const UP = new Vector3(0, 1, 0);

export class Doors {
  readonly world: World;
  readonly fleet: Fleet;
  readonly motor: Motor;
  readonly walker: Walker;
  readonly actor: PlayerActor;
  readonly input: Input;
  readonly boarding: Boarding;
  readonly views: CameraView[] = [];
  readonly camera = new PerspectiveCamera();
  readonly #posture = new Posture();
  readonly #body = new Object3D();
  readonly #intent: Intent = { x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false };

  private constructor(physics: RAPIER.World, walker: Walker) {
    this.walker = walker;
    this.input = new Input(DEFAULT_BINDINGS, settings);
    const { views, camera } = this;
    const rig = {
      camera,
      pushView: (view: CameraView) => {
        views.push(view);
        return () => {
          views.splice(views.indexOf(view), 1);
        };
      },
      shake: () => undefined,
    };
    const world = new GameWorld({ input: this.input.gameplay, camera: rig, settings, scene: new Scene(), physics });
    this.world = world;
    this.fleet = new Fleet(world);
    vehicles.provide(this.fleet);
    this.motor = new Motor(physics, world.player);
    this.actor = new PlayerActor(world.player, this.walker.animator, clips, this.motor);
    actors.add(this.actor);
    this.boarding = new Boarding(world);
  }

  static async create(ground = true, walker = new Walker()): Promise<Doors> {
    const own = new Doors(await createPhysicsWorld(), walker);
    if (ground) own.box([200, 0.5, 200], [0, -0.5, 0]);
    own.world.physics.step();
    return own;
  }

  box(half: readonly [number, number, number], at: readonly [number, number, number], yaw = 0): void {
    const { physics } = this.world;
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at).setRotation(new Quaternion().setFromAxisAngle(UP, yaw)));
    body.userData = { surface: 'asphalt' };
    physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups('static')), body);
  }

  /** Someone at the wheel. */
  driver(vehicle: Vehicle): Driver {
    const driver = new Driver(this.world.createEntity(), new Walker('female').animator, clips);
    driver.hold();
    actors.add(driver);
    vehicle.occupants[0] = driver.entity;
    return driver;
  }

  stand(x: number, z: number, heading = 0): void {
    this.motor.place({ x, y: 0, z }, heading);
    this.#draw();
  }

  press(key: string, down = true): void {
    this.input.set(key, down ? 1 : 0);
  }

  #draw(): void {
    if (this.actor.held) return;
    this.actor.object.position.copy(this.motor.body.position);
    this.actor.object.quaternion.setFromAxisAngle(UP, this.motor.heading);
  }

  /** One step with one frame. */
  step(): void {
    const { physics } = this.world;
    this.input.beginFrame(DT);
    this.input.beginStep();
    if (!this.actor.held) {
      const intent = this.#intent;
      intent.x = this.input.gameplay.axis('moveX');
      intent.z = -this.input.gameplay.axis('moveY');
      intent.ahead = this.input.gameplay.axis('moveY');
      intent.jump = this.input.gameplay.pressed('jump');
      this.actor.lead(intent);
      this.motor.step(DT, intent);
    }
    this.boarding.fixedUpdate(DT);
    this.fleet.step(DT);
    physics.step();
    this.fleet.settle();
    this.input.endStep();
    this.#draw();
    this.boarding.update(DT, 1);
    // As the system does for everyone in a vehicle.
    const { stage, vehicle } = this.boarding;
    if (vehicle && (stage === 'drive' || stage === 'stop')) {
      vehicle.applyBody(this.#body, 1);
      this.#posture.sit(this.actor, vehicle, this.#body, 0, DT);
    }
    this.walker.animator.update(DT);
  }

  /** Until `done`, or for this long. Returns whether it was done. */
  run(seconds: number, done?: () => boolean): boolean {
    for (let i = 0; i < seconds * 60; i++) {
      this.step();
      if (done?.()) return true;
    }
    return false;
  }

  /** Presses a key for a moment. */
  tap(key: string): void {
    this.press(key);
    this.step();
    this.step();
    this.press(key, false);
    this.step();
  }

  dispose(): void {
    this.boarding.dispose();
    vehicles.provide(undefined);
  }
}
