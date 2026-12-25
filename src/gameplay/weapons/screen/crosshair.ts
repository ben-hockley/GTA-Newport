/** The crosshair: as wide as the shots may stray, red on someone, and with four ticks when a shot has hurt them. */
import type { PerspectiveCamera } from 'three/webgpu';
import type { WeaponDef } from '../catalogue.ts';
import type { Sight } from '../fighter.ts';
import { add } from './dom.ts';

/** Seconds that the ticks stay. */
const TICKS = 0.22;
/** Pixels between the middle and a line, at least. */
const NARROWEST = 3.5;

/** Half the width in pixels of a cone of shots, for a picture so many pixels tall. */
export function pixels(angle: number, fieldOfView: number, height: number): number {
  return (Math.tan(angle) / Math.tan((fieldOfView * Math.PI) / 360)) * (height / 2);
}

export class Crosshair {
  readonly #element: HTMLElement;
  readonly #hit: HTMLElement;
  #gap = -1;
  #look = '';
  #left = 0;

  constructor(root: HTMLElement) {
    this.#element = add(root, 'div', 'arms-crosshair');
    for (const side of ['up', 'right', 'down', 'left']) add(this.#element, 'i', `arms-line arms-${side}`);
    add(this.#element, 'i', 'arms-dot');
    this.#hit = add(root, 'div', 'arms-hit');
    for (let i = 0; i < 4; i++) add(this.#hit, 'i');
    this.#element.dataset.look = this.#hit.dataset.look = '';
  }

  /** A shot has hurt someone. */
  hit(killed: boolean, head: boolean): void {
    this.#left = killed ? TICKS * 1.8 : TICKS;
    this.#hit.dataset.look = killed ? 'killed' : head ? 'head' : 'hurt';
    // From the start again, if it is still there.
    this.#hit.getAnimations({ subtree: true }).forEach((each) => {
      each.currentTime = 0;
    });
  }

  update(dt: number, sight: Readonly<Sight>, held: WeaponDef, camera: PerspectiveCamera, visible: boolean): void {
    if (this.#left > 0 && (this.#left -= dt) <= 0) this.#hit.dataset.look = '';
    const shown = visible && sight.shown;
    const look = !shown ? '' : held.gun ? (held.gun.pellets > 1 ? 'ring' : 'lines') : 'dot';
    const state = `${look} ${sight.onTarget ? 'target' : ''} ${sight.blocked ? 'blocked' : ''}`;
    if (state !== this.#look) {
      this.#look = state;
      this.#element.dataset.look = look;
      this.#element.classList.toggle('arms-target', sight.onTarget);
      this.#element.classList.toggle('arms-blocked', sight.blocked);
    }
    if (!shown) return;
    const strays = sight.spread + ((held.gun?.spread.pellets ?? 0) * Math.PI) / 180;
    // In half pixels, so that the page is not touched for nothing.
    const gap = Math.round(Math.max(NARROWEST, pixels(strays, camera.fov, window.innerHeight)) * 2) / 2;
    if (gap === this.#gap) return;
    this.#gap = gap;
    this.#element.style.setProperty('--gap', `${String(gap)}px`);
  }
}
