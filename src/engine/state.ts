/**
 * What the game as a whole is doing. Any folder may import `gameState`: the pause menu shows itself
 * when it becomes `paused`, the health system sets `dead`, and so on.
 *
 * Systems run in `playing`, `dead` and `arrested`. In `dead` and `arrested` the world carries on
 * but `world.input` reads as if nothing were pressed. In `paused` and `loading`, `fixedUpdate` is
 * not called and `update` gets a `dt` of 0.
 */
export type GameState = 'boot' | 'loading' | 'playing' | 'paused' | 'dead' | 'arrested';

const NEXT: Readonly<Record<GameState, readonly GameState[]>> = {
  boot: ['loading'],
  loading: ['playing'],
  playing: ['paused', 'dead', 'arrested', 'loading'],
  paused: ['playing', 'loading'],
  // Respawning goes straight back to playing, or through loading if the place must stream in.
  dead: ['playing', 'loading'],
  arrested: ['playing', 'loading'],
};

export type GameStateHandler = (state: GameState, previous: GameState) => void;

export class GameStateMachine {
  #current: GameState = 'boot';
  // Replaced, never changed, so handlers can subscribe and unsubscribe during a change.
  #handlers: readonly GameStateHandler[] = [];

  get current(): GameState {
    return this.#current;
  }

  /** Whether the world moves. */
  get simulating(): boolean {
    return this.#current === 'playing' || this.controlsLocked;
  }

  /** Whether the player has lost control of the character. */
  get controlsLocked(): boolean {
    return this.#current === 'dead' || this.#current === 'arrested';
  }

  /**
   * Changes state and tells the handlers. Returns false, and does nothing, if the change is not
   * allowed from the current state: someone already dead cannot be arrested.
   */
  set(next: GameState): boolean {
    const previous = this.#current;
    if (!NEXT[previous].includes(next)) return false;
    this.#current = next;
    for (const handler of this.#handlers) handler(next, previous);
    return true;
  }

  /** Returns a function that unsubscribes; call it in `System.dispose`. */
  onChange(handler: GameStateHandler): () => void {
    this.#handlers = [...this.#handlers, handler];
    return () => {
      this.#handlers = this.#handlers.filter((other) => other !== handler);
    };
  }
}

/** The game's state. */
export const gameState = new GameStateMachine();
