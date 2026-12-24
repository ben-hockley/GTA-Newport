/** "E  Open the garage", at the bottom of the screen. */
import './prompt.css';

export class Prompt {
  readonly #root = document.createElement('div');
  readonly #text = document.createElement('span');
  #shown = '';

  constructor() {
    this.#root.className = 'prompt';
    this.#root.setAttribute('role', 'status');
    const key = document.createElement('kbd');
    key.textContent = 'E';
    this.#root.append(key, this.#text);
    document.body.append(this.#root);
  }

  /** An empty text hides it. Cheap to call in every frame. */
  show(text: string): void {
    if (text === this.#shown) return;
    this.#shown = text;
    // The old words stay while they fade out.
    if (text !== '') this.#text.textContent = text;
    this.#root.classList.toggle('prompt-shown', text !== '');
  }

  dispose(): void {
    this.#root.remove();
  }
}
