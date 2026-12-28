/**
 * What there is to save, and the moment to do it:
 *
 *     const stop = saves.add('garage', { read: () => garage.saved, write: (data) => garage.restore(data) });
 *     saves.save();        // The player has gone to bed.
 *
 * `read` returns plain data that JSON can hold. `write` gets it back, perhaps from an older version or from a file that
 * someone has changed, so it checks everything. `src/gameplay/save/` (#41) will keep it between sessions. Until then
 * `save` does nothing and returns false.
 */
export interface SavedPart {
  read(): unknown;
  write(data: unknown): void;
}

export class Saves {
  readonly #parts = new Map<string, SavedPart>();
  #keep: (() => boolean) | undefined;

  /** Called by `src/gameplay/save/`. `keep` returns whether it has saved. */
  provide(keep: (() => boolean) | undefined): void {
    this.#keep = keep;
  }

  get parts(): ReadonlyMap<string, SavedPart> {
    return this.#parts;
  }

  /** Returns a function that takes it out again. */
  add(id: string, part: SavedPart): () => void {
    this.#parts.set(id, part);
    return () => {
      if (this.#parts.get(id) === part) this.#parts.delete(id);
    };
  }

  /** Returns whether it was saved. */
  save(): boolean {
    return this.#keep?.() ?? false;
  }
}

export const saves = new Saves();
