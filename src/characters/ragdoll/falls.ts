/** Everyone who is off their feet. */
import type { Actor, Landing } from '../../engine/actors.ts';
import { actors } from '../../engine/actors.ts';
import type { EntityId, StreamedChunk, Vec3, World } from '../../engine/contracts.ts';
import type { Knock, RagdollSource } from '../../engine/ragdolls.ts';
import { CharacterAnimator } from '../animation/animator.ts';
import { Faller } from './faller.ts';
import { Stumble } from './stumble.ts';

/** Bodies with physics at once. The oldest dead ones become still pictures. */
export const MOST = 12;

export class Falls implements RagdollSource {
  readonly #world: World;
  readonly #fallers = new Map<EntityId, Faller>();
  readonly #stumbles = new Map<EntityId, Stumble>();

  constructor(world: World) {
    this.#world = world;
  }

  /** How many have physics. */
  get active(): number {
    let count = 0;
    for (const { doll } of this.#fallers.values()) if (doll) count++;
    return count;
  }

  of(entity: EntityId): Faller | undefined {
    return this.#fallers.get(entity);
  }

  #ready(entity: EntityId): { actor: Actor; animator: CharacterAnimator } | undefined {
    const actor = actors.of(entity);
    if (!actor || !(actor.animator instanceof CharacterAnimator)) return undefined;
    return { actor, animator: actor.animator };
  }

  drop(entity: EntityId, knock: Readonly<Knock>): boolean {
    const faller = this.#fallers.get(entity);
    if (faller && faller.stage !== 'done') {
      faller.knock(knock);
      return true;
    }
    this.#stumbles.get(entity)?.end();
    this.#stumbles.delete(entity);
    const found = this.#ready(entity);
    // Someone else has hold of them, such as a car.
    if (!found || (found.actor.held ?? false)) return false;
    this.#makeRoom();
    this.#fallers.set(entity, new Faller(this.#world.physics, found.actor, found.animator, knock, entity === this.#world.player));
    return true;
  }

  /** The oldest come first in the map. */
  #makeRoom(): void {
    if (this.active < MOST) return;
    for (const faller of this.#fallers.values()) {
      if (!faller.doll || !faller.dead || faller.entity === this.#world.player) continue;
      faller.freeze();
      return;
    }
    // Nobody is dead, so the first to have fallen is put back on their feet.
    for (const faller of this.#fallers.values()) {
      if (!faller.doll || faller.entity === this.#world.player) continue;
      const { x, y, z } = faller.doll.hips;
      faller.release({ feet: { x, y: y - 0.1, z }, heading: 0 });
      this.#fallers.delete(faller.entity);
      return;
    }
  }

  stumble(entity: EntityId, velocity: Readonly<Vec3>): boolean {
    if (this.#fallers.has(entity) || this.#stumbles.has(entity)) return false;
    const found = this.#ready(entity);
    if (!found || (found.actor.held ?? false)) return false;
    this.#stumbles.set(entity, new Stumble(this.#world.physics, found.actor, found.animator, velocity));
    return true;
  }

  limp(entity: EntityId): boolean {
    return this.#fallers.get(entity)?.doll !== undefined;
  }

  wet(entity: EntityId): boolean {
    return this.#fallers.get(entity)?.wet ?? false;
  }

  release(entity: EntityId, landing: Readonly<Landing>): void {
    this.#stumbles.get(entity)?.end();
    this.#stumbles.delete(entity);
    this.#fallers.get(entity)?.release(landing);
    this.#fallers.delete(entity);
  }

  /** The ground is about to go. */
  unload({ minX, minZ, size }: StreamedChunk): void {
    for (const faller of this.#fallers.values()) {
      const at = faller.doll?.hips;
      if (at && at.x >= minX && at.x < minX + size && at.z >= minZ && at.z < minZ + size) faller.freeze();
    }
  }

  /** Before the physics step. */
  step(dt: number): void {
    for (const [entity, faller] of this.#fallers) {
      if (faller.stage === 'done') this.#fallers.delete(entity);
      else if (actors.of(entity) !== faller.actor) {
        // They were disposed of.
        faller.dispose();
        this.#fallers.delete(entity);
      } else faller.step(dt);
    }
    for (const [entity, stumble] of this.#stumbles) {
      if (actors.of(entity) === stumble.actor) stumble.fixedUpdate(dt);
      if (stumble.done || actors.of(entity) !== stumble.actor) this.#stumbles.delete(entity);
    }
  }

  settle(dt: number): void {
    for (const faller of this.#fallers.values()) faller.settle(dt);
  }

  update(dt: number, alpha: number): void {
    for (const faller of this.#fallers.values()) faller.update(dt, alpha);
    for (const stumble of this.#stumbles.values()) stumble.update(alpha);
  }

  dispose(): void {
    for (const faller of this.#fallers.values()) faller.dispose();
    this.#fallers.clear();
    this.#stumbles.clear();
  }
}
