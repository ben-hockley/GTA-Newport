import { describe, expect, it } from 'vitest';
import { follow, free, halt, HARDEST, latest, timeFor } from '../../../src/ai/traffic/following.ts';

const DT = 1 / 60;

describe('following', () => {
  it('reaches the wanted speed and keeps it', () => {
    let v = 0;
    for (let i = 0; i < 40 / DT; i++) v += free(v, 13.4, 1.6) * DT;
    expect(v).toBeGreaterThan(12.8);
    expect(v).toBeLessThanOrEqual(13.4);
  });

  it('stops behind a standing car without touching it or braking too hard', () => {
    let [v, gap, hardest] = [13.4, 70, 0];
    for (let i = 0; i < 30 / DT; i++) {
      const accel = Math.min(free(v, 13.4, 1.6), follow(v, gap, 0, 2, 1.3, 1.6));
      hardest = Math.min(hardest, accel);
      v = Math.max(0, v + accel * DT);
      gap -= v * DT;
    }
    expect(v).toBeLessThan(0.05);
    expect(gap).toBeGreaterThan(1.2);
    expect(gap).toBeLessThan(4);
    expect(hardest).toBeGreaterThan(-5);
  });

  it('stops at a line, not across it', () => {
    for (const from of [4, 9, 13.4]) {
      let [v, gap] = [from, (from * from) / 4 + 3];
      for (let i = 0; i < 25 / DT; i++) {
        v = Math.max(0, v + Math.max(-HARDEST, halt(v, gap)) * DT);
        gap -= v * DT;
      }
      expect(v).toBeLessThan(0.1);
      expect(gap).toBeGreaterThan(-0.05);
      expect(gap).toBeLessThan(1);
    }
  });

  it('estimates how long a stretch takes', () => {
    expect(timeFor(0, 5, 10)).toBe(0);
    expect(timeFor(100, 10, 10)).toBeCloseTo(10);
    expect(timeFor(50, 0, 10)).toBeGreaterThan(timeFor(50, 5, 10));
    // A cautious estimate is never shorter.
    expect(latest(20, 2, 4)).toBeGreaterThanOrEqual(timeFor(20, 2, 8));
  });
});
