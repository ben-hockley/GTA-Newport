/**
 * Where an activity sends the player, on the minimap:
 *
 *     const done = guidance.lead({ x: 116, z: -409 });   // The way there takes the place of the player's own waypoint.
 *     done();                                            // Which then comes back.
 *
 * The interface draws it.
 */
export interface Goal {
  readonly x: number;
  readonly z: number;
}

export class Guidance {
  #goal: Goal | undefined;

  get goal(): Goal | undefined {
    return this.#goal;
  }

  /** Takes the place of the goal before. Returns a function that ends it, unless there is another by then. */
  lead({ x, z }: Goal): () => void {
    const goal = { x, z };
    this.#goal = goal;
    return () => {
      if (this.#goal === goal) this.#goal = undefined;
    };
  }
}

export const guidance = new Guidance();
