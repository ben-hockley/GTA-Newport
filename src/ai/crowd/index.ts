/** For pages and tools that move the camera: see `crowd.system.ts`. */
export interface CrowdControl {
  /** Fills a place with people at once, as if they had always been there. */
  arrive(x: number, z: number): Promise<void>;
  /** Who is out, for tests and the overlay. `ms` is the processor time of the latest step. */
  readonly stats: { readonly people: number; readonly near: number; readonly ms: number };
}

class CrowdHandle {
  #control: CrowdControl | undefined;

  provide(control: CrowdControl | undefined): void {
    this.#control = control;
  }

  async arrive(x: number, z: number): Promise<void> {
    await this.#control?.arrive(x, z);
  }

  get stats(): CrowdControl['stats'] | undefined {
    return this.#control?.stats;
  }
}

export const crowd = new CrowdHandle();
