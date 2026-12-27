import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { FADE_SECONDS, shuffled, SLIDE_SECONDS, slideFrames } from '../../src/ui/title/slides.ts';

const folder = path.resolve(import.meta.dirname, '../../assets/loading');

/** What the browser works out: the opacity at a time, between the keyframes either side of it. */
function opacityAt(frames: Keyframe[], offset: number): number {
  const after = frames.findIndex((frame) => (frame.offset ?? 0) > offset);
  const [a, b] = [frames[after - 1], frames[after]];
  if (!a || !b) throw new Error('No keyframes there');
  const [from, to] = [Number(a.offset), Number(b.offset)];
  return Number(a.opacity) + ((offset - from) / (to - from)) * (Number(b.opacity) - Number(a.opacity));
}

test('there are nine pictures, each with a copy for the edges', () => {
  const pictures = readdirSync(folder).filter((name) => /^[^.]+\.webp$/.test(name));
  expect(pictures).toHaveLength(9);
  for (const name of pictures) expect(existsSync(path.join(folder, name.replace('.webp', '.blur.webp'))), name).toBe(true);
});

test('shuffling keeps every picture once, and any can come first', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  expect(shuffled(items).sort()).toEqual(items);
  const firsts = items.map((_, index) => shuffled(items, () => index / items.length)[0]);
  expect(firsts).toEqual(items);
});

test.each([2, 3, 9])('of %i pictures, each is seen alone in turn, and nothing is ever see-through', (count) => {
  const slides = Array.from({ length: count }, (_, index) => slideFrames(index, count));
  const round = count * SLIDE_SECONDS;
  for (const { duration, fade, zoom } of slides) {
    expect(duration).toBe(round * 1000);
    for (const frames of [fade, zoom]) {
      const offsets = frames.map(({ offset }) => Number(offset));
      // The browser refuses keyframes that go back.
      expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
      expect([offsets[0], offsets.at(-1)]).toEqual([0, 1]);
    }
  }
  for (let time = 0.05; time < round; time += 0.1) {
    const opacities = slides.map(({ fade }) => opacityAt(fade, time / round));
    expect(Math.max(...opacities), `at ${String(time)} s`).toBe(1);
    if (time % SLIDE_SECONDS < SLIDE_SECONDS - FADE_SECONDS) {
      const seen = opacities.findIndex((opacity) => opacity > 0);
      expect(seen, `at ${String(time)} s`).toBe(Math.floor(time / SLIDE_SECONDS));
      expect(opacities[seen]).toBe(1);
    }
  }
});
