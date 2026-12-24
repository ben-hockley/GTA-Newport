import { describe, expect, it } from 'vitest';
import { BAYS } from '../../../src/vehicles/interaction/bays.ts';
import { HANDLING } from '../../../src/vehicles/physics/handling.ts';

describe('the parked cars', () => {
  it('are of models that exist, and some of them are locked', () => {
    expect(BAYS.length).toBeGreaterThan(20);
    expect(BAYS.length).toBeLessThan(70);
    for (const { model } of BAYS) expect(HANDLING.has(model)).toBe(true);
    expect(BAYS.some(({ locked }) => locked)).toBe(true);
    expect(BAYS.some(({ locked }) => !locked)).toBe(true);
  });

  it('do not stand in each other', () => {
    BAYS.forEach((a, i) => {
      for (const b of BAYS.slice(i + 1)) if (Math.abs(a.y - b.y) < 2) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2);
    });
  });
});
