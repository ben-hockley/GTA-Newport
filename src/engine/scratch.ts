import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';

/** Hands out the same objects again after every reset. */
class Arena<T> {
  readonly #create: () => T;
  readonly #items: T[] = [];
  #next = 0;

  constructor(create: () => T) {
    this.#create = create;
  }

  take(): T {
    let item = this.#items[this.#next];
    if (item === undefined) {
      item = this.#create();
      this.#items.push(item);
    }
    this.#next++;
    return item;
  }

  reset(): void {
    this.#next = 0;
  }
}

/**
 * Temporary maths objects for hot loops, instead of `new Vector3()`.
 *
 * What you take is yours until the current `fixedUpdate` or `update` pass ends; then everyone's are
 * reused. Never store one. In a loop over many items, take it once outside the loop.
 */
export class Scratch {
  readonly #vectors = new Arena(() => new Vector3());
  readonly #quaternions = new Arena(() => new Quaternion());
  readonly #matrices = new Arena(() => new Matrix4());

  vec3(x = 0, y = 0, z = 0): Vector3 {
    return this.#vectors.take().set(x, y, z);
  }

  /** Starts as no rotation. */
  quat(): Quaternion {
    return this.#quaternions.take().identity();
  }

  /** Starts as the identity. */
  mat4(): Matrix4 {
    return this.#matrices.take().identity();
  }

  /** Called by the game before each pass. */
  reset(): void {
    this.#vectors.reset();
    this.#quaternions.reset();
    this.#matrices.reset();
  }
}

export const scratch = new Scratch();
