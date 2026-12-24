import { afterEach, expect, test } from 'vitest';
import { crossings, redLeft, signalState } from '../../src/engine/signals.ts';

const PHASES = [0, 1, 2].map((phase) => ({ node: 'x', phase, phases: 3 }));

afterEach(() => { crossings.clear(); });

test('crossing roads never have green together, and every light goes through all its states', () => {
  const seen = new Set<number>();
  for (let t = 0; t < 200; t += 0.25) {
    const states = PHASES.map((signal) => signalState(signal, t));
    states.forEach((state) => seen.add(state));
    expect(states.filter((state) => state !== 0).length).toBeLessThanOrEqual(1);
  }
  expect([...seen].sort()).toEqual([0, 1, 2, 3]);
});

test('people know how long the traffic is held', () => {
  for (const signal of PHASES) {
    for (let t = 0; t < 130; t += 0.7) {
      const left = redLeft(signal, t);
      if (signalState(signal, t) !== 0) expect(left).toBe(0);
      else {
        expect(signalState(signal, t + left - 0.01)).toBe(0);
        expect(signalState(signal, t + left + 0.01)).toBe(1);
      }
    }
  }
});

test('a crossing is busy until everyone has left it', () => {
  crossings.enter('a/crossing');
  crossings.enter('a/crossing');
  crossings.leave('a/crossing');
  expect(crossings.busy('a/crossing')).toBe(true);
  expect(crossings.busy('b/crossing')).toBe(false);
  crossings.leave('a/crossing');
  expect(crossings.busy('a/crossing')).toBe(false);
});
