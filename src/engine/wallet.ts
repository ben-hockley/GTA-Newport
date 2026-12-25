/**
 * The player's money, in whole pounds. It is never less than nothing.
 *
 *     wallet.earn(20);
 *     if (wallet.spend(350)) armoury.give('shotgun', 14);
 *     wallet.charge(50);   // Takes what there is, up to £50.
 *
 * Every change is told as `moneyChanged`.
 */
import type { EventBus } from './events.ts';

/** What the player begins with, until there is a way to earn some (#40). */
const START = 250;

const whole = (pounds: number): number => Math.max(0, Math.round(pounds));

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
    this.#set(this.#balance + whole(pounds));
  }

  /** Returns false, and takes nothing, if there is not enough. */
  spend(pounds: number): boolean {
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

  #set(balance: number): void {
    const previous = this.#balance;
    if (balance === previous) return;
    this.#balance = balance;
    this.#events?.emit('moneyChanged', { balance, previous });
  }
}

export const wallet = new Wallet();
