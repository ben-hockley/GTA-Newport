/** The weapon wheel. Hold Tab, move the mouse or stick towards a weapon, and let go. A tap takes out the last one. */
import type { InputState } from '../../../engine/contracts.ts';
import type { Arsenal } from '../arsenal.ts';
import { type WeaponDef, WEAPONS } from '../catalogue.ts';
import { add } from './dom.ts';
import { icon } from './icons.ts';

/** Seconds until it shows. */
const TAP = 0.16;
/** How far the mouse has to go, in radians of the camera, and how far it can. */
const LEAST = 0.05;
const MOST = 0.16;
const STEP = (2 * Math.PI) / WEAPONS.length;

/** Which part of a wheel with so many parts a movement points at. The first is at the top, and they go clockwise. */
export function sectorOf(right: number, up: number, parts: number): number {
  const turn = Math.atan2(right, up) / (2 * Math.PI);
  return Math.round((turn + 1) * parts) % parts;
}

export class Wheel {
  /** It is on the screen, or may soon be. */
  open = false;
  readonly #arsenal: Arsenal;
  readonly #element: HTMLElement;
  readonly #name: HTMLElement;
  readonly #rounds: HTMLElement;
  readonly #cells: HTMLElement[] = [];
  readonly #counts: HTMLElement[] = [];
  #time = 0;
  #right = 0;
  #up = 0;
  #choice: WeaponDef | undefined;
  #last = 'fists';
  #shown = false;

  constructor(root: HTMLElement, arsenal: Arsenal) {
    this.#arsenal = arsenal;
    this.#element = add(root, 'div', 'arms-wheel');
    WEAPONS.forEach(({ id, slot }, i) => {
      const cell = add(this.#element, 'div', 'arms-cell');
      cell.style.setProperty('--x', String(Math.sin(i * STEP)));
      cell.style.setProperty('--y', String(-Math.cos(i * STEP)));
      cell.append(icon(id));
      add(cell, 'span', 'arms-slot', slot);
      this.#cells.push(cell);
      this.#counts.push(add(cell, 'span', 'arms-count'));
    });
    const middle = add(this.#element, 'div', 'arms-middle');
    this.#name = add(middle, 'p', 'arms-name');
    this.#rounds = add(middle, 'p', 'arms-rounds');
  }

  /** Returns the weapon that has been chosen, once. `able` is whether the player may change weapon now. */
  update(dt: number, input: InputState, able: boolean): string | undefined {
    const { held } = this.#arsenal;
    if (!this.open) {
      if (!able || !input.pressed('weaponWheel')) return undefined;
      this.open = true;
      this.#time = this.#right = this.#up = 0;
      this.#choice = held;
      return undefined;
    }
    if (!able) {
      this.close();
      return undefined;
    }
    this.#time += dt;
    this.#right += input.axis('lookX');
    this.#up += input.axis('lookY');
    const far = Math.hypot(this.#right, this.#up);
    if (far > MOST) {
      this.#right *= MOST / far;
      this.#up *= MOST / far;
    }
    if (far > LEAST) {
      const pointed = WEAPONS[sectorOf(this.#right, this.#up, WEAPONS.length)];
      if (pointed && this.#has(pointed)) this.#choose(pointed);
    }
    if (!this.#shown && (this.#time > TAP || far > LEAST)) this.#show();
    if (input.held('weaponWheel')) return undefined;
    const chosen = this.#shown ? this.#choice?.id : this.#last;
    this.close();
    return chosen;
  }

  /** Remembers what was held before, for a tap. */
  changed(before: string): void {
    this.#last = before;
  }

  close(): void {
    this.open = this.#shown = false;
    this.#element.classList.remove('arms-open');
    delete document.body.dataset.choosing;
  }

  #has({ id }: WeaponDef): boolean {
    return this.#arsenal.all.some((each) => each.id === id);
  }

  #show(): void {
    this.#shown = true;
    this.#element.classList.add('arms-open');
    document.body.dataset.choosing = '';
    const carried = new Map(this.#arsenal.carried().map((each) => [each.weapon, each]));
    WEAPONS.forEach(({ id }, i) => {
      const own = carried.get(id);
      this.#cells[i]?.classList.toggle('arms-missing', !own);
      const count = this.#counts[i];
      if (count) count.textContent = own?.spare === null || !own ? '' : String((own.loaded ?? 0) + own.spare);
    });
    if (this.#choice) this.#choose(this.#choice);
  }

  #choose(choice: WeaponDef): void {
    this.#choice = choice;
    if (!this.#shown) return;
    WEAPONS.forEach((each, i) => this.#cells[i]?.classList.toggle('arms-chosen', each === choice));
    this.#name.textContent = choice.name;
    const own = this.#arsenal.carried().find(({ weapon }) => weapon === choice.id);
    this.#rounds.textContent = own?.spare === null || !own ? '' : own.loaded === null ? `${String(own.spare)} left` : `${String(own.loaded)} / ${String(own.spare)}`;
  }
}
