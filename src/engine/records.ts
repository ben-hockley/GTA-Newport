/**
 * What the Stats tab of the pause screen shows besides its own counts:
 *
 *     const stop = records.add('jumps', () => ({ title: 'Stunt jumps', rows: [['Over the M4', '61 m']] }));
 *
 * Whoever adds a section saves what is in it. The function is called when the tab opens.
 */
export interface RecordSection {
  readonly title: string;
  /** A line under the title, such as how many there are. */
  readonly text?: string;
  readonly rows: readonly (readonly [label: string, value: string])[];
}

export class Records {
  readonly #sections = new Map<string, () => RecordSection>();

  /** Returns a function that takes it out again. */
  add(id: string, read: () => RecordSection): () => void {
    this.#sections.set(id, read);
    return () => {
      if (this.#sections.get(id) === read) this.#sections.delete(id);
    };
  }

  sections(): readonly RecordSection[] {
    return [...this.#sections.values()].map((read) => read());
  }
}

export const records = new Records();
