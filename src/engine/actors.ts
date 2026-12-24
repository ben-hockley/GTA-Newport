import type { Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { CameraView, EntityId, Vec3 } from './contracts.ts';

/**
 * How a folder that has no people of its own moves one: the car that someone gets into, for a start.
 *
 *     const driver = actors.of(entity);
 *     driver?.hold();                          // Nobody else moves them now.
 *     driver?.object.position.copy(seat);      // In every frame.
 *     driver?.release({ feet, heading });      // Back on their own feet.
 *
 * Whoever makes a person adds an actor for them: `src/characters/player/` for the player, and `PersonActor` in
 * `src/characters/actor.ts` does most of the work for others. The names live here because feature folders may import
 * only from `src/engine/`.
 */
export interface Actor {
  readonly entity: EntityId;
  /** The drawn person, who faces -z. While they are held, whoever holds them moves this once a frame. */
  readonly object: Object3D;
  readonly animator: ActorAnimator;
  /** Where the feet are after the latest fixed step, or where they were when `hold` was called. */
  readonly feet: Readonly<Vec3>;
  /** Radians to the left of north. */
  readonly heading: number;
  /** Stands or walks, and nothing keeps them from doing something else. */
  readonly ready: boolean;
  /**
   * Walks this way instead of where the controls or their own mind say, until the next call. It is a direction along the
   * ground, no longer than 1. Undefined lets go.
   */
  walk(way: Readonly<{ x: number; z: number }> | undefined, run?: boolean): void;
  /** Takes them out of the world: they have no body, and do nothing by themselves. */
  hold(): void;
  release(landing: Readonly<Landing>): void;
  /** Whether there is room for them to stand with their feet there. */
  fits(feet: Readonly<Vec3>): boolean;
  clip(name: ActorClipName): ActorClip;
  /** The camera that follows them on foot. Only the player has one. */
  readonly view?: ActorView | undefined;
}

export interface Landing {
  readonly feet: Readonly<Vec3>;
  readonly heading: number;
  /** Metres a second. Left out, they stand still. */
  readonly velocity?: Readonly<Vec3>;
  /** Seconds before they have control of themselves. */
  readonly stunned?: number;
}

export interface ActorView extends CameraView {
  /** Looks this way from now on, in radians to the left of north. */
  look(yaw: number): void;
}

/** The clips that others may want. All of them are in `src/characters/animation/names.ts`. */
export type ActorClipName = 'car-enter' | 'car-exit' | 'car-dive' | 'pull-out' | 'punch-right' | 'stagger' | 'get-up-back' | 'sit';

/** Metres and radians, in the space of a person who began the clip at the origin, facing -z. */
export interface ActorClip {
  /** The last frame. */
  readonly last: number;
  /** Frames a second. */
  readonly rate: number;
  /** The frame of a mark of the clip. */
  mark(name: string): number;
  /** Where the clip has taken the person by this frame. `turn` is to the left. */
  root(frame: number, out: ClipRoot): ClipRoot;
  /** Where the hips are, seen from the root. */
  hips(frame: number, out: Vector3): Vector3;
}

export interface ClipRoot {
  x: number;
  z: number;
  turn: number;
}

/** Where a hand or foot must be, in the world. */
export interface LimbTarget {
  readonly position: Vector3;
  /** Which way it is turned. The clip decides if left out. */
  readonly rotation?: Quaternion;
  /** Hands only: closes the fingers. */
  readonly grip?: boolean;
  /**
   * Hands only: a fist round something, with its middle at `position`. `along` is the way from the wrist to the knuckles
   * and `thumb` the side that the thumb is on, both in the world.
   */
  readonly fist?: { readonly along: Vector3; readonly thumb: Vector3 };
}

/** What others need of `CharacterAnimator`, which explains it. */
export interface ActorAnimator {
  readonly velocity: Vector3;
  wantedSpeed: number | undefined;
  mode: 'ground' | 'air' | 'swim' | 'ladder' | 'cover' | 'seat';
  crouched: boolean;
  lookAt: Vector3 | undefined;
  readonly hands: [LimbTarget | undefined, LimbTarget | undefined];
  readonly ankles: [LimbTarget | undefined, LimbTarget | undefined];
  hips: Vector3 | undefined;
  readonly playing: { readonly clip: string; readonly frame: number };
  play(name: ActorClipName, options?: ActorPlayOptions): void;
  stop(over?: 'all' | 'body' | 'layer'): void;
  ease(seconds: number): void;
  teleported(): void;
}

export interface ActorPlayOptions {
  rate?: number;
  mirrored?: boolean;
  blend?: number;
  hold?: boolean;
  from?: number;
  to?: number;
}

class Actors {
  readonly #all = new Map<EntityId, Actor>();

  /** Returns a function that removes them again. */
  add(actor: Actor): () => void {
    this.#all.set(actor.entity, actor);
    return () => {
      if (this.#all.get(actor.entity) === actor) this.#all.delete(actor.entity);
    };
  }

  of(entity: EntityId): Actor | undefined {
    return this.#all.get(entity);
  }
}

export const actors = new Actors();
