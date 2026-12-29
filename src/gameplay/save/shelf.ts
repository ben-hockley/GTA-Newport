/** Where saved games are kept between sessions. */
import type { Slot } from '../../engine/saves.ts';

export interface Stored {
  readonly text: string;
  /** See `checksum`. */
  readonly sum: number;
}

/** Two saves for each slot: the latest, and the one before in case the latest is damaged. */
export interface Shelf {
  /** Both as they are found, which may be anything. */
  read(slot: Slot): Promise<readonly [latest: unknown, before: unknown]>;
  /** Both change, or neither. `before` is what is to be kept besides, or undefined to keep what is there. */
  write(slot: Slot, latest: Stored, before: Stored | undefined): Promise<void>;
  remove(slot: Slot): Promise<void>;
}

const [DATABASE, STORE] = ['gta-port-city', 'saves'];
const keysOf = (slot: Slot): readonly [string, string] => [String(slot), `${String(slot)}-before`];

export class DatabaseShelf implements Shelf {
  #database: Promise<IDBDatabase> | undefined;

  async read(slot: Slot): Promise<readonly [unknown, unknown]> {
    const [latest, before] = keysOf(slot);
    const found: [unknown, unknown] = [undefined, undefined];
    await this.#run('readonly', (store) => {
      for (const [i, key] of [latest, before].entries()) {
        const request = store.get(key);
        request.onsuccess = () => {
          found[i] = request.result;
        };
      }
    });
    return found;
  }

  write(slot: Slot, latest: Stored, before: Stored | undefined): Promise<void> {
    const [key, other] = keysOf(slot);
    return this.#run('readwrite', (store) => {
      if (before) store.put(before, other);
      store.put(latest, key);
    });
  }

  remove(slot: Slot): Promise<void> {
    return this.#run('readwrite', (store) => {
      for (const key of keysOf(slot)) store.delete(key);
    });
  }

  async #run(mode: IDBTransactionMode, work: (store: IDBObjectStore) => void): Promise<void> {
    const database = await this.#open();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const fail = (): void => {
        reject(transaction.error ?? new Error('The browser did not save'));
      };
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onerror = transaction.onabort = fail;
      work(transaction.objectStore(STORE));
    });
  }

  #open(): Promise<IDBDatabase> {
    this.#database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => {
        const database = request.result;
        // Another tab may delete it, and the browser may close it. The next call opens it again.
        database.onclose = () => {
          this.#database = undefined;
        };
        database.onversionchange = () => {
          database.close();
          this.#database = undefined;
        };
        resolve(database);
      };
      request.onerror = () => {
        this.#database = undefined;
        reject(request.error ?? new Error('The browser keeps nothing'));
      };
    });
    return this.#database;
  }
}
