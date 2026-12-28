import { describe, expect, test } from 'vitest';
import { EventBus } from '../../src/engine/events.ts';
import { MOST, Wallet } from '../../src/engine/wallet.ts';

describe('the wallet', () => {
  test('is never below nothing, whatever it is asked for', () => {
    const wallet = new Wallet();
    for (const amount of [NaN, Infinity, -Infinity, -50, 1e30, 0.4, -0.6, 251, 250.5]) {
      wallet.restore(250);
      wallet.spend(amount);
      expect(wallet.balance).toBeGreaterThanOrEqual(0);
      expect(wallet.balance).toBeLessThanOrEqual(250);
      wallet.charge(amount);
      expect(wallet.balance).toBeGreaterThanOrEqual(0);
      expect(wallet.balance).toBeLessThanOrEqual(250);
      expect(Number.isInteger(wallet.balance)).toBe(true);
    }
  });

  test('a price can be paid once', () => {
    const wallet = new Wallet();
    wallet.restore(100);
    expect(wallet.spend(60)).toBe(true);
    expect(wallet.spend(60)).toBe(false);
    expect(wallet.balance).toBe(40);
    expect(wallet.spend(40)).toBe(true);
    expect(wallet.balance).toBe(0);
  });

  test('nonsense earns nothing, and there is a most', () => {
    const wallet = new Wallet();
    wallet.restore(10);
    for (const amount of [NaN, -5, -Infinity, 0.2]) wallet.earn(amount);
    expect(wallet.balance).toBe(10);
    wallet.earn(Infinity);
    wallet.earn(1);
    expect(wallet.balance).toBe(MOST);
    wallet.restore(NaN);
    expect(wallet.balance).toBe(0);
  });

  test('every change is told, and nothing else', () => {
    const [wallet, events] = [new Wallet(), new EventBus()];
    const told: number[] = [];
    events.on('moneyChanged', ({ balance, previous }) => told.push(balance - previous));
    wallet.restore(100);
    wallet.announce(events);
    wallet.spend(500);
    wallet.earn(0);
    wallet.spend(30);
    wallet.earn(5);
    expect(told).toEqual([0, -30, 5]);
  });
});
