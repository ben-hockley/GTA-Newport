import { expect, test } from 'vitest';
import { FIXED_STEP, FixedLoop, MAX_FRAME } from '../../src/engine/loop.ts';

function countSteps(loop: FixedLoop, frames: number, seconds: number): number {
  let steps = 0;
  for (let i = 0; i < frames; i++) {
    loop.advance(seconds, () => {
      steps++;
      return true;
    });
  }
  return steps;
}

test.each([30, 60, 75, 144, 240])('runs 60 steps a second at %i fps', (fps) => {
  expect(countSteps(new FixedLoop(), fps * 10, 1 / fps)).toBe(600);
});

test('a long stall is cut short, and time never runs backwards', () => {
  const most = Math.round(MAX_FRAME / FIXED_STEP);
  expect(countSteps(new FixedLoop(), 1, 60)).toBe(most);
  expect(countSteps(new FixedLoop(), 1, -5)).toBe(0);
  expect(countSteps(new FixedLoop(), 1, NaN)).toBe(0);
});

test('alpha is the part of a step left over', () => {
  const loop = new FixedLoop();
  countSteps(loop, 1, FIXED_STEP * 1.25);
  expect(loop.alpha).toBeCloseTo(0.25);
  countSteps(loop, 1, FIXED_STEP * 0.5);
  expect(loop.alpha).toBeCloseTo(0.75);
});

test('stops at once when a step says so, and drops the rest of the frame', () => {
  const loop = new FixedLoop();
  let steps = 0;
  loop.advance(FIXED_STEP * 4, () => ++steps < 2);
  expect(steps).toBe(2);
  expect(countSteps(loop, 1, FIXED_STEP / 2)).toBe(0);
});
