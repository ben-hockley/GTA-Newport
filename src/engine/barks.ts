/**
 * How any folder lets someone say something that fits what has just happened:
 *
 *     barks.say(officer.entity, 'arrest');
 *
 * They need a `transform`. If it is a `Person`, their role and sex decide on the voice. `src/ai/barks/` picks the line
 * from `data/barks/`, plays it and shows the subtitle. docs/voices.md explains the rest.
 */
import type { EntityId } from './contracts.ts';

/** What a line is about. */
export type Occasion =
  /** Small talk, for when nothing happens. */
  | 'greet' | 'chat' | 'phone' | 'rain' | 'gulls' | 'rugby' | 'place'
  /** The player runs into them, a vehicle just misses them, and they are hurt. */
  | 'bump' | 'near' | 'hurt'
  /** At the wheel: hit, hooted at, and stuck behind something. */
  | 'crash' | 'horn' | 'blocked'
  /** Their car is taken. */
  | 'theft'
  | 'panic' | 'gunpoint' | 'fight'
  /** They watch trouble, see a body, and ring the police. */
  | 'gawp' | 'body' | 'police'
  /** Guards: leave, leave now, and a call to the police. */
  | 'warn' | 'insist' | 'report'
  /** Officers. */
  | 'arrest';

export interface BarkSource {
  /**
   * Returns whether they say it. Often they do not: they are too far away, someone else is talking, or everything about
   * it has just been said. Costs next to nothing, so ask whenever it would fit.
   */
  say(who: EntityId, about: Occasion): boolean;
}

class Barks implements BarkSource {
  #source: BarkSource | undefined;

  /** Called by `src/ai/barks/`. */
  provide(source: BarkSource | undefined): void {
    this.#source = source;
  }

  say(who: EntityId, about: Occasion): boolean {
    return this.#source?.say(who, about) ?? false;
  }
}

export const barks = new Barks();
