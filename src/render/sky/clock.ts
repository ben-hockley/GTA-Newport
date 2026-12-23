import type { EventBus } from '../../engine/events.ts';

/** Day of the year that stands for each season. The sun's path and the moon's follow from it. */
export const SEASONS = { spring: 105, summer: 172, autumn: 288, winter: 355 } as const;
export type Season = keyof typeof SEASONS;

/**
 * The game's clock. Winter time (GMT) all year, so the sun is highest at about 12:12.
 *
 * Read `hours` and `day` freely, or listen for `timeChanged`. To skip time, call `set` or `skip`.
 */
export class Clock {
  /** How long a game day takes, in real minutes. */
  dayMinutes = 48;
  season: Season = 'autumn';
  #hours = 9.5;
  #day = 0;
  #events: EventBus | undefined;
  /** The minute that listeners know, counted from the first midnight. */
  #announced = -1;

  /** 0 up to but not including 24. */
  get hours(): number {
    return this.#hours;
  }

  /** Days since the game began, from 0. */
  get day(): number {
    return this.#day;
  }

  /** Hours since the midnight before the game began. */
  get total(): number {
    return this.#day * 24 + this.#hours;
  }

  /** Jumps to a time of the same day, or of `day`. Listeners hear at once. */
  set(hours: number, day = this.#day): void {
    if (!Number.isFinite(hours) || !Number.isInteger(day) || day < 0) throw new Error('Not a time');
    this.#hours = ((hours % 24) + 24) % 24;
    this.#day = day;
    this.#announce();
  }

  /** Lets some hours pass at once, for example while the player sleeps. */
  skip(hours: number): void {
    this.#move(Math.max(0, hours));
    this.#announce();
  }

  /** Called by the clock's system. */
  connect(events: EventBus | undefined): void {
    this.#events = events;
    this.#announced = -1;
  }

  /** Called by the clock's system. `seconds` is real time. */
  advance(seconds: number): void {
    this.#move((seconds * 24) / (this.dayMinutes * 60));
    if (this.#minute() !== this.#announced) this.#announce();
  }

  #move(hours: number): void {
    this.#hours += hours;
    while (this.#hours >= 24) {
      this.#hours -= 24;
      this.#day++;
    }
  }

  #minute(): number {
    // Adding up many small steps can end a hair before the full minute.
    return Math.floor(this.total * 60 + 1e-6);
  }

  #announce(): void {
    this.#announced = this.#minute();
    this.#events?.emit('timeChanged', { hours: this.#hours, day: this.#day });
  }
}

/** The clock of the running game. */
export const clock = new Clock();
