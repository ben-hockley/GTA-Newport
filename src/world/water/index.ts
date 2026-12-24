/**
 * The river, for other code in `src/world/` such as bridges and landmarks. Other folders find it through physics.
 * Read docs/water.md first.
 */
import type { Pier } from './marks.ts';

export type { LadderBody } from './access.ts';
export type { WaterBody } from './buoyancy.ts';
export type { Pier } from './marks.ts';

/** What draws the piers' foam. */
interface PierView {
  add(pier: Readonly<Pier>): () => void;
}

class River {
  readonly #piers = new Map<Readonly<Pier>, (() => void) | undefined>();
  #view: PierView | undefined;

  /** Puts foam around something that stands in the river. Works at any time. Returns a function that removes it. */
  addPier(pier: Readonly<Pier>): () => void {
    this.#piers.set(pier, this.#view?.add(pier));
    return () => {
      this.#piers.get(pier)?.();
      this.#piers.delete(pier);
    };
  }

  /** For the water system only. */
  show(view: PierView | undefined): void {
    this.#view = view;
    for (const pier of this.#piers.keys()) this.#piers.set(pier, view?.add(pier));
  }
}

export const river = new River();
