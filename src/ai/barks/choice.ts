/** Which line fits, and when it may be heard again. Knows nothing of the world. */
import type { Occasion } from '../../engine/barks.ts';
import type { PersonRole } from '../../engine/people.ts';
import { type Line, VOICE_NAMES, type VoiceName, VOICES } from '../../../tools/voices/lines.ts';
import places from '../../../data/barks/places.json';

/** Seconds until a line may be said again, whoever says it, when something happens. */
export const AGAIN = 90;
/** The same for small talk, of which there is more. */
export const CALM_AGAIN = 300;
const PLACES: ReadonlyMap<string, readonly number[]> = new Map(Object.entries(places));

/** What is true where they stand. */
export interface Moment {
  readonly seconds: number;
  /** 0 to 24. */
  readonly hour: number;
  readonly raining: boolean;
  readonly x: number;
  readonly z: number;
}

/** The voice of someone. The same `number` always has the same one. */
export function voiceOf(number: number, role: PersonRole = 'civilian', woman = number % 2 === 0): VoiceName {
  const fit = VOICE_NAMES.filter((name) => VOICES[name].woman === woman && VOICES[name].roles.includes(role));
  return fit[Math.floor(number / 2) % fit.length] ?? (woman ? 'mam' : 'grafter');
}

export function fits({ hours, rain, near }: Line, { hour, raining, x, z }: Moment): boolean {
  if (hours && (hour < hours[0] || hour >= hours[1])) return false;
  if (rain && !raining) return false;
  if (near === undefined) return true;
  const [px = 0, pz = 0, radius = 0] = PLACES.get(near) ?? [];
  return Math.hypot(x - px, z - pz) < radius;
}

export class Memory {
  /** When each line was last said. */
  readonly #said = new Map<string, number>();
  readonly #random: () => number;

  constructor(random: () => number) {
    this.#random = random;
  }

  /**
   * A line that fits and has not been said lately, or none. Those that were never said go first. `must`: the oldest one
   * will do if all of them have been said.
   */
  choose(voice: VoiceName, about: Occasion, moment: Moment, must = false, again = AGAIN): Line | undefined {
    let [best, oldest, count]: [Line | undefined, number, number] = [undefined, Infinity, 0];
    for (const line of VOICES[voice].lines[about] ?? []) {
      if (!fits(line, moment)) continue;
      const at = this.#said.get(line.text) ?? -Infinity;
      if (!must && moment.seconds - at < again) continue;
      if (at > oldest) continue;
      if (at < oldest) [oldest, count] = [at, 0];
      // Each of the oldest is as likely as the others.
      if (this.#random() * ++count < 1) best = line;
    }
    if (best) this.#said.set(best.text, moment.seconds);
    return best;
  }
}
