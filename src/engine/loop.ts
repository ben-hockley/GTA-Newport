/** Length of a simulation step in seconds. The simulation always runs at 60 Hz. */
export const FIXED_STEP = 1 / 60;

/**
 * The longest frame that is simulated, in seconds. After a stall the game carries on from where it
 * was instead of catching up, so nothing jumps. Below 10 fps the game runs in slow motion.
 */
export const MAX_FRAME = 0.1;

/** Absorbs rounding, so that 60 frames of 1/60 s are 60 steps and not 59. */
const EPSILON = 1e-9;

/** Limits a frame time to what the game simulates. Clocks can also stand still or go backwards. */
export function clampFrame(seconds: number): number {
  return seconds > 0 ? Math.min(seconds, MAX_FRAME) : 0;
}

/** Turns frames of any length into fixed steps. */
export class FixedLoop {
  #accumulator = 0;

  /** How far the present lies between the last two steps, from 0 to 1. */
  get alpha(): number {
    return Math.min(1, Math.max(0, this.#accumulator / FIXED_STEP));
  }

  /**
   * Adds a frame and runs the steps that are due. `step` returns false to stop at once, for example
   * because the game was paused; the time left over is then dropped.
   */
  advance(seconds: number, step: () => boolean): void {
    this.#accumulator += clampFrame(seconds);
    while (this.#accumulator >= FIXED_STEP - EPSILON) {
      this.#accumulator -= FIXED_STEP;
      if (!step()) {
        this.#accumulator = 0;
        return;
      }
    }
  }
}
