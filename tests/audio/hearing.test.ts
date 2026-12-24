import { describe, expect, it } from 'vitest';
import { airCutoff, doppler, loudnessAt, panOf, WALL, wallCutoff, wallVolume } from '../../src/audio/hearing.ts';

describe('loudnessAt', () => {
  it('halves with each doubling of the distance, and ends at its reach', () => {
    expect(loudnessAt(0, 5, 200)).toBe(1);
    expect(loudnessAt(5, 5, 200)).toBe(1);
    expect(loudnessAt(20, 5, 200)).toBeCloseTo(0.25);
    expect(loudnessAt(199, 5, 200)).toBeLessThan(0.001);
    expect(loudnessAt(200, 5, 200)).toBe(0);
  });
});

describe('filters', () => {
  it('take the high notes away with distance and behind walls', () => {
    expect(airCutoff(0)).toBe(20_000);
    expect(airCutoff(300)).toBeLessThan(airCutoff(100));
    expect(wallCutoff(20_000, 0)).toBe(20_000);
    expect(wallCutoff(20_000, 1)).toBeCloseTo(WALL.cutoff);
    expect(wallCutoff(500, 1)).toBe(500);
    expect([wallVolume(0), wallVolume(1)]).toEqual([1, WALL.volume]);
  });
});

describe('doppler', () => {
  it('raises the pitch of what comes closer', () => {
    expect(doppler(0, 0)).toBe(1);
    expect(doppler(30, 0)).toBeGreaterThan(1.08);
    expect(doppler(-30, 0)).toBeLessThan(0.93);
    expect(doppler(1e6, 1e6)).toBeLessThanOrEqual(1.7);
  });
});

describe('panOf', () => {
  it('goes left and right, and to the middle up close', () => {
    expect(panOf(20, 20)).toBeCloseTo(0.85);
    expect(panOf(-20, 20)).toBeCloseTo(-0.85);
    expect(panOf(0, 20)).toBe(0);
    expect(panOf(0.2, 0.2)).toBe(0);
  });
});
