import { describe, expect, test } from 'vitest';
import { CashOnGround, MOST_DROPS } from '../../../src/gameplay/economy/cash.ts';
import { HIDING_PLACES } from '../../../src/gameplay/economy/economy.system.ts';
import { DAY, hiddenIn, LASTS, purseOf, tillOf } from '../../../src/gameplay/economy/loot.ts';
import { Tills } from '../../../src/gameplay/economy/tills.ts';

const HERE = { x: 3, y: 0, z: 4 };
const place = { id: 'yard', ...HERE };

describe('money on the ground', () => {
  test('is picked up once', () => {
    const cash = new CashOnGround([]);
    cash.drop(HERE, 20);
    cash.drop(HERE, 5);
    expect(cash.take({ x: 30, y: 0, z: 4 }, 0)).toBe(0);
    expect(cash.take({ ...HERE, y: 5 }, 0)).toBe(0);
    expect(cash.take(HERE, 0)).toBe(25);
    expect(cash.take(HERE, 0)).toBe(0);
  });

  test('is gone after a while, and never more than the most', () => {
    const cash = new CashOnGround([]);
    for (let i = 0; i < MOST_DROPS + 10; i++) cash.drop({ x: i * 10, y: 0, z: 0 }, 1);
    expect([...cash.all(0)]).toHaveLength(MOST_DROPS);
    cash.step(LASTS + 1);
    expect([...cash.all(0)]).toHaveLength(0);
  });

  test('nobody drops nothing', () => {
    const cash = new CashOnGround([]);
    for (const pounds of [0, -5, NaN]) cash.drop(HERE, pounds);
    expect([...cash.all(0)]).toHaveLength(0);
  });

  test('hidden money comes back after a day, and not when a game is loaded', () => {
    const cash = new CashOnGround([place]);
    expect(cash.take(HERE, 9)).toBe(hiddenIn('yard'));
    expect(cash.take(HERE, 9 + DAY - 0.1)).toBe(0);
    const loaded = new CashOnGround([place]);
    loaded.restore(JSON.parse(JSON.stringify(cash.taken)) as Record<string, unknown>);
    expect(loaded.take(HERE, 10)).toBe(0);
    expect(loaded.take(HERE, 9 + DAY)).toBe(hiddenIn('yard'));
  });

  test('there is some in every district', () => {
    expect(HIDING_PLACES.length).toBeGreaterThan(12);
    expect(new Set(HIDING_PLACES.map(({ id }) => id)).size).toBe(HIDING_PLACES.length);
    for (const { id } of HIDING_PLACES) expect(hiddenIn(id)).toBeGreaterThan(0);
  });
});

test('a purse is the same however often one looks, and always whole pounds', () => {
  for (let i = 1; i < 300; i++) {
    const pounds = purseOf(i, 'civilian', 'bullet');
    expect(pounds).toBe(purseOf(i, 'civilian', 'bullet'));
    expect(Number.isInteger(pounds) && pounds >= 0 && pounds < 1000).toBe(true);
  }
});

describe('tills', () => {
  test('can be emptied once a day', () => {
    const tills = new Tills();
    expect(tills.empty('pawn', 10)).toBe(tillOf('pawn', 0));
    expect(tills.isOpen('pawn', 10)).toBe(false);
    expect(tills.empty('pawn', 10)).toBe(0);
    expect(tills.empty('pawn', 10 + DAY - 0.1)).toBe(0);
    expect(tills.empty('pawn-centre', 10)).toBeGreaterThan(0);
    expect(tills.empty('pawn', 10 + DAY)).toBeGreaterThan(0);
  });

  test('stay empty when a game is loaded', () => {
    const [tills, loaded] = [new Tills(), new Tills()];
    tills.empty('pawn', 10);
    loaded.restore({ ...tills.shut, 'pawn-centre': 'never', 'clothes-pill': NaN });
    expect(loaded.isOpen('pawn', 12)).toBe(false);
    expect(loaded.isOpen('pawn-centre', 12)).toBe(true);
    expect(loaded.isOpen('kebabs', 12)).toBe(true);
  });
});
