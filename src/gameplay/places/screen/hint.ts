/** "E  Have it resprayed", for someone at the wheel, and short messages in the same place. */
export class Hint {
  readonly #root = document.createElement('div');
  readonly #key = document.createElement('kbd');
  readonly #text = document.createElement('span');
  #shown = '';
  #seconds = 0;

  constructor() {
    this.#root.className = 'prompt places-hint';
    this.#root.setAttribute('role', 'status');
    this.#key.textContent = 'E';
    this.#root.append(this.#key, this.#text);
    document.body.append(this.#root);
  }

  /** A message, for some seconds. It goes before any offer. */
  tell(text: string, seconds = 4): void {
    this.#seconds = seconds;
    this.#show(text, false);
  }

  /** Once a frame: what E does here, or nothing. */
  update(dt: number, offer: string): void {
    this.#seconds = Math.max(0, this.#seconds - dt);
    if (this.#seconds === 0) this.#show(offer, true);
  }

  #show(text: string, isOffer: boolean): void {
    if (text === this.#shown) return;
    this.#shown = text;
    // The old words stay while they fade out.
    if (text !== '') {
      this.#text.textContent = text;
      this.#key.hidden = !isOffer;
    }
    this.#root.classList.toggle('prompt-shown', text !== '');
  }

  dispose(): void {
    this.#root.remove();
  }
}
