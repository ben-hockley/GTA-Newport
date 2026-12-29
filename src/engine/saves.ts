/**
 * What there is to save, and the calls to keep it and bring it back:
 *
 *     const stop = saves.add('garage', { read: () => garage.saved, write: (data) => garage.restore(data) });
 *     saves.save();                         // The player has gone to bed.
 *     await saves.games?.load(2);           // The player has picked a game from the list.
 *
 * `read` returns plain data that JSON can hold. `write` gets it back, perhaps from an older version or from a file that
 * someone has changed, so it checks everything. `src/gameplay/save/` keeps it. docs/saves.md explains the rest.
 */
export interface SavedPart {
  read(): unknown;
  write(data: unknown): void;
}

/** The autosave comes first. The player chooses among the others. */
export const SLOTS = ['auto', 1, 2, 3] as const;
export type Slot = (typeof SLOTS)[number];

/** What a list of saved games shows about each. */
export interface SavedGame {
  readonly slot: Slot;
  /** Milliseconds since 1970. */
  readonly savedAt: number;
  /** Where the player stood. The interface knows what that place is called. */
  readonly x: number;
  readonly z: number;
  readonly money: number;
  /** The game's own time: days from 0, and hours from 0 up to 24. */
  readonly day: number;
  readonly hours: number;
  /** How long this game has been played. */
  readonly seconds: number;
}

export type ImportResult = 'done' | 'damaged' | 'newer' | 'failed';

/** For the pause screen and the title screen. */
export interface SavedGames {
  /** The latest first. Empty slots, and those that cannot be read at all, are left out. */
  list(): Promise<SavedGame[]>;
  /** Why the game cannot be saved at the moment, in words for the player. */
  readonly objection: string | undefined;
  /** Returns whether it was saved. */
  save(slot: Slot): Promise<boolean>;
  /** Resolves once the player stands there and the picture is back, or at once with false if there is nothing to load. */
  load(slot: Slot): Promise<boolean>;
  /** Starts a new game. The saved ones stay until the autosave replaces its own. */
  begin(): Promise<void>;
  remove(slot: Slot): Promise<void>;
  /** The text of a file that `importFile` accepts. */
  exportFile(slot: Slot): Promise<string | undefined>;
  /** Puts it into a slot. It does not load it. */
  importFile(text: string, slot: Slot): Promise<ImportResult>;
}

export interface SaveSource extends SavedGames {
  /** Returns false if the game cannot be saved now, or could not be the last time. */
  autosave(): boolean;
}

export class Saves {
  readonly #parts = new Map<string, SavedPart>();
  #source: SaveSource | undefined;
  /**
   * Set by `src/main.ts`. Loads the surroundings of a place, and resolves when they are there. The picture stays dark
   * until then.
   */
  prepare: (x: number, z: number) => Promise<unknown> = () => Promise.resolve();

  /** Called by `src/gameplay/save/`. */
  provide(source: SaveSource | undefined): void {
    this.#source = source;
  }

  /** Undefined until the game has started. */
  get games(): SavedGames | undefined {
    return this.#source;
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

  /** Saves over the autosave. Returns whether it did. */
  save(): boolean {
    return this.#source?.autosave() ?? false;
  }
}

export const saves = new Saves();

/** For `write`, which cannot trust what it gets. */
export function record(data: unknown): Readonly<Record<string, unknown>> {
  return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
}

/** A number from `least` to `most`, or `fallback` if it is none. */
export function numberIn(data: unknown, least: number, most: number, fallback: number): number {
  return typeof data === 'number' && Number.isFinite(data) ? Math.min(most, Math.max(least, data)) : fallback;
}
