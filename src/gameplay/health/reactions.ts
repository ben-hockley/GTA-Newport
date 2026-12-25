/** What a hit does to someone's body: a flinch, a fall, or a last fall. */
import { Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { DamageHit, World } from '../../engine/contracts.ts';
import type { PersonAnimator } from '../../engine/people.ts';
import { type Knock, ragdolls } from '../../engine/ragdolls.ts';
import type { Vitals } from './vitals.ts';

/** Pushes in kg m/s, all within MOMENT seconds, that take someone off their feet. The player stands firmer. */
const TOPPLES = 150;
/** Bullets are light, but many at once are a shotgun from close by. */
const TOPPLES_SHOT = 70;
const FIRM = 1.5;
const MOMENT = 0.1;
/** The last hit pushes harder than it really would, so that everyone sees where it came from. */
const LAST = 3;
/** And no harder than this. */
const MOST = 420;

type Writable<T> = { -readonly [K in keyof T]: T[K] };

export class Reactions {
  readonly #world: World;
  #time = 0;
  /** How hard each has been pushed lately. */
  readonly #pushes = new WeakMap<Vitals, { total: number; at: number }>();
  readonly #impulse = new Vector3();
  readonly #knock: Writable<Knock> = {};

  constructor(world: World) {
    this.#world = world;
  }

  fixedUpdate(dt: number): void {
    this.#time += dt;
  }

  readonly react = (vitals: Vitals, hit: Readonly<DamageHit>, lost: number): void => {
    const { entity } = vitals;
    const { type, impulse, point, bodyPart } = hit;
    const push = Math.hypot(impulse.x, impulse.y, impulse.z);
    const knock = this.#knock;
    knock.impulse = this.#impulse.copy(impulse);
    knock.point = point;
    knock.part = bodyPart;
    knock.stays = false;
    if (vitals.health <= 0) {
      if (push > 0 && type !== 'collision') this.#impulse.multiplyScalar(Math.max(1, Math.min(LAST, MOST / push)));
      knock.stays = true;
      ragdolls.drop(entity, knock);
      return;
    }
    // Vehicles do their own knocking over.
    if (type === 'collision') return;
    if (ragdolls.limp(entity)) {
      if (push > 0) ragdolls.drop(entity, knock);
      return;
    }
    const firm = entity === this.#world.player ? FIRM : 1;
    if (this.#pushed(vitals, push) > (type === 'bullet' ? TOPPLES_SHOT : TOPPLES) * firm && ragdolls.drop(entity, knock)) return;
    if (lost > 0 && type !== 'fall' && type !== 'drowning') this.#flinch(vitals, hit);
  };

  /** All the pushes of this moment. */
  #pushed(vitals: Vitals, push: number): number {
    let last = this.#pushes.get(vitals);
    if (!last) this.#pushes.set(vitals, (last = { total: 0, at: this.#time }));
    if (this.#time - last.at > MOMENT) {
      last.total = 0;
      last.at = this.#time;
    }
    return (last.total += push);
  }

  #flinch({ entity }: Vitals, { bodyPart, type }: Readonly<DamageHit>): void {
    const actor = actors.of(entity);
    // In a car, or in the middle of something else.
    if (!actor || (actor.held ?? false)) return;
    const animator = actor.animator as PersonAnimator;
    const clip = bodyPart === 'head' ? 'hit-head' : bodyPart === 'arm' ? 'hit-shoulder' : 'hit-body';
    if (type === 'fire' && animator.isPlaying(clip)) return;
    // The player is aiming, and must be able to go on.
    animator.play(clip, { over: 'added', strength: entity === this.#world.player ? 0.35 : 0.9, rate: 1.3 });
  }
}
