import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAYS } from '../../../src/vehicles/interaction/bays.ts';
import { HANDLING } from '../../../src/vehicles/physics/handling.ts';

describe('the parked cars', () => {
  it('are of models that exist, and some of them are locked', () => {
    expect(BAYS.length).toBeGreaterThan(20);
    for (const { model } of BAYS) expect(HANDLING.has(model)).toBe(true);
    expect(BAYS.some(({ locked }) => locked)).toBe(true);
    expect(BAYS.some(({ locked }) => !locked)).toBe(true);
  });

  it('fill about a sixth of the bays of every district', () => {
    for (const id of readdirSync('data/districts')) {
      const file = `data/districts/${id}/spots.json`;
      if (!existsSync(file)) continue;
      const { parking } = JSON.parse(readFileSync(file, 'utf8')) as { parking: { x: number; y: number; z: number }[] };
      const taken = parking.filter(({ x, y, z }) => BAYS.some((bay) => bay.x === x && bay.y === y && bay.z === z)).length;
      expect(taken, id).toBeLessThanOrEqual(parking.length / 4 + 2);
    }
  });

  it('do not stand in each other', () => {
    BAYS.forEach((a, i) => {
      for (const b of BAYS.slice(i + 1)) if (Math.abs(a.y - b.y) < 2) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2);
    });
  });
});
