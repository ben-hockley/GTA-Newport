/**
 * How a folder shows a menu on top of the running game, such as a shop's:
 *
 *     const menu = menus.open(() => { ... });     // Called when Start, or Esc in the browser, wants it gone.
 *     menu?.input.pressed('sprint');              // A on a gamepad. The game itself reads nothing meanwhile.
 *     menu?.close();
 *
 * The world goes on, the mouse is free to click, and the player does nothing. For a full stop there is the pause screen.
 * The game's own input supplies it.
 */
import type { InputState } from './contracts.ts';

export interface MenuSource {
  /** Every device, whatever is blocked. */
  readonly input: InputState;
  /** Hides input from the game's systems until the returned function is called. */
  block(): () => void;
}

export interface OpenMenu {
  readonly input: InputState;
  /** May be called twice. */
  close(): void;
}

export class Menus {
  #source: MenuSource | undefined;
  #back: (() => void) | undefined;
  #onChange: ((open: boolean) => void) | undefined;

  /** Called by the game. */
  provide(source: MenuSource | undefined): void {
    this.#source = source;
  }

  /** For whoever looks after the mouse. */
  watch(handler: ((open: boolean) => void) | undefined): void {
    this.#onChange = handler;
  }

  get isOpen(): boolean {
    return this.#back !== undefined;
  }

  /** Undefined if there is a menu already, or no game. */
  open(back: () => void): OpenMenu | undefined {
    if (this.#back || !this.#source) return undefined;
    const { input } = this.#source;
    const unblock = this.#source.block();
    this.#back = back;
    this.#onChange?.(true);
    return {
      input,
      close: () => {
        if (this.#back !== back) return;
        this.#back = undefined;
        unblock();
        this.#onChange?.(false);
      },
    };
  }

  /** Asks the open menu to close. */
  back(): void {
    this.#back?.();
  }

  /** Keeps the player still for a moment, such as while the picture is dark. Call what it returns. */
  freeze(): () => void {
    return this.#source?.block() ?? (() => undefined);
  }
}

export const menus = new Menus();
