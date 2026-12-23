import { describe, expect, it } from 'vitest';
import { lightsOf } from '../src/street-lamps.ts';

describe('lightsOf', () => {
  it('hangs the light over the road, in front of the column', () => {
    const [light, ...others] = lightsOf({ prop: 'lamp-street', x: 10, z: 20, turn: 0 }, 3);
    expect(others).toEqual([]);
    expect(light?.position[0]).toBeCloseTo(10);
    expect(light?.position[1]).toBeCloseTo(9.15);
    expect(light?.position[2]).toBeLessThan(19);
  });

  it('turns with the column', () => {
    const [light] = lightsOf({ prop: 'lamp-road', x: 0, z: 0, turn: Math.PI / 2 }, 0);
    expect(light?.position[0]).toBeLessThan(-1.5);
    expect(light?.position[2]).toBeCloseTo(0);
  });

  it('gives a double column two lights and a bench none', () => {
    expect(lightsOf({ prop: 'lamp-road-double', x: 0, z: 0, turn: 0 }, 0)).toHaveLength(2);
    expect(lightsOf({ prop: 'bench-stone', x: 0, z: 0, turn: 0 }, 0)).toEqual([]);
  });
});
