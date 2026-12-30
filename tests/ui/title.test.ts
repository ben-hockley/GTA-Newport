import { expect, test } from 'vitest';
import { Hush } from '../../src/ui/title/hush.ts';
import { MenuPad } from '../../src/ui/title/pad.ts';
import { noGraphics } from '../../src/ui/title/problem.ts';
import { Progress, readTimes, type Stretch } from '../../src/ui/title/progress.ts';
import { turnOf, VIEWS } from '../../src/ui/title/views.ts';

function progress(past: Record<string, number>): { bar: Stretch[]; own: Progress; wait: (ms: number) => void } {
  const bar: Stretch[] = [];
  let now = 0;
  const own = new Progress(past, (stretch) => bar.push(stretch), () => now);
  return { bar, own, wait: (ms) => { now += ms; } };
}

test('the bar goes by how long each step took the last time', () => {
  const { bar, own, wait } = progress({ page: 100, city: 300 });
  own.plan(['page', 'city']);
  own.begin('page');
  wait(50);
  own.begin('city');
  wait(700);
  expect(bar[0]).toEqual({ from: 0, to: 0.225, ms: 100 });
  expect(bar[1]).toEqual({ from: 0.25, to: 0.925, ms: 300 });
  expect(own.end()).toEqual({ page: 50, city: 700 });
  expect(bar.at(-1)).toEqual({ from: 1, to: 1, ms: 0 });
});

test('the bar never goes back, even if there is more to do than expected', () => {
  const { bar, own } = progress({ page: 100, city: 10 });
  own.begin('page');
  own.begin('city');
  own.plan(['page', 'city', 'new-1', 'new-2', 'new-3', 'new-4', 'new-5', 'new-6']);
  for (let i = 1; i <= 6; i++) own.begin(`new-${String(i)}`);
  for (const [i, { from, to }] of bar.entries()) {
    expect(from).toBeGreaterThanOrEqual(bar[i - 1]?.from ?? 0);
    expect(to).toBeGreaterThanOrEqual(from);
    expect(to).toBeLessThanOrEqual(1);
  }
});

test('damaged times are ignored', () => {
  expect(readTimes('{"page":12,"city":"x","sky":-1}')).toEqual({ page: 12 });
  for (const text of [null, '', '{', '3', 'null']) expect(readTimes(text)).toEqual({});
});

const pad = (pressed: number[] = [], axes = [0, 0]): Parameters<MenuPad['read']>[0] => [null, {
  mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: 0 })),
}];

test('a gamepad steps once for each push, and goes on while a direction is held', () => {
  const menu = new MenuPad();
  // Held since before the menu opened.
  expect(menu.read(pad([0]), 0)).toBeUndefined();
  expect(menu.read(pad(), 10)).toBeUndefined();
  expect(menu.read(pad([0]), 20)).toBe('accept');
  expect(menu.read(pad([0]), 2000)).toBeUndefined();
  menu.read(pad(), 2010);
  expect(menu.read(pad([], [0.1, 0.9]), 2020)).toBe('down');
  expect(menu.read(pad([], [0.1, 0.5]), 2100)).toBeUndefined();
  expect(menu.read(pad([], [0.1, 0.9]), 2500)).toBe('down');
  menu.read(pad(), 2510);
  expect(menu.read(pad([12]), 2520)).toBe('up');
  menu.read(pad(), 2530);
  expect(menu.read(pad([], [-0.9, 0.2]), 2540)).toBe('left');
});

test('the title screen is silent, and the volume that the player sets there is kept', () => {
  const audio = { master: 0.6 };
  const hush = new Hush(audio);
  hush.hold();
  hush.hold();
  expect(audio.master).toBeLessThan(1e-6);
  hush.release();
  expect(audio.master).toBe(0.6);
  hush.hold();
  // Off altogether, by the player.
  audio.master = 0;
  hush.hold();
  hush.release();
  expect(audio.master).toBe(0);
});

test('one place after the other is shown, each in another weather the next time', () => {
  const names = VIEWS.map(({ name }) => name);
  expect(names).toEqual(['rowdy-parade', 'market', 'transporter-bridge', 'buyers-walk', 'station', 'park-pavilion']);
  for (let first = 0; first < names.length; first++) {
    expect(names.map((_, turn) => turn).map((turn) => turnOf(turn, first).view.name).sort()).toEqual([...names].sort());
    for (let turn = 0; turn < names.length * 3; turn++) {
      expect(turnOf(turn, first).view).not.toBe(turnOf(turn + 1, first).view);
      expect(turnOf(turn, first).conditions).not.toBe(turnOf(turn + names.length, first).conditions);
    }
  }
});

test('without WebGPU, the advice fits the reason', () => {
  expect(noGraphics(false, true).message).toContain('browser');
  expect(noGraphics(true, true).advice.join()).toContain('graphics acceleration');
  expect(noGraphics(false, false).advice.join()).toContain('localhost');
});
