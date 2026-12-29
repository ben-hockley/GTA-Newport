/** The slots and what is in them. Knows nothing of the game that runs. */
import { type ImportResult, numberIn, record, type SavedGame, type Slot, SLOTS } from '../../engine/saves.ts';
import { checksum, decode, encode, type SaveFile } from './format.ts';
import type { Shelf, Stored } from './shelf.ts';

const MOST = Number.MAX_SAFE_INTEGER;

/** What was stored, if it is still whole. */
function whole(data: unknown): Stored | undefined {
  const { text, sum } = record(data);
  return typeof text === 'string' && typeof sum === 'number' && checksum(text) === sum ? { text, sum } : undefined;
}

function open(data: unknown): SaveFile | undefined {
  const stored = whole(data);
  const file = stored && decode(stored.text);
  return typeof file === 'object' ? file : undefined;
}

const wrap = (text: string): Stored => ({ text, sum: checksum(text) });

export class SaveLibrary {
  readonly #shelf: Shelf;
  /** One after the other, or two saves at the same moment could each keep the wrong one besides. */
  #last: Promise<unknown> = Promise.resolve();

  constructor(shelf: Shelf) {
    this.#shelf = shelf;
  }

  /** The latest save of a slot that can be read. */
  async read(slot: Slot): Promise<SaveFile | undefined> {
    const [latest, before] = await this.#inTurn(() => this.#shelf.read(slot));
    return open(latest) ?? open(before);
  }

  write(slot: Slot, file: SaveFile): Promise<void> {
    return this.#put(slot, encode(file));
  }

  remove(slot: Slot): Promise<void> {
    return this.#inTurn(() => this.#shelf.remove(slot));
  }

  async list(): Promise<SavedGame[]> {
    const files = await Promise.all(SLOTS.map(async (slot) => ({ slot, file: await this.read(slot) })));
    return files
      .flatMap(({ slot, file }) => (file ? [summary(slot, file)] : []))
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  async exportFile(slot: Slot): Promise<string | undefined> {
    const file = await this.read(slot);
    return file && encode(file);
  }

  async importFile(text: string, slot: Slot): Promise<ImportResult> {
    const file = decode(text);
    if (typeof file === 'string') return file;
    await this.write(slot, file);
    return 'done';
  }

  #put(slot: Slot, text: string): Promise<void> {
    return this.#inTurn(async () => {
      const [latest] = await this.#shelf.read(slot);
      // A damaged one must not take the place of the good one before it.
      await this.#shelf.write(slot, wrap(text), open(latest) ? whole(latest) : undefined);
    });
  }

  #inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#last.then(work);
    this.#last = result.catch(() => undefined);
    return result;
  }
}

function summary(slot: Slot, { savedAt, parts }: SaveFile): SavedGame {
  const [place, clock, stats] = [record(parts.player), record(parts.clock), record(parts.stats)];
  return {
    slot,
    savedAt,
    x: numberIn(place.x, -MOST, MOST, 0),
    z: numberIn(place.z, -MOST, MOST, 0),
    money: numberIn(parts.money, 0, MOST, 0),
    day: Math.floor(numberIn(clock.day, 0, MOST, 0)),
    hours: numberIn(clock.hours, 0, 23.999, 0),
    seconds: numberIn(stats.seconds, 0, MOST, 0),
  };
}
