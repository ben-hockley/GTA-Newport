/** Moves a setting of the audio graph without a click, and only when it has really changed. */
export class Glide {
  readonly #param: AudioParam;
  readonly #seconds: number;
  /** Changes smaller than this part of the value are left out. */
  readonly #least: number;
  #last = NaN;

  constructor(param: AudioParam, seconds = 0.03, least = 0.004) {
    this.#param = param;
    this.#seconds = seconds;
    this.#least = least;
  }

  get value(): number {
    return this.#last;
  }

  /** At once. Only for something that is silent. */
  jump(value: number, now: number): void {
    this.#param.cancelScheduledValues(now);
    this.#param.setValueAtTime(value, now);
    this.#last = value;
  }

  to(value: number, now: number, seconds = this.#seconds): void {
    if (Number.isNaN(this.#last)) {
      this.jump(value, now);
      return;
    }
    if (value === this.#last || (value !== 0 && Math.abs(value - this.#last) < this.#least * Math.max(Math.abs(value), 0.01))) return;
    this.#param.setTargetAtTime(value, now, seconds);
    this.#last = value;
  }
}
