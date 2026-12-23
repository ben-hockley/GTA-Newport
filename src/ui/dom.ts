/** Adds a new element to `parent`. */
export function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  name: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const created = document.createElement(name);
  if (className) created.className = className;
  if (text) created.textContent = text;
  parent.append(created);
  return created;
}

/** Text that touches the page only when it changes. */
export class Text {
  readonly element: HTMLElement;
  #shown = '';

  constructor(element: HTMLElement) {
    this.element = element;
    element.hidden = true;
  }

  /** An empty text takes no space. */
  set(text: string): void {
    if (text === this.#shown) return;
    this.#shown = text;
    this.element.textContent = text;
    this.element.hidden = text === '';
  }
}

/** Shows an element for a while and then fades it out. */
export class Fader {
  readonly #element: HTMLElement;
  #seconds = 0;
  #visible = false;

  constructor(element: HTMLElement) {
    this.#element = element;
    element.classList.add('ui-fade');
  }

  show(seconds: number): void {
    this.#seconds = Math.max(this.#seconds, seconds);
  }

  hide(): void {
    this.#seconds = 0;
  }

  /** `keep` shows it for as long as it is true. */
  update(dt: number, keep = false): void {
    this.#seconds = Math.max(0, this.#seconds - dt);
    const visible = keep || this.#seconds > 0;
    if (visible === this.#visible) return;
    this.#visible = visible;
    this.#element.classList.toggle('ui-shown', visible);
  }
}

/** The sign colour of a road number. */
export function roadSign(number: string): string {
  if (number.startsWith('M')) return 'ui-sign ui-sign-m';
  return number.startsWith('A') ? 'ui-sign ui-sign-a' : 'ui-sign ui-sign-b';
}
