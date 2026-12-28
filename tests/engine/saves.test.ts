import { expect, test } from 'vitest';
import { Saves } from '../../src/engine/saves.ts';

test('nothing is saved until someone keeps it', () => {
  const saves = new Saves();
  const stop = saves.add('money', { read: () => 5, write: () => undefined });
  expect(saves.save()).toBe(false);
  let kept: unknown;
  saves.provide(() => {
    kept = Object.fromEntries([...saves.parts].map(([id, part]) => [id, part.read()]));
    return true;
  });
  expect(saves.save()).toBe(true);
  expect(kept).toEqual({ money: 5 });
  stop();
  expect(saves.parts.size).toBe(0);
});
