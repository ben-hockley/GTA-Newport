/**
 * Short news of the activities, in large letters at the top of the picture:
 *
 *     notices.say({ about: 'Stunt jump', title: '61.2 m', text: 'Your best over the M4. You earned £500.' });
 *
 * One follows the other. `notices.system.ts` shows them.
 */
export interface Notice {
  /** What it is about, in a word or two. */
  readonly about: string;
  readonly title: string;
  readonly text?: string;
  readonly seconds?: number;
}

const SECONDS = 4.5;
/** Seconds between two, in which the first fades. */
const GAP = 0.35;

export class Notices {
  #waiting: Notice[] = [];
  #now: Notice | undefined;
  #left = 0;
  #gap = 0;

  /** The one on the screen. */
  get now(): Notice | undefined {
    return this.#now;
  }

  say(notice: Notice): void {
    this.#waiting.push(notice);
  }

  /** The next one takes the place of whatever is there, such as a countdown. */
  replace(notice: Notice): void {
    this.#waiting = [notice];
    this.#now = undefined;
    this.#gap = 0;
  }

  /** Removes everything, such as when another game is loaded. */
  clear(): void {
    this.#waiting = [];
    this.#now = undefined;
  }

  step(dt: number): void {
    this.#gap = Math.max(0, this.#gap - dt);
    if (this.#now) {
      this.#left -= dt;
      if (this.#left > 0) return;
      this.#now = undefined;
      this.#gap = GAP;
    }
    if (this.#gap > 0) return;
    this.#now = this.#waiting.shift();
    this.#left = this.#now?.seconds ?? SECONDS;
  }
}

export const notices = new Notices();
