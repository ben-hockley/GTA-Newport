import { describe, expect, it } from 'vitest';
import { findClicks, judge } from '../../../src/dev/audio/judge.ts';

const RATE = 48_000;
const tone = Float32Array.from({ length: RATE }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE));

describe('findClicks', () => {
  it('finds a small jump in a smooth sound, and where it is', () => {
    expect(findClicks(tone, RATE, 0.002)).toEqual([]);
    const cut = tone.map((value, i) => (i > 20_000 ? value + 0.01 : value));
    const [click, ...more] = findClicks(cut, RATE, 0.002);
    expect(more).toEqual([]);
    expect(click?.at).toBeCloseTo(20_001 / RATE, 3);
  });

  it('does not take a sudden noise for a click', () => {
    let seed = 1;
    const noise = tone.map((value, i) => {
      seed = (seed * 16807) % 2147483647;
      return i > 20_000 ? value + 0.2 * (seed / 2147483647 - 0.5) : value;
    });
    expect(findClicks(noise, RATE)).toEqual([]);
  });
});

describe('judge', () => {
  it('measures the peak and the volume', () => {
    const { peak, middle, bent } = judge([tone, tone], RATE);
    expect(peak).toBeCloseTo(0.3, 3);
    expect(middle).toBeCloseTo(20 * Math.log10(0.3 / Math.SQRT2), 1);
    expect(bent).toBe(0);
  });
});
