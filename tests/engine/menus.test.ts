import { expect, test, vi } from 'vitest';
import type { InputState } from '../../src/engine/contracts.ts';
import { Menus } from '../../src/engine/menus.ts';

const input: InputState = { held: () => false, pressed: () => false, released: () => false, axis: () => 0 };

function setUp(): { menus: Menus; blocks: () => number } {
  const menus = new Menus();
  let blocks = 0;
  menus.provide({
    input,
    block: () => {
      blocks++;
      let active = true;
      return () => {
        if (active) blocks--;
        active = false;
      };
    },
  });
  return { menus, blocks: () => blocks };
}

test('one menu at a time, and the player has the controls again after it', () => {
  const { menus, blocks } = setUp();
  const seen: boolean[] = [];
  menus.watch((open) => seen.push(open));
  const back = vi.fn();
  const menu = menus.open(back);
  expect(menu).toBeDefined();
  expect(menus.isOpen).toBe(true);
  expect(blocks()).toBe(1);
  expect(menus.open(vi.fn())).toBeUndefined();
  menus.back();
  expect(back).toHaveBeenCalledOnce();
  menu?.close();
  menu?.close();
  expect(menus.isOpen).toBe(false);
  expect(blocks()).toBe(0);
  expect(seen).toEqual([true, false]);
});

test('an old menu cannot close the next one', () => {
  const { menus, blocks } = setUp();
  const first = menus.open(() => undefined);
  first?.close();
  menus.open(() => undefined);
  first?.close();
  expect(menus.isOpen).toBe(true);
  expect(blocks()).toBe(1);
});

test('without a game there is no menu', () => {
  const menus = new Menus();
  expect(menus.open(() => undefined)).toBeUndefined();
  menus.freeze()();
});
