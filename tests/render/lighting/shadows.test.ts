import { describe, expect, it } from 'vitest';
import { takesTurn } from '../../../src/render/lighting/cascades.ts';

describe('takesTurn', () => {
  it('draws the closest map every frame and never two of the others at once', () => {
    for (let frame = 0; frame < 32; frame++) {
      expect(takesTurn(0, frame)).toBe(true);
      expect([1, 2, 3].filter((cascade) => takesTurn(cascade, frame)).length).toBeLessThanOrEqual(1);
    }
  });

  it('draws each map often enough', () => {
    const count = (cascade: number): number => Array.from({ length: 32 }, (_, frame) => takesTurn(cascade, frame)).filter(Boolean).length;
    expect([1, 2, 3].map(count)).toEqual([16, 8, 4]);
  });
});
