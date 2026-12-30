import './tally.css';

/** What a running activity counts, at the right edge of the picture: "Position 2/4", "Lap 1/2". */
export class Tally {
  readonly #root = document.createElement('div');
  readonly #rows = document.createElement('dl');
  readonly #foot = document.createElement('p');
  readonly #cells: { readonly label: HTMLElement; readonly value: HTMLElement }[] = [];

  constructor() {
    this.#root.className = 'tally';
    this.#root.append(this.#rows, this.#foot);
    document.body.append(this.#root);
  }

  /** Nothing hides it. */
  show(rows?: readonly (readonly [label: string, value: string])[], foot = ''): void {
    this.#root.classList.toggle('tally-shown', rows !== undefined);
    if (!rows) return;
    rows.forEach(([label, value], i) => {
      let cell = this.#cells[i];
      if (!cell) {
        cell = { label: document.createElement('dt'), value: document.createElement('dd') };
        this.#cells.push(cell);
        this.#rows.append(cell.label, cell.value);
      }
      write(cell.label, label);
      write(cell.value, value);
    });
    this.#cells.forEach(({ label, value }, i) => { label.hidden = value.hidden = i >= rows.length; });
    write(this.#foot, foot);
  }

  dispose(): void {
    this.#root.remove();
  }
}

function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
