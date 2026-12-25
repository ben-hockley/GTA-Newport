import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createNoise, seeded } from '../../../src/render/effects/noise.ts';
import { Kind, type Speck } from '../../../src/render/effects/particles.ts';
import { Sources } from '../../../src/render/effects/sources.ts';

const blank: Speck = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seconds: 1, wait: 0, size: 0.1, grown: 0.1, gravity: 0, drag: 0, kind: 0, opacity: 1, heat: 0, stretch: 1, red: 1, green: 1, blue: 1, ground: -1000 };

function air(eye = new Vector3(0, 1.7, 10)): { sources: Sources; specks: Speck[]; eye: Vector3 } {
  const specks: Speck[] = [];
  return { sources: new Sources({ take: () => ({ ...blank }), add: (speck) => specks.push({ ...speck }) }, seeded(1), eye), specks, eye };
}

describe('Sources', () => {
  it('feeds a plume until it is stopped, whatever the frame rate', () => {
    const count = (rate: number): number => {
      const { sources, specks } = air();
      const plume = sources.plume({ x: 0, y: 0, z: 0 });
      plume.flames = plume.smoke = 1;
      for (let i = 0; i < rate * 2; i++) sources.update(1 / rate);
      const { length } = specks;
      plume.stop();
      sources.update(1);
      expect(specks).toHaveLength(length);
      expect(sources.burning).toBe(0);
      return length;
    };
    expect(count(30)).toBeGreaterThan(60);
    expect(Math.abs(count(30) - count(120))).toBeLessThan(6);
  });

  it('uses fewer particles far away, and none out of sight', () => {
    const burn = (z: number): number => {
      const { sources, specks } = air(new Vector3(0, 0, z));
      sources.plume({ x: 0, y: 0, z: 0 }).flames = 1;
      sources.update(1);
      return specks.length;
    };
    expect(burn(100)).toBeLessThan(burn(10));
    expect(burn(1000)).toBe(0);
  });

  it('burns on the spots it was given', () => {
    const { sources, specks } = air();
    sources.plume({ x: 0, y: 0, z: 0 }, [{ x: 5, y: 1, z: 5 }]).flames = 1;
    sources.update(0.5);
    for (const { x, z, kind } of specks) if (kind === Kind.flame) expect(Math.hypot(x - 5, z - 5)).toBeLessThan(0.6);
  });

  it('keeps eight explosions within what can be drawn at once', () => {
    const { sources, specks } = air();
    for (let i = 0; i < 8; i++) sources.explode({ x: i * 3, y: 1, z: 0 }, 1, 0);
    expect(specks.length).toBeLessThan(3584);
    for (const speck of specks) expect(Object.values(speck).every(Number.isFinite)).toBe(true);
  });
});

describe('the noise', () => {
  it('is always the same and uses its whole range', () => {
    const [a, b] = [createNoise(5), createNoise(5)].map(({ image }) => image.data as Uint8Array);
    expect(a).toEqual(b);
    expect(Math.max(...(a ?? []).slice(0, 9000))).toBeGreaterThan(200);
  });
});
