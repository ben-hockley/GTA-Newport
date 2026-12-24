/** The player, for whoever takes hold of them: see `src/engine/actors.ts`. */
import type { ActorGuard, ActorView, Landing } from '../../engine/actors.ts';
import type { ShoulderView } from '../../engine/camera/shoulder.ts';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { PersonActor } from '../actor.ts';
import type { CharacterAnimator } from '../animation/animator.ts';
import type { ClipLibrary } from '../animation/clips.ts';
import type { Intent, Motor } from './motor.ts';

export class PlayerActor extends PersonActor {
  readonly view: ActorView | undefined;
  readonly guard: ActorGuard = { face: undefined, low: undefined, braced: false };
  /** Called after the player has been given back. */
  onRelease: (() => void) | undefined;
  readonly #motor: Motor;
  readonly #way = { x: 0, z: 0 };
  #walking = false;
  #running = false;

  constructor(entity: EntityId, animator: CharacterAnimator, clips: ClipLibrary, motor: Motor, view?: ShoulderView) {
    super(entity, animator, clips);
    this.#motor = motor;
    this.view = view;
  }

  get feet(): Readonly<Vec3> {
    return this.held ? this.object.position : this.#motor.body.position;
  }

  get heading(): number {
    return this.#motor.heading;
  }

  get ready(): boolean {
    return !this.held && this.#motor.mode === 'ground' && !this.#motor.stunned;
  }

  walk(way: Readonly<{ x: number; z: number }> | undefined, run = false): void {
    this.#walking = way !== undefined;
    this.#running = run;
    if (way) [this.#way.x, this.#way.z] = [way.x, way.z];
  }

  /** Puts where they are led in the place of what the keys say. */
  lead(intent: Intent): void {
    const { face, low, braced } = this.guard;
    intent.face = face;
    intent.low = low;
    intent.braced = braced;
    if (!this.#walking) return;
    intent.x = this.#way.x;
    intent.z = this.#way.z;
    intent.sprint = this.#running;
    intent.jump = intent.crouch = intent.reach = false;
    intent.ahead = 0;
  }

  fits(feet: Readonly<Vec3>): boolean {
    return this.#motor.body.fits(feet, false);
  }

  override hold(): void {
    super.hold();
    this.guard.face = this.guard.low = undefined;
    this.guard.braced = false;
    this.#motor.body.enabled = false;
  }

  override release(landing: Readonly<Landing>): void {
    if (!this.held) return;
    const { feet, heading, velocity, stunned = 0 } = landing;
    this.#motor.body.enabled = true;
    this.#motor.launch(feet, heading, velocity, stunned);
    super.release(landing);
    this.onRelease?.();
  }
}
