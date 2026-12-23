/**
 * Keeps objects for reuse, for things that come and go during play such as bullets, sparks and
 * pedestrians. Fill it while loading and steady play creates no garbage.
 */
export class ObjectPool<T> {
  readonly #create: () => T;
  readonly #free: T[] = [];
  #inUse = 0;

  /** `size` objects are made at once. More are made if they run out. */
  constructor(create: () => T, size = 0) {
    this.#create = create;
    for (let i = 0; i < size; i++) this.#free.push(create());
  }

  get inUse(): number {
    return this.#inUse;
  }

  get available(): number {
    return this.#free.length;
  }

  /** The object is as its last user left it, so set every field. */
  acquire(): T {
    this.#inUse++;
    return this.#free.pop() ?? this.#create();
  }

  /** Gives an object back. The caller must not use it, or give it back, again. */
  release(item: T): void {
    if (this.#inUse === 0) throw new Error('Released more objects than were acquired');
    this.#inUse--;
    this.#free.push(item);
  }
}
