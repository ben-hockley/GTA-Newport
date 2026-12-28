/**
 * The player's money, in whole pounds. It is never less than nothing.
 *
 *     wallet.earn(20);
 *     if (wallet.spend(350)) armoury.give('shotgun', 14);
 *     wallet.charge(50);   // Takes what there is, up to £50.
 *
 * Every change is told as `moneyChanged`. docs/economy.md says where money comes from and goes.
 */
import type { EventBus } from './events.ts';

/** What the player begins with. */
const START = 250;
/** Nobody can carry more. Whole pounds stay exact up to here. */
export const MOST = 999_999_999;

/** From nothing up to `MOST`. What is not a number is nothing. */
const whole = (pounds: number): number => (Number.isNaN(pounds) ? 0 : Math.min(MOST, Math.max(0, Math.round(pounds))));

export class Wallet {
  #balance = START;
  #events: EventBus | undefined;

  get balance(): number {
    return this.#balance;
  }

  /** Tells the balance now, and from now on every change of it. Returns a function that stops it. */
  announce(events: EventBus): () => void {
    this.#events = events;
    events.emit('moneyChanged', { balance: this.#balance, previous: this.#balance });
    return () => {
      if (this.#events === events) this.#events = undefined;
    };
  }

  earn(pounds: number): void {
    this.#set(whole(this.#balance + whole(pounds)));
  }

  /** Returns false, and takes nothing, if there is not enough. A price that is not a number cannot be paid. */
  spend(pounds: number): boolean {
    if (Number.isNaN(pounds) || pounds > this.#balance) return false;
    const price = whole(pounds);
    if (price > this.#balance) return false;
    this.#set(this.#balance - price);
    return true;
  }

  /** Returns how much it took. */
  charge(pounds: number): number {
    const taken = Math.min(this.#balance, whole(pounds));
    this.#set(this.#balance - taken);
    return taken;
  }

  /** For a saved game: from now on there is this much. */
  restore(balance: number): void {
    this.#set(whole(balance));
  }

  #set(balance: number): void {
    const previous = this.#balance;
    if (balance === previous) return;
    this.#balance = balance;
    this.#events?.emit('moneyChanged', { balance, previous });
  }
}

export const wallet = new Wallet();
