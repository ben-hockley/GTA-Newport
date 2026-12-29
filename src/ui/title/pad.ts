/** A gamepad in a menu: one step for each push, and more while it is held. */

export type PadMove = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back';

type Pads = readonly (Pick<Gamepad, 'buttons' | 'axes' | 'mapping'> | null)[];

/** How far the stick must move, and how far back before it counts as let go. */
const [PUSHED, RESTING] = [0.6, 0.35];
/** Milliseconds until a held direction repeats, and between two repeats. */
const [WAIT, REPEAT] = [450, 130];
/** Of the standard layout. */
const BUTTONS: readonly (readonly [PadMove, number])[] = [['accept', 0], ['back', 1], ['up', 12], ['down', 13], ['left', 14], ['right', 15]];

export class MenuPad {
  /** What is held, and when it counts again. */
  #held: { readonly move: PadMove; next: number } | undefined;
  /** What is down when the menu opens belongs to whatever came before it. */
  #fresh = false;

  /** Once per frame. Returns what to do now, if anything. */
  read(pads: Pads, now: number): PadMove | undefined {
    const move = this.#moveOf(pads);
    if (!this.#fresh) {
      this.#fresh = move === undefined;
      return undefined;
    }
    if (move === undefined) {
      this.#held = undefined;
      return undefined;
    }
    if (this.#held?.move !== move) {
      this.#held = { move, next: now + WAIT };
      return move;
    }
    if (move === 'accept' || move === 'back' || now < this.#held.next) return undefined;
    this.#held.next = now + REPEAT;
    return move;
  }

  #moveOf(pads: Pads): PadMove | undefined {
    for (const pad of pads) {
      if (pad?.mapping !== 'standard') continue;
      const button = BUTTONS.find(([, index]) => pad.buttons[index]?.pressed === true);
      if (button) return button[0];
      const [x = 0, y = 0] = pad.axes;
      const upright = Math.abs(y) >= Math.abs(x);
      const way = upright ? (y < 0 ? 'up' : 'down') : x < 0 ? 'left' : 'right';
      if (Math.max(Math.abs(x), Math.abs(y)) > (this.#held?.move === way ? RESTING : PUSHED)) return way;
    }
    return undefined;
  }
}
