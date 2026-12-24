/** People as the rest of the game sees them: see `src/engine/actors.ts`. */
import type { Vector3 } from 'three/webgpu';
import type { Actor, ActorClip, ClipRoot, Landing } from '../engine/actors.ts';
import type { EntityId, Vec3 } from '../engine/contracts.ts';
import type { CharacterAnimator } from './animation/animator.ts';
import { type Clip, type ClipLibrary, rootAt } from './animation/clips.ts';
import type { ClipName } from './animation/names.ts';
import type { Rig } from './animation/rig.ts';

class Reading implements ActorClip {
  readonly last: number;
  readonly rate: number;
  readonly #clip: Clip;
  readonly #rig: Rig;

  constructor(clip: Clip, rig: Rig) {
    this.#clip = clip;
    this.#rig = rig;
    this.last = clip.last;
    this.rate = clip.rate;
  }

  mark(name: string): number {
    const mark = this.#clip.marks.find((each) => each.name === name);
    if (!mark) throw new Error(`the clip "${this.#clip.name}" has no mark "${name}"`);
    return mark.frame;
  }

  root(frame: number, out: ClipRoot): ClipRoot {
    out.x = rootAt(this.#clip, frame, 3) * this.#rig.height;
    out.z = rootAt(this.#clip, frame, 4) * this.#rig.height;
    out.turn = rootAt(this.#clip, frame, 5);
    return out;
  }

  hips(frame: number, out: Vector3): Vector3 {
    const at = Math.round(Math.min(this.last, Math.max(0, frame))) * 6;
    const { moves } = this.#clip;
    return out.set(...this.#rig.hipsAt(moves[at] ?? 0, moves[at + 1] ?? 0, moves[at + 2] ?? 0));
  }
}

/**
 * Someone whom others can take hold of. What is left to do is how they move by themselves. Update the animator of
 * someone who is held in every frame: `animators.add(animator, true)`.
 */
export abstract class PersonActor implements Actor {
  readonly entity: EntityId;
  readonly animator: CharacterAnimator;
  /** Whether someone else moves them. */
  held = false;
  readonly #clips: ClipLibrary;
  readonly #readings = new Map<ClipName, ActorClip>();

  constructor(entity: EntityId, animator: CharacterAnimator, clips: ClipLibrary) {
    this.entity = entity;
    this.animator = animator;
    this.#clips = clips;
  }

  abstract readonly feet: Readonly<Vec3>;
  abstract readonly heading: number;
  abstract readonly ready: boolean;
  abstract walk(way: Readonly<{ x: number; z: number }> | undefined, run?: boolean): void;
  abstract fits(feet: Readonly<Vec3>): boolean;

  get object(): CharacterAnimator['object'] {
    return this.animator.object;
  }

  hold(): void {
    this.held = true;
    this.walk(undefined);
    this.#letGo();
    this.animator.mode = 'ground';
    this.animator.velocity.set(0, 0, 0);
    this.animator.wantedSpeed = 0;
  }

  /** Whoever extends this puts them where they land. */
  release({ velocity }: Readonly<Landing>): void {
    if (velocity) this.animator.velocity.copy(velocity);
    this.held = false;
    this.#letGo();
    this.animator.mode = 'ground';
  }

  #letGo(): void {
    const { animator } = this;
    animator.crouched = false;
    animator.lookAt = animator.hips = animator.override = undefined;
    animator.hands[0] = animator.hands[1] = animator.ankles[0] = animator.ankles[1] = undefined;
  }

  clip(name: ClipName): ActorClip {
    let reading = this.#readings.get(name);
    if (!reading) {
      reading = new Reading(this.#clips.get(name), this.animator.rig);
      this.#readings.set(name, reading);
    }
    return reading;
  }
}
