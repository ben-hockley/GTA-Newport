import type { Notice } from '../notices.ts';
import './board.css';

/** A notice on the screen. The old words stay while they fade out. */
export class NoticeBoard {
  readonly #root = document.createElement('div');
  readonly #about = document.createElement('p');
  readonly #title = document.createElement('p');
  readonly #text = document.createElement('p');
  #shown: Notice | undefined;

  constructor() {
    this.#root.className = 'notice';
    this.#root.setAttribute('role', 'status');
    this.#about.className = 'notice-about';
    this.#title.className = 'notice-title';
    this.#root.append(this.#about, this.#title, this.#text);
    document.body.append(this.#root);
  }

  show(notice: Notice | undefined): void {
    if (notice === this.#shown) return;
    this.#shown = notice;
    this.#root.classList.toggle('notice-shown', notice !== undefined);
    if (!notice) return;
    this.#about.textContent = notice.about;
    this.#title.textContent = notice.title;
    this.#text.textContent = notice.text ?? '';
  }

  dispose(): void {
    this.#root.remove();
  }
}
