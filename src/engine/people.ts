/**
 * How any folder makes a person and moves them, such as a pedestrian, a driver or an officer:
 *
 *     const person = people.create({ seed: 7, role: 'student' });
 *     person.place(kerb, heading);
 *     person.move(feet, heading, velocity);      // In every fixed step.
 *     person.animator.play('phone-text', { over: 'upper' });
 *     person.dispose();
 *
 * `src/characters/` supplies them. The names live here because feature folders may import only from `src/engine/`.
 * docs/characters.md explains the rest.
 */
import type { Quaternion, Vector3 } from 'three/webgpu';
import type { Actor, ActorAnimator, ActorClip, ActorClipName, ActorPlayOptions, Landing } from './actors.ts';
import type { EntityId, Transform, Vec3 } from './contracts.ts';

export type PersonRole = 'civilian' | 'police' | 'armedPolice' | 'paramedic' | 'shopWorker' | 'dockWorker' | 'security' | 'student' | 'pensioner' | 'motorcyclist';

export interface PersonOptions {
  /** The same seed and role always give the same person. */
  readonly seed: number;
  /** `civilian` if left out. */
  readonly role?: PersonRole;
  /** The first level of detail to build, from 0, the finest, to 2. Later ones follow the camera. 2 if left out. */
  readonly level?: 0 | 1 | 2;
}

/** What `CharacterAnimator` can do for people other than the player. Its own file explains it. */
export type PersonClip =
  | ActorClipName
  | 'argue' | 'cheer' | 'crawl-back' | 'death-back' | 'death-front' | 'dodge' | 'drink' | 'fold-arms' | 'get-up-front'
  | 'hands-up' | 'hit-body' | 'hit-head' | 'hit-shoulder' | 'idle-bored' | 'kick' | 'kneel' | 'knocked-down' | 'laugh' | 'lean-rail'
  | 'phone-talk' | 'phone-text' | 'point' | 'punch-left' | 'sit-down' | 'sit-talk' | 'smoke' | 'stand-up' | 'talk'
  | 'turn-left' | 'turn-right' | 'use' | 'wave';

export interface PersonPlayOptions extends ActorPlayOptions {
  /** `upper` leaves the legs walking, and `added` puts the movement on top of any other. Everything if left out. */
  over?: 'body' | 'upper' | 'added';
  /** For `added`: 1 is the full movement. */
  strength?: number;
}

export interface PersonAnimator extends ActorAnimator {
  stance: 'none' | 'pistol' | 'rifle' | 'fists' | 'carry' | 'panic';
  readonly aim: { active: boolean; yaw: number; pitch: number };
  play(name: PersonClip, options?: PersonPlayOptions): void;
  isPlaying(name: PersonClip): boolean;
  /** An object that follows a bone, such as `Head`, `Spine2` or `RightHand`. Add what they carry to it. */
  socket(name: string): { add(object: object): unknown; remove(object: object): unknown; readonly quaternion: Quaternion; readonly position: Vector3 };
}

/** Someone who goes where the owner says. They have a `transform`, and an actor for whoever takes hold of them. */
export interface Person extends Transform {
  readonly entity: EntityId;
  readonly role: PersonRole;
  readonly woman: boolean;
  readonly actor: Actor;
  readonly animator: PersonAnimator;
  /** Radians to the left of north. */
  readonly heading: number;
  /** While someone else holds them, `move` and `place` do nothing. */
  readonly held: boolean;
  /**
   * Whether they are solid: a capsule in the `characters` layer, with the entity in its body's `userData`. Vehicles touch
   * it without being stopped. False at first.
   */
  solid: boolean;
  visible: boolean;
  /** Called when whoever held them has put them down. They are already there. */
  onRelease: ((landing: Readonly<Landing>) => void) | undefined;
  /** Whether they stand or walk, and could do something else: what `actors.of(entity).ready` says. The owner sets it. */
  ready: boolean;
  /** Where `actors.of(entity).walk` asks them to go, along the ground and no longer than 1. The owner takes them there. */
  readonly led: Readonly<{ x: number; z: number; run: boolean }> | undefined;
  /** Once per fixed step: where they are now, which way they face and how fast they go. All are copied. */
  move(feet: Readonly<Vec3>, heading: number, velocity: Readonly<Vec3>): void;
  /** Puts them somewhere else, standing still. */
  place(feet: Readonly<Vec3>, heading: number): void;
  clip(name: PersonClip): ActorClip;
  /** Destroys the entity too. Take them out of any vehicle first, or in the same step. */
  dispose(): void;
}

export interface PeopleSource {
  /** Takes about a millisecond, so make no more than one in a frame. */
  create(options: Readonly<PersonOptions>): Person;
}

/** Takes over someone who has nobody to look after them. Returns whether they will. */
export type Adopter = (person: Person) => boolean;

class People implements PeopleSource {
  #source: PeopleSource | undefined;
  #adopter: Adopter | undefined;
  // Replaced, never changed, so handlers can subscribe during a call.
  #handlers: readonly ((person: Person) => void)[] = [];

  /** Called by `src/characters/`. */
  provide(source: PeopleSource | undefined): void {
    this.#source = source;
  }

  /** False on pages without people. */
  get ready(): boolean {
    return this.#source !== undefined;
  }

  create(options: Readonly<PersonOptions>): Person {
    if (!this.#source) throw new Error('People are not ready. Make them after the game has started.');
    const person = this.#source.create(options);
    for (const handler of this.#handlers) handler(person);
    return person;
  }

  /** Called with everyone who is made from now on, before whoever asked for them gets them. Returns a function that stops it. */
  onCreate(handler: (person: Person) => void): () => void {
    this.#handlers = [...this.#handlers, handler];
    return () => {
      this.#handlers = this.#handlers.filter((each) => each !== handler);
    };
  }

  /** Called by `src/ai/crowd/`, which looks after everyone on foot. */
  provideAdopter(adopter: Adopter | undefined): void {
    this.#adopter = adopter;
  }

  /**
   * Hands someone to the crowd for good, such as a driver who was pulled out. They run off, and are gone when nobody
   * looks. Without a crowd they are disposed of.
   */
  adopt(person: Person): void {
    if (!this.#adopter?.(person)) person.dispose();
  }
}

export const people = new People();
