import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { InputState } from '../../../src/engine/contracts.ts';
import { menus } from '../../../src/engine/menus.ts';
import type { Page, Screen } from '../../../src/gameplay/places/page.ts';
import { PLACES } from '../../../src/gameplay/places/places.ts';
import { Interlude, type PanelLike, Visit } from '../../../src/gameplay/places/visit.ts';

const input: InputState = { held: () => false, pressed: () => false, released: () => false, axis: () => 0 };
const [place] = PLACES;
let blocks = 0;

beforeEach(() => {
  blocks = 0;
  menus.provide({ input, block: () => { blocks++; return () => { blocks--; }; } });
});
afterEach(() => { menus.provide(undefined); });

function panel(): PanelLike & { readonly shown: string[]; readonly said: string[] } {
  const [shown, said]: [string[], string[]] = [[], []];
  return { shown, said, show: ({ title }: Page) => shown.push(title), say: (text, refused = false) => said.push(`${text}${refused ? '!' : ''}`), hide: () => undefined };
}

describe('a visit', () => {
  const front: Screen = () => ({ title: 'front', under: '', choices: [] });
  const inner: Screen = () => ({ title: 'inner', under: '', choices: [], back: front });

  test('goes through its pages and lets go of the controls at the end', () => {
    if (!place) return expect.fail();
    const [on, onEnd] = [panel(), vi.fn()];
    const visit = new Visit(on, place, front, onEnd);
    expect(blocks).toBe(1);
    visit.choose({ label: '', choose: () => ({ next: inner }) });
    visit.choose({ label: '', choose: () => ({ say: 'No.', refused: true }) });
    expect(on.said.at(-1)).toBe('No.!');
    visit.back();
    expect(on.shown).toEqual(['front', 'inner', 'inner', 'front']);
    visit.back();
    visit.end();
    expect(onEnd).toHaveBeenCalledOnce();
    expect(blocks).toBe(0);
    const choose = vi.fn(() => ({}));
    visit.choose({ label: '', choose });
    expect(choose).not.toHaveBeenCalled();
  });

  test('does not begin over another menu', () => {
    if (!place) return expect.fail();
    const other = menus.open(() => undefined);
    const on = panel();
    expect(new Visit(on, place, front, vi.fn()).input).toBeUndefined();
    expect(on.shown).toEqual([]);
    other?.close();
  });
});

describe('a dark moment', () => {
  const curtain = { words: vi.fn(), dark: vi.fn(), clear: vi.fn() };

  test('acts once, in the dark, and gives the controls back', () => {
    const interlude = new Interlude(curtain);
    const act = vi.fn(() => undefined);
    interlude.begin(act);
    interlude.begin(vi.fn());
    expect(blocks).toBe(1);
    interlude.step(0.3);
    expect(act).not.toHaveBeenCalled();
    for (let i = 0; i < 100; i++) interlude.step(0.05);
    expect(act).toHaveBeenCalledOnce();
    expect(interlude.active).toBe(false);
    expect(blocks).toBe(0);
  });

  test('that is cut short does nothing', () => {
    const interlude = new Interlude(curtain);
    const act = vi.fn(() => undefined);
    interlude.begin(act);
    interlude.cancel();
    interlude.step(5);
    expect(act).not.toHaveBeenCalled();
    expect(blocks).toBe(0);
  });
});
