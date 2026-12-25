import { describe, expect, it } from 'vitest';
import { CHANNELS, Crush, GRID, POINTS } from '../../../src/vehicles/visual/crush.ts';

const BOX = { width: 1.68, height: 1.44, length: 3.9, cabin: { front: -0.85, rear: 1.5 } };
const front = { low: { x: -0.7, y: 0.2, z: -1.95 }, high: { x: 0.7, y: 0.9, z: -1.95 }, way: { x: 0, y: 0, z: 1 }, depth: 0.4, reach: 0.6 };
const moved = (crush: Crush, x: number, y: number, z: number): number => {
  const { x: dx, y: dy, z: dz } = crush.at({ x, y, z }, { x: 0, y: 0, z: 0 });
  return Math.hypot(dx, dy, dz);
};

describe('dents', () => {
  it('appear where the car was hit, and nowhere else', () => {
    const wing = new Crush(BOX);
    wing.hit({ ...front, low: { x: 0.6, y: 0.4, z: -1.9 }, high: { x: 0.8, y: 0.7, z: -1.6 }, way: { x: -0.7, y: 0, z: 0.7 }, depth: 0.25, reach: 0.5 });
    expect(moved(wing, 0.75, 0.55, -1.8)).toBeGreaterThan(0.12);
    expect(moved(wing, -0.75, 0.55, -1.8)).toBeLessThan(0.03);
    expect(moved(wing, 0.75, 0.55, 1.8)).toBe(0);
    expect(wing.at({ x: 0.75, y: 0.55, z: -1.8 }, { x: 0, y: 0, z: 0 }).x).toBeLessThan(-0.05);
  });

  it('push the front back, less and less towards the cabin', () => {
    const crush = new Crush(BOX);
    crush.hit(front);
    const at = (z: number): number => crush.at({ x: 0, y: 0.5, z }, { x: 0, y: 0, z: 0 }).z;
    expect(at(-1.95)).toBeGreaterThan(0.28);
    expect(at(-1.95)).toBeGreaterThan(at(-1.3));
    expect(at(0.2)).toBeLessThan(0.05);
  });

  it('never turn the metal inside out, however often it is hit', () => {
    const crush = new Crush(BOX);
    for (let i = 0; i < 40; i++) crush.hit({ ...front, way: { x: Math.sin(i), y: 0, z: Math.cos(i) }, low: { x: Math.sin(i * 3) * 0.8, y: 0.2, z: Math.cos(i * 2) * 1.9 }, high: { x: Math.sin(i * 3) * 0.8, y: 1.2, z: Math.cos(i * 2) * 1.9 } });
    crush.burst(0.3);
    const step = BOX.length / (GRID.z - 1);
    for (let i = 0; i < POINTS - GRID.x * GRID.y; i++) {
      const [a, b] = [crush.values[i * CHANNELS + 2] ?? 0, crush.values[(i + GRID.x * GRID.y) * CHANNELS + 2] ?? 0];
      expect(b - a).toBeGreaterThan(-step * 0.98);
    }
    // The people inside keep their room.
    expect(moved(crush, 0.84, 0.6, 0.2)).toBeLessThan(0.18);
  });

  it('go completely when the car is repaired', () => {
    const crush = new Crush(BOX);
    crush.hit(front);
    crush.burst(0.2);
    expect(crush.whole).toBe(false);
    crush.clear();
    expect(crush.whole).toBe(true);
    expect(crush.values.every((value) => value === 0)).toBe(true);
  });
});
