import { expect, test, vi } from 'vitest';
import { numberIn, record, type SaveSource, Saves } from '../../src/engine/saves.ts';

test('parts come and go, and nothing is saved without somewhere to keep it', () => {
  const saves = new Saves();
  const stop = saves.add('money', { read: () => 5, write: () => undefined });
  expect(saves.save()).toBe(false);
  expect(saves.games).toBeUndefined();
  const autosave = vi.fn(() => true);
  const source = { autosave } as unknown as SaveSource;
  saves.provide(source);
  expect(saves.save()).toBe(true);
  expect(saves.games).toBe(source);
  expect(saves.parts.get('money')?.read()).toBe(5);
  stop();
  expect(saves.parts.size).toBe(0);
});

test('data that cannot be trusted', () => {
  expect([null, [1], 'x', { a: 1 }].map(record)).toEqual([{}, {}, {}, { a: 1 }]);
  expect([5, -5, 50, NaN, '5'].map((value) => numberIn(value, 0, 10, 1))).toEqual([5, 0, 10, 1, 1]);
});
