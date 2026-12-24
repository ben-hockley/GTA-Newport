import { describe, expect, it } from 'vitest';
import { makeLoop } from '../../../tools/audio/build.ts';
import { closeLoop, fade, filter, followPitch, randomFrom, RATE, rms, steadyPitch, weaveLoop } from '../../../tools/audio/signal.ts';

const tone = (hertz: number, seconds: number, size = 0.2): Float32Array => Float32Array.from({ length: seconds * RATE }, (_, i) => size * Math.sin((2 * Math.PI * hertz * i) / RATE));
/** The largest step from one sample to the next, going round once. */
const steepest = (ring: Float32Array): number => ring.reduce((most, value, i) => Math.max(most, Math.abs(value - (ring.at(i - 1) ?? 0))), 0);

describe('closeLoop and weaveLoop', () => {
  it('go round without a jump', () => {
    // 97.3 Hz does not fit into half a second.
    const recording = tone(97.3, 0.8);
    const usual = steepest(recording.subarray(1));
    const [closed = new Float32Array()] = closeLoop([recording], RATE / 2, 2000);
    const woven = weaveLoop([recording], RATE / 2, 12000, 1500, 250, randomFrom(1));
    for (const ring of [closed, woven]) {
      expect(ring).toHaveLength(RATE / 2);
      expect(steepest(ring)).toBeLessThan(usual * 1.3);
      expect(rms(ring) / rms(recording)).toBeCloseTo(1, 1);
    }
  });

  it('give the same result every time', () => {
    const recording = tone(120, 0.5);
    const weave = (): Float32Array => weaveLoop([recording], 9600, 4800, 1200, 0, randomFrom(3));
    expect(weave()).toEqual(weave());
  });

  it('say so when the recording is too short', () => {
    expect(() => closeLoop([tone(100, 1)], RATE, 4800)).toThrow('1.0 s');
  });
});

describe('fade', () => {
  it('keeps the volume, however alike the two sounds are', () => {
    for (const alike of [0, 0.5, 1]) {
      for (const t of [0, 0.2, 0.5, 0.9, 1]) {
        const [old, next] = fade(t, alike);
        expect(old * old + next * next + 2 * alike * old * next).toBeCloseTo(1, 6);
      }
    }
  });
});

describe('steadyPitch', () => {
  it('turns an engine that speeds up into one that runs evenly', () => {
    let turns = 0;
    const rising = Float32Array.from({ length: RATE }, (_, i) => {
      turns += (80 + (40 * i) / RATE) / RATE;
      return 0.3 * Math.sin(2 * Math.PI * turns) + 0.1 * Math.sin(4 * Math.PI * turns);
    });
    const pitch = followPitch(rising, [[0, 78], [1, 123]], 0.1, 0.9);
    const steady = steadyPitch(rising, pitch, 0.1, 0.9, 100);
    let crossings = 0;
    for (let i = 1; i < steady.length; i++) if ((steady[i - 1] ?? 0) < 0 && (steady[i] ?? 0) >= 0) crossings++;
    expect(crossings / (steady.length / RATE)).toBeCloseTo(100, -0.5);
  });
});

describe('filter', () => {
  it('takes away the side that it should', () => {
    const [low, high] = [tone(50, 0.5), tone(5000, 0.5)];
    const before = rms(low);
    filter(low, 'highpass', 500);
    filter(high, 'highpass', 500);
    expect(rms(low)).toBeLessThan(before * 0.05);
    expect(rms(high)).toBeCloseTo(before, 2);
  });
});

describe('makeLoop', () => {
  it('has the length and the volume that the game counts on', () => {
    const [loop = new Float32Array()] = makeLoop({ kind: 'loop', seconds: 0.5, from: [[0, 1]], seam: 0.1 }, [tone(200, 1, 0.01)]);
    expect(loop).toHaveLength(RATE / 2);
    expect(rms(loop)).toBeCloseTo(0.12, 3);
  });
});
