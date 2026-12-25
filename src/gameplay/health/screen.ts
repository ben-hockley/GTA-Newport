/** What the player sees on top of the game while they are out. */
import type { DeathScreen } from './respawn.ts';
import './screen.css';

export class DeathOverlay implements DeathScreen {
  readonly #root = document.createElement('div');
  readonly #title = document.createElement('p');
  readonly #text = document.createElement('p');

  constructor() {
    this.#root.className = 'death';
    this.#root.setAttribute('role', 'status');
    this.#title.className = 'death-title';
    this.#root.append(this.#title, this.#text);
    document.body.append(this.#root);
  }

  words(title: string, text: string): void {
    this.#title.textContent = title;
    this.#text.textContent = text;
    this.#root.dataset.stage = 'words';
  }

  dark(): void {
    this.#root.dataset.stage = 'dark';
  }

  clear(): void {
    delete this.#root.dataset.stage;
  }

  dispose(): void {
    this.#root.remove();
  }
}
