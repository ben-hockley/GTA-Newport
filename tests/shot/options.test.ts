import { describe, expect, it } from 'vitest';
import {
  parseCount,
  parsePoint,
  parseSize,
  parseTime,
  parseWeather,
} from '../../tools/shot/options.ts';

describe('command-line values', () => {
  it('reads times', () => {
    expect(parseTime('17:30')).toBe(17.5);
    expect(parseTime('0:00')).toBe(0);
    for (const bad of ['24:00', '12:60', '17.30', '', '5']) {
      expect(() => parseTime(bad)).toThrow('is not a time');
    }
  });

  it('reads weather in any letter case, and rain as heavyRain', () => {
    expect(parseWeather('rain')).toBe('heavyRain');
    expect(parseWeather('brokencloud')).toBe('brokenCloud');
    expect(() => parseWeather('snow')).toThrow('No weather "snow"');
  });

  it('reads sizes', () => {
    expect(parseSize('1920x1080')).toEqual({ width: 1920, height: 1080 });
    for (const bad of ['1920', '0x10', 'axb']) expect(() => parseSize(bad)).toThrow('is not a size');
  });

  it('reads points', () => {
    expect(parsePoint('10,1.7,-20')).toEqual([10, 1.7, -20]);
    for (const bad of ['1,2', '1,,3', '1,2,x', '1,2,3,4']) {
      expect(() => parsePoint(bad)).toThrow('is not a point');
    }
  });

  it('reads counts', () => {
    expect(parseCount('8', 'steps')).toBe(8);
    for (const bad of ['0', '1.5', '-1', 'x']) expect(() => parseCount(bad, 'steps')).toThrow('--steps');
  });
});
