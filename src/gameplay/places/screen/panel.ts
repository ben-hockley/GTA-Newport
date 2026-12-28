/** The menu of a shop, garage or safehouse: a painted sign with a list below it. Knows nothing of what is for sale. */
import type { InputState } from '../../../engine/contracts.ts';
import type { Choice, Page, Picture } from '../page.ts';
import './panel.css';

export interface PanelEvents {
  choose(choice: Choice): void;
  back(): void;
  /** The same element every time, so that nothing is drawn twice. */
  picture(name: Picture): HTMLElement;
}

export interface SignColours {
  readonly paint: number;
  readonly board: number;
}

/** How far the stick must move for a step, how far back before the next, and how long until it goes on by itself. */
const [STEP_AT, REST_AT] = [0.6, 0.3];
const [FIRST, NEXT] = [0.4, 0.12];
const css = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;
export const pounds = (amount: number): string => `£${amount.toLocaleString('en-GB')}`;

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, name: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(name);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

export class Panel {
  readonly #events: PanelEvents;
  readonly #root = document.createElement('div');
  readonly #name: HTMLElement;
  readonly #under: HTMLElement;
  readonly #balance: HTMLElement;
  readonly #list: HTMLElement;
  readonly #said: HTMLElement;
  #choices: readonly Choice[] = [];
  #buttons: HTMLButtonElement[] = [];
  #chosen = 0;
  #title = '';
  #wait = 0;
  #moved = false;

  constructor(events: PanelEvents) {
    this.#events = events;
    const root = this.#root;
    root.className = 'counter';
    root.hidden = true;
    // Holds the keyboard wherever the player clicks.
    root.tabIndex = -1;
    root.setAttribute('role', 'dialog');
    const panel = add(root, 'div', 'counter-panel');
    const sign = add(panel, 'div', 'counter-sign');
    this.#name = add(sign, 'h2', '');
    this.#under = add(sign, 'p', '');
    const row = add(panel, 'p', 'counter-balance');
    add(row, 'span', '', 'You have');
    this.#balance = add(row, 'strong', '');
    this.#list = add(panel, 'div', 'counter-list');
    this.#said = add(panel, 'p', 'counter-said');
    this.#said.setAttribute('role', 'status');
    const keys = add(panel, 'p', 'counter-keys');
    for (const [key, pad, does] of [['↑ ↓', 'Left stick', 'Look'], ['Enter', 'A', 'Choose'], ['Esc', 'B', 'Leave']] as const) {
      const hint = add(keys, 'span', '');
      add(hint, 'kbd', 'counter-key', key);
      add(hint, 'kbd', 'counter-pad', pad);
      hint.append(does);
    }
    root.addEventListener('keydown', this.#onKey);
    root.addEventListener('mousedown', (event) => {
      root.dataset.with = 'keys';
      // A click beside a button would take the keyboard away from them.
      if (!(event.target instanceof Element && event.target.closest('button'))) event.preventDefault();
    });
    document.body.append(root);
  }

  get isOpen(): boolean {
    return !this.#root.hidden;
  }

  /** `chosen` stays where it is if this is the same page with news. */
  show({ title, under, choices }: Page, balance: number, { paint, board }: SignColours): void {
    const same = this.isOpen && title === this.#title;
    this.#title = title;
    this.#choices = choices;
    this.#root.setAttribute('aria-label', title);
    this.#root.style.setProperty('--paint', css(paint));
    this.#root.style.setProperty('--board', css(board));
    this.#name.textContent = title;
    this.#under.textContent = under;
    this.#balance.textContent = pounds(balance);
    const top = this.#list.scrollTop;
    this.#list.replaceChildren();
    let group = '';
    this.#buttons = choices.map((choice, index) => {
      if (choice.group !== undefined && choice.group !== group) add(this.#list, 'h3', '', (group = choice.group));
      return this.#button(choice, index, balance);
    });
    this.#root.hidden = false;
    document.body.dataset.menu = '';
    if (same) this.#list.scrollTop = top;
    else {
      this.#list.scrollTop = 0;
      this.say('');
    }
    this.#choose(same ? Math.min(this.#chosen, choices.length - 1) : 0);
  }

