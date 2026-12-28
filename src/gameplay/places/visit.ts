/** One menu at a time, from the door to leaving, and the dark moments between. */
import { type OpenMenu, menus } from '../../engine/menus.ts';
import { wallet } from '../../engine/wallet.ts';
import type { Outcome, Page, Screen } from './page.ts';
import type { Place } from './places.ts';

/** What `Panel` does, for tests without a page. */
export interface PanelLike {
  show(page: Page, balance: number, colours: Pick<Place, 'paint' | 'board'>): void;
  say(text: string, refused?: boolean): void;
  hide(): void;
}

export class Visit {
  readonly #panel: PanelLike;
  readonly #place: Place;
  #menu: OpenMenu | undefined;
  #screen: Screen;
  readonly #onEnd: () => void;

  /** Not `isOpen` afterwards if there is another menu already. */
  constructor(panel: PanelLike, place: Place, screen: Screen, onEnd: () => void) {
    this.#panel = panel;
    this.#place = place;
    this.#screen = screen;
    this.#onEnd = onEnd;
    this.#menu = menus.open(() => {
      this.end();
    });
    if (this.#menu) this.#show();
  }

  get place(): Place {
    return this.#place;
  }

  get input(): OpenMenu['input'] | undefined {
    return this.#menu?.input;
  }

  choose(choice: Page['choices'][number]): void {
    if (!this.#menu) return;
    const { say = '', refused = false, next, leave = false }: Outcome = choice.choose();
    if (leave) {
      this.end();
      return;
    }
    if (next) this.#screen = next;
    this.#show();
    this.#panel.say(say, refused);
  }

  back(): void {
    const { back } = this.#screen();
    if (!back) {
      this.end();
      return;
    }
    this.#screen = back;
    this.#show();
  }

  end(): void {
    const menu = this.#menu;
    if (!menu) return;
    this.#menu = undefined;
    this.#panel.hide();
    this.#onEnd();
    menu.close();
  }

  #show(): void {
    this.#panel.show(this.#screen(), wallet.balance, this.#place);
  }
}

export interface CurtainLike {
  words(title: string, text: string): void;
  dark(): void;
  clear(): void;
}

/** Seconds: until it is dark, until the picture comes back, and how much longer if there is something to read. */
const [DARK, BACK, READ] = [0.65, 1, 1.5];

/** A moment of darkness in which something happens that nobody should see. */
export class Interlude {
  readonly #curtain: CurtainLike;
  #time = 0;
  #act: (() => { title: string; text: string } | undefined) | undefined;
  #left = 0;
  #thaw: (() => void) | undefined;

  constructor(curtain: CurtainLike) {
    this.#curtain = curtain;
  }

  get active(): boolean {
    return this.#thaw !== undefined;
  }

  /** `act` runs once it is dark, and may return something to read. */
  begin(act: () => { title: string; text: string } | undefined): void {
    if (this.active) return;
    this.#act = act;
    this.#time = 0;
    this.#left = BACK;
    this.#thaw = menus.freeze();
    this.#curtain.words('', '');
    this.#curtain.dark();
  }

  step(dt: number): void {
    if (!this.active) return;
    this.#time += dt;
    if (this.#act) {
      if (this.#time < DARK) return;
      const act = this.#act;
      this.#act = undefined;
      const words = act();
      if (!words) return;
      this.#curtain.words(words.title, words.text);
      this.#curtain.dark();
      this.#left += READ;
    } else if (this.#time > this.#left) this.cancel();
  }

  /** If it has not happened yet, it will not. */
  cancel(): void {
    if (!this.active) return;
    this.#act = undefined;
    this.#curtain.clear();
    this.#thaw?.();
    this.#thaw = undefined;
  }
}
