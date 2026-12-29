/**
 * Keeps the settings between sessions, apart from saved games: they belong to the computer, not to a game.
 *
 * Only what the player has changed is kept, so that better defaults still reach everyone else.
 */
import type { Settings } from '../../engine/contracts.ts';
import { settings } from '../../engine/settings.ts';
import { accept, type Field, FIELDS, type Value } from './fields.ts';

const KEY = 'gta-port-city.settings';

export type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

export class Preferences {
  readonly #settings: Settings;
  readonly #storage: Storage | undefined;
  readonly #defaults: ReadonlyMap<string, Value>;
  readonly #kept = new Map<string, Value>();

  constructor(target: Settings, storage: Storage | undefined) {
    this.#settings = target;
    this.#storage = storage;
    this.#defaults = new Map(FIELDS.map((field) => [field.id, this.get(field)]));
  }

  /** Puts everything in force that was kept. */
  load(): void {
    let data: unknown;
    try {
      data = JSON.parse(this.#storage?.getItem(KEY) ?? 'null');
    } catch {
      // Damaged, or the browser keeps nothing: the defaults will do.
    }
    if (typeof data !== 'object' || data === null) return;
    for (const field of FIELDS) {
      const value = accept(field, (data as Readonly<Record<string, unknown>>)[field.id]);
      if (value === undefined) continue;
      this.#kept.set(field.id, value);
      this.#write(field, value);
    }
  }

  get(field: Field): Value {
    return (this.#settings[field.group] as unknown as Readonly<Record<string, Value>>)[field.id] as Value;
  }

  /** In force at once, and kept. */
  set(field: Field, value: Value): void {
    const accepted = accept(field, value);
    if (accepted === undefined) return;
    this.#write(field, accepted);
    this.#kept.set(field.id, accepted);
    this.#keep();
  }

  /** Whether the graphics preset has been chosen, by the player or by the benchmark. */
  get hasPreset(): boolean {
    return this.#kept.has('preset');
  }

  /** Everything as at first, except the graphics preset, which was chosen for this computer. */
  reset(): void {
    for (const field of FIELDS) {
      if (field.id === 'preset') continue;
      this.#kept.delete(field.id);
      const value = this.#defaults.get(field.id);
      if (value !== undefined) this.#write(field, value);
    }
    this.#keep();
  }

  #write(field: Field, value: Value): void {
    (this.#settings[field.group] as unknown as Record<string, Value>)[field.id] = value;
  }

  #keep(): void {
    try {
      this.#storage?.setItem(KEY, JSON.stringify(Object.fromEntries(this.#kept)));
    } catch (error) {
      // They still count until the page closes.
      console.warn('The settings could not be kept', error);
    }
  }
}

/** Undefined where the browser keeps nothing. Even asking may fail. */
function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export const preferences = new Preferences(settings, typeof window === 'undefined' ? undefined : browserStorage());
