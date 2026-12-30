/** The best jumps and the dragons that were found, and how both are saved. */
import { numberIn, record } from '../../engine/saves.ts';

/** The longest jump at each place, in metres. */
export class JumpBook {
  readonly #best = new Map<string, number>();
  readonly #ids: ReadonlySet<string>;

  constructor(ids: Iterable<string>) {
    this.#ids = new Set(ids);
  }

  get done(): number {
    return this.#best.size;
  }

  get all(): number {
    return this.#ids.size;
  }

  best(id: string): number | undefined {
    return this.#best.get(id);
  }

  /** Returns what it was: the first one there, further than ever, or neither. */
  add(id: string, metres: number): 'first' | 'record' | 'nothing' {
    const best = this.#best.get(id);
    if (best !== undefined && metres <= best) return 'nothing';
    this.#best.set(id, metres);
    return best === undefined ? 'first' : 'record';
  }

  get saved(): Readonly<Record<string, number>> {
    return Object.fromEntries([...this.#best].map(([id, metres]) => [id, Math.round(metres * 10) / 10]));
  }

  restore(data: unknown): void {
    this.#best.clear();
    const saved = record(data);
    for (const id of this.#ids) {
      const metres = numberIn(saved[id], 0, 1000, 0);
      if (metres > 0) this.#best.set(id, metres);
    }
  }
}

/** Which of a set of things were found. */
export class Finds {
  readonly #found = new Set<string>();
  readonly #ids: ReadonlySet<string>;

  constructor(ids: Iterable<string>) {
    this.#ids = new Set(ids);
  }

  get found(): number {
    return this.#found.size;
  }

  get all(): number {
    return this.#ids.size;
  }

  has(id: string): boolean {
    return this.#found.has(id);
  }

  /** Returns false if it was found before. */
  add(id: string): boolean {
    if (this.#found.has(id)) return false;
    this.#found.add(id);
    return true;
  }

  get saved(): readonly string[] {
    return [...this.#found];
  }

  restore(data: unknown): void {
    this.#found.clear();
    if (Array.isArray(data)) for (const id of data as readonly unknown[]) if (typeof id === 'string' && this.#ids.has(id)) this.#found.add(id);
  }
}

export interface Result {
  /** The least time, in seconds. */
  readonly seconds: number;
  /** The best place in a race, from 1, or the best medal in a trial: 1 is gold, 3 bronze and 4 none. */
  readonly place: number;
}

/** The best results in the races and trials. */
export class RaceBook {
  readonly #best = new Map<string, Result>();
  readonly #ids: ReadonlySet<string>;

  constructor(ids: Iterable<string>) {
    this.#ids = new Set(ids);
  }

  best(id: string): Result | undefined {
    return this.#best.get(id);
  }

  /** Returns what was best before. */
  add(id: string, { seconds, place }: Result): Result | undefined {
    const best = this.#best.get(id);
    this.#best.set(id, best ? { seconds: Math.min(best.seconds, seconds), place: Math.min(best.place, place) } : { seconds, place });
    return best;
  }

  get saved(): Readonly<Record<string, Result>> {
    return Object.fromEntries([...this.#best].map(([id, { seconds, place }]) => [id, { seconds: Math.round(seconds * 100) / 100, place }]));
  }

  restore(data: unknown): void {
    this.#best.clear();
    const saved = record(data);
    for (const id of this.#ids) {
      const { seconds, place } = record(saved[id]);
      const [time, rank] = [numberIn(seconds, 0, 7200, 0), Math.round(numberIn(place, 1, 9, 0))];
      if (time > 0 && rank > 0) this.#best.set(id, { seconds: time, place: rank });
    }
  }
}
