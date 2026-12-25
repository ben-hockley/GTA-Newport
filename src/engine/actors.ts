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
  /** Someone has called `hold`, and nobody `release`. */
  readonly held?: boolean;
  /**
   * Walks this way instead of where the controls or their own mind say, until the next call. It is a direction along the
   * ground, no longer than 1. Undefined lets go.
   */
  walk(way: Readonly<{ x: number; z: number }> | undefined, run?: boolean): void;
  /** What someone who fights does with their body. It stays until it is changed. Only the player has one so far. */
  readonly guard?: ActorGuard;
  /** Takes them out of the world: they have no body, and do nothing by themselves. */
  hold(): void;
  release(landing: Readonly<Landing>): void;
  /** Whether there is room for them to stand with their feet there. */
  fits(feet: Readonly<Vec3>): boolean;
  clip(name: ActorClipName): ActorClip;
  /** The camera that follows them on foot. Only the player has one. */
  readonly view?: ActorView | undefined;
}

export interface ActorGuard {
  /**
   * Faces this way, in radians to the left of north, whichever way they walk, and never runs. Left out, they face where
   * they go.
   */
  face: number | undefined;
  /** Stays down, or stays up, whatever the controls say. */
  low: boolean | undefined;
  /** Has their back against something. */
  braced: boolean;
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
  look(yaw: number, pitch?: number): void;
  readonly yaw: number;
  /** Radians upwards. */
  readonly pitch: number;
  /** From 0 to 1, how far it has moved in over the shoulder to aim. Set `aims` to move it. */
  readonly aimed: number;
  /** Aims with a view this many degrees narrower, or not at all. */
  aims: number | undefined;
  /** 1 looks over the right shoulder, and -1 over the left. */
  shoulder: number;
  /** Metres that it is higher than usual, to see over a wall from behind it. */
  lift: number;
  /** While true, the mouse and stick do not turn it. */
  steady: boolean;
  /** Turns by this much, in radians up and to the left, as when a gun kicks. */
  kick(up: number, left: number): void;
}

/** The clips that others may want. All of them are in `src/characters/animation/names.ts`. */
export type ActorClipName =
  | 'car-enter' | 'car-exit' | 'car-dive' | 'pull-out' | 'stagger' | 'get-up-back' | 'sit'
  | 'punch-left' | 'punch-right' | 'kick' | 'bat-swing' | 'knife-stab' | 'throw'
  | 'pistol-fire' | 'pistol-reload' | 'rifle-fire' | 'rifle-reload' | 'hands-up';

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
  stance: 'none' | 'pistol' | 'rifle' | 'fists' | 'carry' | 'panic';
  /** `yaw` is to the left of ahead and `pitch` is up, in radians. */
  readonly aim: { active: boolean; yaw: number; pitch: number };
  /** Has something else in the right hand, so its fingers are closed. */
  grasps: boolean;
  /** Where the left hand holds a rifle, in the space of its grip. */
  support: Vector3 | undefined;
  crouched: boolean;
  lookAt: Vector3 | undefined;
  readonly hands: [LimbTarget | undefined, LimbTarget | undefined];
  readonly ankles: [LimbTarget | undefined, LimbTarget | undefined];
  hips: Vector3 | undefined;
  /** On something without walls, such as a motorbike: hands and feet are then put where they belong at any distance. */
  astride?: boolean;
  readonly playing: { readonly clip: string; readonly frame: number };
  /** An object in the right hand. -z is the barrel and +y is up; in `palm`, -z goes along the fingers. */
  grip(name: 'pistol' | 'rifle' | 'palm'): Object3D;
  isPlaying(name: ActorClipName): boolean;
  play(name: ActorClipName, options?: ActorPlayOptions): void;
  stop(over?: 'all' | 'body' | 'layer'): void;
  ease(seconds: number): void;
  teleported(): void;
}

export interface ActorPlayOptions {
  /** Which bones it takes over. `added` puts the movement on top of any other. */
  over?: 'body' | 'upper' | 'added';
  /** For `added`: 1 is the full movement. */
  strength?: number;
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
