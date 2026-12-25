/** Loads what belongs to a district while the camera or the player is near it. */
import { type Area, distanceToArea } from '../streaming/grid.ts';

/**
 * Metres from a district's edge at which it is loaded and let go. Chunks turn solid at 200 m, and a car at 180 km/h
 * takes over two seconds from here to there.
 */
export const REACH = { load: 320, leave: 420 } as const;

export interface Place<T> {
  readonly area: Area;
  load(): Promise<T>;
  /** Takes back what `load` made. */
  drop(value: T): void;
}

interface Entry<T> {
  readonly place: Place<T>;
  promise: Promise<T> | undefined;
  value: T | undefined;
  /** Chunks that stand on it. */
  holds: number;
  near: boolean;
}

export class Nearby<T extends object> {
  readonly #entries: readonly Entry<T>[];
  readonly #onError: (error: unknown) => void;

  constructor(places: readonly Place<T>[], onError: (error: unknown) => void = console.error) {
    this.#entries = places.map((place) => ({ place, promise: undefined, value: undefined, holds: 0, near: false }));
    this.#onError = onError;
  }

  /** What is loaded of a district now. */
  get(i: number): T | undefined {
    return this.#entries[i]?.value;
  }

  /** Every frame. */
  update(camera: { readonly x: number; readonly z: number }, player: { readonly x: number; readonly z: number }): void {
    for (const own of this.#entries) {
      const away = Math.min(distanceToArea(own.place.area, camera.x, camera.z), distanceToArea(own.place.area, player.x, player.z));
      own.near = away < (own.near ? REACH.leave : REACH.load);
      if (own.near && !own.promise) this.#load(own).catch(this.#onError);
      else if (!own.near) this.#tidy(own);
    }
  }

  /** Loads all that is near a place, before the camera jumps there. */
  async arrive(x: number, z: number): Promise<void> {
    await Promise.all(this.#entries.map(async (own) => {
      if (distanceToArea(own.place.area, x, z) >= REACH.load) return;
      own.holds++;
      try {
        await this.#load(own);
      } finally {
        own.holds--;
      }
    }));
  }

  /** Loads a district and keeps it until `release`. */
  async hold(i: number): Promise<T | undefined> {
    const own = this.#entries[i];
    if (!own) return undefined;
    own.holds++;
    return this.#load(own);
  }

  release(i: number): void {
    const own = this.#entries[i];
    if (own) own.holds--;
  }

  #load(own: Entry<T>): Promise<T> {
    own.promise ??= own.place.load().then((value) => {
      own.value = value;
      return value;
    });
    return own.promise;
  }

  #tidy(own: Entry<T>): void {
    if (own.holds > 0 || own.value === undefined) return;
    own.place.drop(own.value);
    own.value = own.promise = undefined;
  }

  dispose(): void {
    for (const own of this.#entries) {
      if (own.value) own.place.drop(own.value);
      // Whatever is still on its way is dropped when it comes.
      else own.promise?.then((value) => { own.place.drop(value); }, () => undefined);
      own.value = own.promise = undefined;
    }
  }
}
