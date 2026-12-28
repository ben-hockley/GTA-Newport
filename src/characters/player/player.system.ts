import type { Collider } from '@dimforge/rapier3d-compat';
import { Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import { ShoulderView } from '../../engine/camera/shoulder.ts';
import type { EntityId, Interactable, System, Vec3, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { InterpolatedTransform } from '../../engine/interpolation.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type StepSurface, sounds } from '../../engine/sounds.ts';
import { gameState } from '../../engine/state.ts';
import { onTeleport } from '../../engine/teleport.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { wardrobe } from '../../engine/wardrobe.ts';
import { CharacterAnimator } from '../animation/animator.ts';
import { loadClips } from '../animation/clips.ts';
import { animators } from '../animation/crowd.ts';
import type { Ground } from '../animation/feet.ts';
import { PLAYER } from '../appearance/outfits.ts';
import type { Person } from '../appearance/person.ts';
import { PlayerActor } from './actor.ts';
import { garmentsOf, putOn, takeOff } from './clothes.ts';
import { fallDamage } from './fall.ts';
import { HARD_LANDING, type Intent, Motor } from './motor.ts';
import { PlayerPose } from './pose.ts';
import { Prompt } from './prompt.ts';

const SURFACES: ReadonlySet<unknown> = new Set<StepSurface>(['asphalt', 'paving', 'concrete', 'grass', 'metal', 'ground']);
const isSurface = (value: unknown): value is StepSurface => SURFACES.has(value);

/** What it sounds like to walk there. */
function surfaceOf(ground: Collider | null): StepSurface {
  const surface = (ground?.parent()?.userData as { surface?: unknown } | undefined)?.surface;
  return isSurface(surface) ? surface : 'ground';
}

/** On the pavement at Old Green, looking north to the castle. */
const START = { x: -0.7, y: 60, z: 30 };
/** Steps to wait after a jump to another place, until its colliders are there. */
const SETTLE = 4;
/** Shoulder heights for the camera, in metres. */
const SHOULDERS = { standing: 1.5, crouching: 0.95, above: 0.3 } as const;
/** The camera is inside the player's head when it is closer than this. */
const TOO_CLOSE = 0.75;
const FLOOR = queryGroups('static', 'vehicles');
const DOWN = { x: 0, y: -1, z: 0 };
const UP = new Vector3(0, 1, 0);
/** Stands where the player is in the frame that is being drawn. */
const follower = new Object3D();

/** The player on foot: reads the controls, moves the body, and shows it. */
class Player implements System {
  #world: World | undefined;
  #motor: Motor | undefined;
  #view: ShoulderView | undefined;
  #person: Person | undefined;
  #animator: CharacterAnimator | undefined;
  #pose: PlayerPose | undefined;
  #prompt: Prompt | undefined;
  #stop: (() => void)[] = [];

  /** Where the player is. This is the `transform` that everyone else sees. */
  readonly #transform = new InterpolatedTransform();
  /** Where the picture of the player is, which on ladders and in water is somewhere else. */
  readonly #drawn = new InterpolatedTransform();
  readonly #intent: Intent = { x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false };
  readonly #rotation = new Quaternion();
  readonly #place = new Vector3();
  readonly #hit = new CastHit();
  /** Where to appear, and in how many steps. */
  readonly #foot = new Vector3();
  readonly #goal = new Vector3().copy(START);
  #arriving = SETTLE;
  #actor: PlayerActor | undefined;
  /** In a vehicle. */
  #driving = false;
  /** Whether whoever put the player into the vehicle also takes them out again. */
  #led = false;
  #subject: ShoulderView['subject'];

  #nearest: Interactable | undefined;
  #distance = Infinity;
  readonly #consider = (thing: Interactable): void => {
    const world = this.#world;
    const at = this.#motor?.body.position;
    if (!world || !at) return;
    const { position, radius } = thing;
    const distance = Math.hypot(position.x - at.x, position.y - at.y - 0.9, position.z - at.z);
    // The height of the feet or of the hands will do.
    if (Math.min(distance, Math.hypot(position.x - at.x, position.y - at.y, position.z - at.z)) > radius) return;
    if (distance >= this.#distance || !thing.canInteract(world.player)) return;
    this.#nearest = thing;
    this.#distance = distance;
  };

  async init(world: World): Promise<void> {
    this.#world = world;
    const motor = new Motor(world.physics, world.player);
    this.#motor = motor;
    motor.body.position.copy(START);
    this.#transform.snap(START, this.#rotation);
    world.attach(world.player, 'transform', this.#transform);

    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const { PeopleFactory } = await import('../appearance/person.ts');
    const [factory, clips] = await Promise.all([PeopleFactory.shared(graphics.renderer), loadClips()]);
    const person = factory.create(PLAYER);
    person.object.visible = false;
    world.scene.add(person.object);
    this.#person = person;
    const dress = (worn: ReturnType<typeof putOn>): void => {
      factory.dress(person, worn);
    };
    wardrobe.provide({
      get worn() {
        return garmentsOf(person.appearance.worn);
      },
      wear: (garments) => {
        dress(putOn(person.appearance.worn, garments));
      },
      remove: (piece) => {
        dress(takeOff(person.appearance.worn, piece));
      },
    });
    const animator = new CharacterAnimator(person, clips);
    animator.ground = this.#floor;
    animator.onStep = (_, x, y, z, speed) => {
      sounds.step(this.#foot.set(x, y, z), speed, surfaceOf(motor.body.ground));
    };
    animators.add(animator, true);
    this.#animator = animator;
    const pose = new PlayerPose(motor, animator);
    this.#pose = pose;
    this.#prompt = new Prompt();

    const view = new ShoulderView(world.physics, world.input, world.settings);
    this.#view = view;
    const actor = new PlayerActor(world.player, animator, clips, motor, view);
    actor.onRelease = () => {
      this.#comeBack(world, motor);
    };
    this.#actor = actor;
    this.#subject = { feet: new Vector3(), shoulders: SHOULDERS.standing, heading: 0, speed: 0, sprint: 0, body: motor.body.rigid };

    motor.events.began = (_, script) => {
      pose.begin(script);
    };
    motor.events.ended = () => {
      pose.end();
    };
    motor.events.landed = (speed, rolling) => {
      this.#land(world, speed, rolling);
    };
    this.#stop = [
      actors.add(actor),
      world.camera.pushView(view),
      onTeleport((position) => {
        this.#arrive(position);
      }),
      world.events.on('vehicleEntered', ({ vehicle, occupant }) => {
        if (occupant === world.player) this.#sit(world, vehicle);
      }),
      world.events.on('vehicleExited', ({ vehicle, occupant }) => {
        if (occupant === world.player) this.#getOut(world, vehicle);
      }),
    ];
  }

  fixedUpdate(dt: number): void {
    const [world, motor, view, pose, actor] = [this.#world, this.#motor, this.#view, this.#pose, this.#actor];
    if (!world || !motor || !view || !pose || !actor) return;
    if (actor.held) {
      this.#follow(actor);
      return;
    }
    if (this.#arriving > 0) {
      if (--this.#arriving === 0) this.#appear(world, motor);
      return;
    }
    const { input } = world;
    if (input.pressed('changeCamera')) view.next();
    this.#read(world, view.yaw);
    actor.lead(this.#intent);
    motor.step(dt, this.#intent);
    this.#interact(world, motor);
    pose.step(dt);
    this.#rotation.setFromAxisAngle(UP, motor.heading);
    this.#transform.record(motor.body.position, this.#rotation);
    this.#drawn.record(this.#drawnPlace(motor, pose), this.#rotation);
  }

  update(dt: number, alpha: number): void {
    const [motor, view, person, animator, subject] = [this.#motor, this.#view, this.#person, this.#animator, this.#subject];
    if (!motor || !view || !person || !animator || !subject) return;
    if (this.#actor?.held) {
      this.#prompt?.show('');
      subject.feet.copy(person.object.position);
      subject.speed = subject.sprint = 0;
      return;
    }
    if (this.#arriving > 0) return;
    this.#transform.apply(follower, alpha);
    this.#drawn.apply(person.object, alpha);
    subject.feet.copy(follower.position);
    const standing = Math.max(SHOULDERS.standing, motor.mode === 'swim' || motor.depth > 0 ? motor.depth + SHOULDERS.above : 0);
    const shoulders = motor.crouched ? SHOULDERS.crouching : standing;
    subject.shoulders += (shoulders - subject.shoulders) * (1 - Math.exp(-dt * 10));
    subject.heading = motor.heading;
    subject.speed = Math.hypot(motor.velocity.x, motor.velocity.z);
    subject.sprint = motor.sprinting;
    this.#pose?.update(dt, view.yaw, view.pitch);
    const { camera } = this.#world?.camera ?? {};
    if (camera) person.object.visible = Math.hypot(camera.position.x - follower.position.x, camera.position.y - follower.position.y - subject.shoulders, camera.position.z - follower.position.z) > TOO_CLOSE;
    this.#prompt?.show(gameState.current === 'playing' ? this.#offer(motor) : '');
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    wardrobe.provide(undefined);
    if (this.#animator) animators.remove(this.#animator);
    this.#person?.dispose();
    this.#prompt?.dispose();
    this.#motor?.dispose();
    if (this.#world) this.#world.detach(this.#world.player, 'transform');
  }

  #read(world: World, yaw: number): void {
    const { input } = world;
    const intent = this.#intent;
    let [right, ahead] = [input.axis('moveX'), input.axis('moveY')];
    const push = Math.hypot(right, ahead);
    if (push > 1) [right, ahead] = [right / push, ahead / push];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    intent.x = right * cos - ahead * sin;
    intent.z = -right * sin - ahead * cos;
    intent.ahead = ahead;
    intent.sprint = input.held('sprint');
    intent.jump = input.pressed('jump');
    intent.reach = input.held('jump');
    intent.crouch = input.pressed('crouch');
  }

  #drawnPlace(motor: Motor, pose: PlayerPose): Vector3 {
    this.#place.copy(motor.body.position).y += pose.offset;
    return this.#place;
  }

  readonly #floor = (x: number, y: number, z: number, out: Ground): boolean => {
    const [world, motor] = [this.#world, this.#motor];
    if (!world || !motor) return false;
    const hit = this.#hit;
    if (!castRay(world.physics, this.#place.set(x, y + 0.5, z), DOWN, 1, FLOOR, hit, motor.body.rigid)) return false;
    out.height = hit.point.y;
    out.nx = hit.normal.x;
    out.ny = hit.normal.y;
    out.nz = hit.normal.z;
    return true;
  };

  // --- Things to use --------------------------------------------------------------------------

  #interact(world: World, motor: Motor): void {
    const nearest = this.#findNearest(world, motor);
    if (!world.input.pressed('interact')) return;
    if (nearest) nearest.interact(world.player);
    else motor.climbDown();
  }

  #findNearest(world: World, motor: Motor): Interactable | undefined {
    this.#nearest = undefined;
    this.#distance = Infinity;
    if (motor.mode === 'ground' || motor.mode === 'swim') world.each('interactable', this.#consider);
    return this.#nearest;
  }

  #offer(motor: Motor): string {
    if (this.#nearest) return this.#nearest.prompt;
    return motor.ladderBelow && motor.mode === 'ground' ? 'Climb down' : '';
  }

  #land(world: World, speed: number, rolling: boolean): void {
    if (speed <= HARD_LANDING) return;
    world.camera.shake(Math.min(0.7, (speed - 7) / 12), 0.28);
    const point = this.#motor?.body.position;
    if (point) world.get(world.player, 'damageable')?.applyDamage({ amount: fallDamage(speed, rolling), type: 'fall', source: null, point, impulse: { x: 0, y: 0, z: 0 } });
  }

  // --- Coming and going -----------------------------------------------------------------------

  #arrive(position: Readonly<Vec3>): void {
    if (this.#actor?.held) return;
    this.#goal.copy(position);
    this.#arriving = SETTLE;
    // Streaming loads the surroundings of the transform.
    this.#transform.snap(position, this.#transform.rotation);
  }

  #appear(world: World, motor: Motor): void {
    const goal = this.#goal;
    const hit = this.#hit;
    const from = this.#place.set(goal.x, goal.y + 1, goal.z);
    if (!castRay(world.physics, from, DOWN, 500, FLOOR, hit, motor.body.rigid)) {
      // Under the ground, or there is none yet.
      from.y = 400;
      if (!castRay(world.physics, from, DOWN, 500, FLOOR, hit, motor.body.rigid)) {
        this.#arriving = SETTLE;
        return;
      }
    }
    motor.place(hit.point, motor.heading);
    this.#show(motor);
  }

  #show(motor: Motor): void {
    if (this.#pose) this.#pose.offset = 0;
    this.#rotation.setFromAxisAngle(UP, motor.heading);
    this.#transform.snap(motor.body.position, this.#rotation);
    this.#drawn.snap(motor.body.position, this.#rotation);
    if (this.#person) {
      this.#drawn.apply(this.#person.object, 1);
      this.#person.object.visible = true;
    }
    this.#animator?.stop();
    this.#animator?.teleported();
    if (this.#view) {
      this.#view.subject = this.#subject;
      this.#subject?.feet.copy(motor.body.position);
      if (this.#subject) this.#subject.heading = motor.heading;
      this.#view.cut();
    }
  }

  /** Someone else moves the player, who is wherever they are drawn. */
  #follow({ object }: PlayerActor): void {
    if (this.#driving) return;
    this.#transform.record(object.position, object.quaternion);
  }

  /** From now on the player is where the vehicle is. `src/vehicles/interaction/` shows them in their seat. */
  #sit(world: World, vehicle: EntityId): void {
    const actor = this.#actor;
    if (!actor) return;
    this.#driving = true;
    this.#led = actor.held;
    if (!actor.held) actor.hold();
    const own = vehicles.of(vehicle);
    actor.object.visible = own !== undefined;
    if (own) world.attach(world.player, 'transform', own);
  }

  #getOut(world: World, vehicle: EntityId): void {
    const actor = this.#actor;
    if (!actor || !this.#driving) return;
    this.#driving = false;
    const from = world.get(vehicle, 'transform') ?? this.#transform;
    if (this.#led) {
      this.#transform.snap(actor.object.position, actor.object.quaternion);
      world.attach(world.player, 'transform', this.#transform);
      return;
    }
    // Nobody will take them to a place, so they appear beside the driver's door. `teleportPlayer` right after this
    // event puts them somewhere else.
    this.#place.set(1.6, 0.3, 0).applyQuaternion(this.#rotation.copy(from.rotation)).add(from.position);
    const { x, y, z, w } = this.#rotation;
    const place = this.#place.clone();
    actor.release({ feet: place, heading: Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) });
    this.#view?.cut();
    this.#arrive(place);
  }

  /** On their own feet again, where whoever held them has put them. */
  #comeBack(world: World, motor: Motor): void {
    const actor = this.#actor;
    if (!actor) return;
    this.#driving = false;
    if (this.#pose) this.#pose.offset = 0;
    this.#rotation.setFromAxisAngle(UP, motor.heading);
    this.#transform.snap(motor.body.position, this.#rotation);
    this.#drawn.snap(motor.body.position, this.#rotation);
    world.attach(world.player, 'transform', this.#transform);
    actor.object.visible = true;
  }
}

systems.register({ id: 'characters/player', order: SystemOrder.characters, create: () => new Player() });
