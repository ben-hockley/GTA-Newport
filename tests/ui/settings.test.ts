import { expect, it } from 'vitest';
import type { Settings } from '../../src/engine/contracts.ts';
import { settings } from '../../src/engine/settings.ts';
import { nextBox } from '../../src/ui/pause/steer.ts';
import { presetFor } from '../../src/ui/settings/benchmark.ts';
import { type Field, FIELDS } from '../../src/ui/settings/fields.ts';
import { Preferences, type Storage } from '../../src/ui/settings/preferences.ts';

const store = (text: string | null = null): Storage & { text: string | null } => ({
  text,
  getItem() { return this.text; },
  setItem(_, value) { this.text = value; },
});
const field = (id: string): Field => FIELDS.find((each) => each.id === id) ?? expect.fail();
const fresh = (): Settings => structuredClone(settings);

it('has every setting once, at a default that it accepts', () => {
  expect(new Set(FIELDS.map(({ id }) => id)).size).toBe(FIELDS.length);
  const preferences = new Preferences(fresh(), undefined);
  for (const each of FIELDS) {
    const before = preferences.get(each);
    preferences.set(each, before);
    expect(preferences.get(each)).toBe(before);
  }
});

it('keeps only what was changed, and brings it back', () => {
  const [target, storage] = [fresh(), store()];
  const preferences = new Preferences(target, storage);
  preferences.set(field('fieldOfView'), 70);
  expect(target.camera.fieldOfView).toBe(70);
  expect(JSON.parse(storage.text ?? '')).toEqual({ fieldOfView: 70 });
  const next = fresh();
  new Preferences(next, storage).load();
  expect(next).toEqual(target);
});

it('puts everything but the preset back', () => {
  const target = fresh();
  const preferences = new Preferences(target, store());
  preferences.set(field('preset'), 'low');
  preferences.set(field('subtitles'), false);
  preferences.reset();
  expect(target.graphics.preset).toBe('low');
  expect(target.accessibility.subtitles).toBe(true);
  expect(preferences.hasPreset).toBe(true);
});

it.each(['{', '[]', 'null', '{"preset":"ultra","master":"loud","fieldOfView":null,"subtitles":1}'])('goes on with the defaults after %j', (text) => {
  const target = fresh();
  const preferences = new Preferences(target, store(text));
  preferences.load();
  expect(target).toEqual(fresh());
  expect(preferences.hasPreset).toBe(false);
});

it('works where the browser keeps nothing', () => {
  const target = fresh();
  const broken: Storage = { getItem: () => { throw new Error('No'); }, setItem: () => { throw new Error('No'); } };
  const preferences = new Preferences(target, broken);
  preferences.load();
  preferences.set(field('shake'), 0);
  expect(target.camera.shake).toBe(0);
});

it('picks a preset by the time of the graphics card, or else by the frames', () => {
  expect([[50, 45, 60], [22, 25, 90], [5, 6, 4]].map((times) => presetFor(times, []))).toEqual(['low', 'medium', 'high']);
  expect([[66, 70, 50], [16, 17, 16], []].map((times) => presetFor([], times))).toEqual(['low', 'medium', 'medium']);
});

it('steers between buttons by where they are', () => {
  const box = (left: number, top: number): DOMRect => ({ left, top, right: left + 10, bottom: top + 10 }) as DOMRect;
  // Two lines: three buttons, and one below on the right.
  const boxes = [box(0, 0), box(20, 0), box(40, 0), box(38, 30), box(0, 60)];
  expect(nextBox(boxes, -1, 0, 1)).toBe(0);
  expect(nextBox(boxes, 0, 1, 0)).toBe(1);
  expect(nextBox(boxes, 2, 1, 0)).toBe(2);
  expect(nextBox(boxes, 0, 0, 1)).toBe(3);
  expect(nextBox(boxes, 3, 0, 1)).toBe(4);
  expect(nextBox(boxes, 3, 0, -1)).toBe(2);
  expect(nextBox([], -1, 0, 1)).toBe(-1);
});
