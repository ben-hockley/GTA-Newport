/** Someone whom another folder moves: see `src/engine/people.ts`. */
import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import { type ActorClip, actors, type Landing } from '../../engine/actors.ts';
import type { Quat, Vec3, World } from '../../engine/contracts.ts';
import { InterpolatedTransform } from '../../engine/interpolation.ts';
import { collisionGroups, Layer, queryGroups } from '../../engine/layers.ts';
import type { Person as PersonHandle, PersonClip, PersonRole } from '../../engine/people.ts';
import { PersonActor } from '../actor.ts';
import { CharacterAnimator } from '../animation/animator.ts';
import type { ClipLibrary } from '../animation/clips.ts';
import { animators } from '../animation/crowd.ts';
import type { Person } from '../appearance/person.ts';

export const RADIUS = 0.28;
export const TALL = 1.75;
/** Room below the capsule for kerbs, and below the test for room to stand. */
const STEP = 0.3;
const BLOCKS = queryGroups('static', 'vehicles', 'characters');
const UP = new Vector3(0, 1, 0);
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const still = { x: 0, y: 0, z: 0 };
const middle = new Vector3();

export class PersonBody implements PersonHandle {
  readonly entity;
  readonly role: PersonRole;
  readonly woman: boolean;
  readonly animator: CharacterAnimator;
  readonly actor: PersonActor;
  /** What is drawn. */
  readonly drawn: Person;
  heading = 0;
  ready = false;
  led: { x: number; z: number; run: boolean } | undefined;
  onRelease: ((landing: Readonly<Landing>) => void) | undefined;
  /** Called at the end of `dispose`. */
  onDispose: (() => void) | undefined;
  readonly #world: World;
  readonly #place = new InterpolatedTransform();
  readonly #turn = new Quaternion();
  readonly #stop: () => void;
  #rigid: RigidBody | undefined;
  #solid = false;
  #gone = false;

  constructor(world: World, drawn: Person, clips: ClipLibrary, seed: number, role: PersonRole, woman = false) {
    this.#world = world;
    this.drawn = drawn;
    this.role = role;
    this.woman = woman;
    this.entity = world.createEntity();
    this.animator = new CharacterAnimator(drawn, clips, seed);
    this.actor = new OwnedActor(this, clips);
    animators.add(this.animator);
    world.scene.add(drawn.object);
    world.attach(this.entity, 'transform', this);
    this.#stop = actors.add(this.actor);
  }

  get position(): Readonly<Vec3> {
    return this.held ? this.drawn.object.position : this.#place.position;
  }

  get rotation(): Readonly<Quat> {
    return this.held ? this.drawn.object.quaternion : this.#place.rotation;
  }

  get held(): boolean {
    return this.actor.held;
  }

  get visible(): boolean {
    return this.drawn.object.visible;
  }

  set visible(visible: boolean) {
    this.drawn.object.visible = visible;
  }

  get solid(): boolean {
    return this.#solid;
  }

  set solid(solid: boolean) {
    this.#solid = solid;
    this.#harden();
  }

  move(feet: Readonly<Vec3>, heading: number, velocity: Readonly<Vec3>): void {
    if (this.held) return;
    this.heading = heading;
    this.#place.record(feet, this.#turn.setFromAxisAngle(UP, heading));
    this.animator.velocity.copy(velocity);
    this.#rigid?.setNextKinematicTranslation(feet);
  }

  place(feet: Readonly<Vec3>, heading: number): void {
    if (this.held) return;
    this.heading = heading;
    this.#place.snap(feet, this.#turn.setFromAxisAngle(UP, heading));
    this.#place.apply(this.drawn.object, 1);
    this.animator.velocity.copy(still);
    this.animator.teleported();
    this.#rigid?.setTranslation(feet, true);
  }

  /** Once a frame, before the animation. */
  draw(alpha: number): void {
    if (!this.held) this.#place.apply(this.drawn.object, alpha);
  }

  clip(name: PersonClip): ActorClip {
    return this.actor.clip(name);
  }

  /** Whether someone could stand there. */
  fits(feet: Readonly<Vec3>): boolean {
    const { physics } = this.#world;
    room ??= new RAPIER.Capsule((TALL - STEP) / 2 - RADIUS, RADIUS);
    middle.set(feet.x, feet.y + (TALL + STEP) / 2, feet.z);
    return physics.intersectionWithShape(middle, UPRIGHT, room, undefined, BLOCKS, undefined, this.#rigid) === null;
  }

  /** Someone takes hold of them, or has let go. */
  changed(landing?: Readonly<Landing>): void {
    // Whoever moves them needs every frame of them.
    animators.remove(this.animator);
    animators.add(this.animator, this.held);
    if (landing) this.#putDown(landing);
    this.#harden();
    if (landing) this.onRelease?.(landing);
  }

  /** Someone who has just stood up where they are drawn goes on from that pose. */
  #putDown({ feet, heading }: Readonly<Landing>): void {
    const { x, y, z } = this.drawn.object.position;
    if (Math.hypot(feet.x - x, feet.y - y, feet.z - z) > 0.3) {
      this.place(feet, heading);
      return;
    }
    this.heading = heading;
    this.#place.snap(feet, this.#turn.setFromAxisAngle(UP, heading));
  }

  #harden(): void {
    const wanted = this.#solid && !this.held && !this.#gone;
    const { physics } = this.#world;
    if (wanted && !this.#rigid) {
      const { x, y, z } = this.position;
      this.#rigid = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
      this.#rigid.userData = { entity: this.entity };
      physics.createCollider(
        RAPIER.ColliderDesc.capsule(TALL / 2 - RADIUS, RADIUS)
          .setTranslation(0, TALL / 2, 0)
          .setCollisionGroups(collisionGroups('characters'))
          // As for the player: a kinematic body would be like a wall to a vehicle.
          .setSolverGroups((collisionGroups('characters') & ~Layer.vehicles) >>> 0),
        this.#rigid,
      );
    } else if (!wanted && this.#rigid) {
      physics.removeRigidBody(this.#rigid);
      this.#rigid = undefined;
    }
  }

  dispose(): void {
    if (this.#gone) return;
    this.#gone = true;
    this.#harden();
    this.#stop();
    animators.remove(this.animator);
    this.drawn.dispose();
    this.#world.destroyEntity(this.entity);
    this.onDispose?.();
  }
}

let room: RAPIER.Capsule | undefined;

class OwnedActor extends PersonActor {
  readonly #body: PersonBody;

  constructor(body: PersonBody, clips: ClipLibrary) {
    super(body.entity, body.animator, clips);
    this.#body = body;
  }

  get feet(): Readonly<Vec3> {
    return this.#body.position;
  }

  get heading(): number {
    return this.#body.heading;
  }

  get ready(): boolean {
    return !this.held && this.#body.ready;
  }

  walk(way: Readonly<{ x: number; z: number }> | undefined, run = false): void {
    this.#body.led = way && { x: way.x, z: way.z, run };
  }

  fits(feet: Readonly<Vec3>): boolean {
    return this.#body.fits(feet);
  }

  override hold(): void {
    if (this.held) return;
    super.hold();
    this.#body.changed();
  }

  override release(landing: Readonly<Landing>): void {
    if (!this.held) return;
    super.release(landing);
    this.#body.changed(landing);
  }
}
