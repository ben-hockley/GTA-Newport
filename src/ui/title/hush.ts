/** Keeps the game silent behind the title screen, without touching what the player has set. */
import type { Settings } from '../../engine/contracts.ts';

/** Nobody hears it, and nobody sets it, so that every other volume must come from the settings screen. */
const HUSHED = 1e-9;

export class Hush {
  readonly #audio: { master: Settings['audio']['master'] };
  #volume: number | undefined;

  constructor(audio: { master: number }) {
    this.#audio = audio;
  }

  /** Once per frame. The player may have set another volume since the last one. */
  hold(): void {
    if (this.#audio.master === HUSHED) return;
    this.#volume = this.#audio.master;
    this.#audio.master = HUSHED;
  }

  /** Puts back the volume that the player wants. */
  release(): void {
    if (this.#volume !== undefined && this.#audio.master === HUSHED) this.#audio.master = this.#volume;
    this.#volume = undefined;
  }
}
