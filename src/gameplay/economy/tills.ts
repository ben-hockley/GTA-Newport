/** The tills of the shops. One that was robbed is empty for a day, and so long the shop stays shut. */
import { DAY, tillOf } from './loot.ts';

export class Tills {
  /** Shops that were robbed, and the hour from which they are open again. */
  readonly #shut = new Map<string, number>();

  isOpen(shop: string, hour: number): boolean {
    return hour >= (this.#shut.get(shop) ?? 0);
  }

  /** Takes everything out, once. */
  empty(shop: string, hour: number): number {
    if (!this.isOpen(shop, hour)) return 0;
    this.#shut.set(shop, hour + DAY);
    return tillOf(shop, Math.floor(hour / DAY));
  }

  get shut(): Record<string, number> {
    return Object.fromEntries(this.#shut);
  }

  restore(shut: Readonly<Record<string, unknown>>): void {
    this.#shut.clear();
    for (const [shop, hour] of Object.entries(shut)) if (typeof hour === 'number' && Number.isFinite(hour)) this.#shut.set(shop, hour);
  }
}

export const tills = new Tills();
