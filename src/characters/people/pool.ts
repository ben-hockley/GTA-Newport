/** Shares out numbered places, such as parts of a buffer. The lowest free one goes first. */
export class Pool {
  readonly #free: number[];

  constructor(size: number) {
    this.#free = Array.from({ length: size }, (_, i) => size - 1 - i);
  }

  get left(): number {
    return this.#free.length;
  }

  take(): number | undefined {
    return this.#free.pop();
  }

  give(place: number): void {
    this.#free.push(place);
  }
}