  say(text: string, refused = false): void {
    this.#said.textContent = text;
    this.#said.classList.toggle('counter-refused', refused);
  }

  hide(): void {
    if (!this.isOpen) return;
    this.#root.hidden = true;
    delete document.body.dataset.menu;
    this.#buttons = [];
    this.#choices = [];
    this.#title = '';
  }

  /** Runs once a frame while open. Only a gamepad reaches `input`; the page hears the keyboard by itself. */
  update(input: InputState, dt: number): void {
    const y = input.axis('moveY');
    if (Math.abs(y) < REST_AT) this.#moved = false;
    this.#wait -= dt;
    if (Math.abs(y) > STEP_AT && (!this.#moved || this.#wait <= 0)) {
      this.#wait = this.#moved ? NEXT : FIRST;
      this.#moved = true;
      this.#root.dataset.with = 'pad';
      this.#step(-Math.sign(y));
    }
    if (input.pressed('sprint')) this.#press('pad');
    else if (input.pressed('reload')) this.#events.back();
  }

  dispose(): void {
    this.hide();
    this.#root.remove();
  }

  #button(choice: Choice, index: number, balance: number): HTMLButtonElement {
    const button = add(this.#list, 'button', '');
    button.type = 'button';
    if (choice.swatch !== undefined) add(button, 'i', 'counter-swatch').style.background = css(choice.swatch);
    if (choice.picture !== undefined) add(button, 'span', 'counter-picture').append(this.#events.picture(choice.picture));
    const words = add(button, 'span', 'counter-words');
    const name = add(words, 'span', 'counter-name');
    add(name, 'span', '', choice.label);
    if (choice.type !== undefined) add(name, 'span', 'counter-type', choice.type);
    if (choice.note !== undefined) add(words, 'small', '', choice.note);
    const { price } = choice;
    if (price !== undefined) add(button, 'span', price > balance ? 'counter-price counter-dear' : 'counter-price', pounds(price));
    else if (choice.mark !== undefined) add(button, 'span', 'counter-mark', choice.mark);
    button.addEventListener('click', () => {
      this.#choose(index);
      this.#events.choose(choice);
    });
    button.addEventListener('mousemove', () => {
      if (this.#chosen !== index) this.#choose(index);
    });
    return button;
  }

  readonly #onKey = (event: KeyboardEvent): void => {
    if (/^F\d+$/.test(event.code)) return;
    // The game hears nothing of it.
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    this.#root.dataset.with = 'keys';
    if (event.code === 'ArrowDown' || event.code === 'KeyS' || (event.code === 'Tab' && !event.shiftKey)) this.#step(1);
    else if (event.code === 'ArrowUp' || event.code === 'KeyW' || event.code === 'Tab') this.#step(-1);
    else if (event.repeat) return;
    else if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space' || event.code === 'KeyE') this.#press('keys');
    else if (event.code === 'Escape' || event.code === 'Backspace') this.#events.back();
  };

  #press(by: 'keys' | 'pad'): void {
    this.#root.dataset.with = by;
    const choice = this.#choices[this.#chosen];
    if (choice) this.#events.choose(choice);
  }

  #step(by: number): void {
    const count = this.#buttons.length;
    if (count === 0) return;
    this.say('');
    this.#choose((this.#chosen + by + count) % count);
  }

  #choose(index: number): void {
    this.#chosen = index;
    this.#buttons.forEach((button, i) => {
      button.tabIndex = i === index ? 0 : -1;
      button.classList.toggle('counter-chosen', i === index);
    });
    const button = this.#buttons[index];
    if (button) button.focus();
    else this.#root.focus();
    this.#choices[index]?.look?.();
  }
}
