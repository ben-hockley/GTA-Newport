import { add, Text } from '../dom.ts';
import type { Target } from '../map/targets.ts';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Pixels that the card keeps from the edge of the map. */
const EDGE = 8;

/**
 * The top left corner of a card beside a marker at x, y, `gap` pixels from its middle and wholly on the map. To the
 * right if it fits there, then to the left, below and above.
 */
export function placeCard(x: number, y: number, card: Size, map: Size, gap: number): { left: number; top: number } {
  const keep = (at: number, size: number, room: number): number => Math.max(EDGE, Math.min(room - size - EDGE, at));
  const level = keep(y - card.height * 0.3, card.height, map.height);
  if (x + gap + card.width + EDGE <= map.width) return { left: Math.max(EDGE, x + gap), top: level };
  if (x - gap - card.width >= EDGE) return { left: x - gap - card.width, top: level };
  const left = keep(x - card.width / 2, card.width, map.width);
  const below = y + gap + card.height + EDGE <= map.height;
  return { left, top: keep(below ? y + gap : y - gap - card.height, card.height, map.height) };
}

/** What the map says about the marker that the player points at. */
export class PlaceCard {
  readonly element: HTMLElement;
  readonly #name: HTMLElement;
  readonly #welsh: Text;
  readonly #about: Text;
  readonly #description: Text;
  readonly #button: HTMLButtonElement;
  readonly #hint: Text;
  #size: Size = { width: 0, height: 0 };

  constructor(parent: HTMLElement, choose: () => void) {
    this.element = add(parent, 'div', 'ui-card');
    this.element.hidden = true;
    const text = add(this.element, 'div');
    text.setAttribute('aria-live', 'polite');
    this.#name = add(text, 'p', 'ui-card-name');
    this.#welsh = new Text(add(text, 'p', 'ui-welsh'));
    this.#welsh.element.lang = 'cy';
    this.#about = new Text(add(text, 'p', 'ui-card-about'));
    this.#description = new Text(add(text, 'p', 'ui-card-text'));
    const row = add(this.element, 'div', 'ui-card-row');
    this.#button = add(row, 'button');
    this.#button.type = 'button';
    this.#button.addEventListener('click', choose);
    this.#hint = new Text(add(row, 'span', 'ui-card-key'));
  }

  /** `key` is what chooses it without a mouse, or empty. */
  show(target: Target, chosen: boolean, key: string): void {
    this.#name.textContent = target.name;
    this.#welsh.set(target.welsh ?? '');
    this.#about.set(target.about);
    this.#description.set(target.description ?? '');
    this.#button.textContent = chosen ? 'Remove destination' : 'Set as destination';
    this.#button.classList.toggle('ui-quiet', chosen);
    this.#button.parentElement?.toggleAttribute('hidden', !target.fixed);
    this.#hint.set(key);
    this.element.hidden = false;
    this.#size = { width: this.element.offsetWidth, height: this.element.offsetHeight };
  }

  hide(): void {
    this.element.hidden = true;
  }

  /** Beside the marker at x, y. */
  place(x: number, y: number, map: Size, gap: number): void {
    const { left, top } = placeCard(x, y, this.#size, map, gap);
    this.element.style.translate = `${String(Math.round(left))}px ${String(Math.round(top))}px`;
  }
}
