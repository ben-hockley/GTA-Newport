/**
 * How any folder lets time pass at once, such as while the player sleeps:
 *
 *     time.skip(8);
 *
 * To follow the time, listen for `timeChanged`. `src/render/sky/` keeps the clock.
 */
export interface TimeSource {
  /** 0 up to but not including 24. */
  readonly hours: number;
  /** Days since the game began, from 0. */
  readonly day: number;
  skip(hours: number): void;
}

class Time implements TimeSource {
  #source: TimeSource | undefined;

  /** Called by `src/render/sky/`. */
  provide(source: TimeSource | undefined): void {
    this.#source = source;
  }

  get hours(): number {
    return this.#source?.hours ?? 12;
  }

  get day(): number {
    return this.#source?.day ?? 0;
  }

  /** Hours since the midnight before the game began. */
  get total(): number {
    return this.day * 24 + this.hours;
  }

  skip(hours: number): void {
    this.#source?.skip(hours);
  }
}

export const time = new Time();
