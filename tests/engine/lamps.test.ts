import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { Lamps } from '../../src/engine/lamps.ts';

const options = { position: [0, 6, 0], colour: '#ffffff', candela: 10, range: 20 } as const;

describe('Lamps', () => {
  it('shines straight down unless told otherwise', () => {
    const lamps = new Lamps();
    expect(lamps.add(options).direction.toArray()).toEqual([0, -1, 0]);
    expect(lamps.add({ ...options, direction: [3, 0, 4] }).direction.distanceTo(new Vector3(0.6, 0, 0.8))).toBeLessThan(1e-9);
  });

  it('removes only the lamp it is given, once', () => {
    const lamps = new Lamps();
    const [a, b, c] = [lamps.add(options), lamps.add(options), lamps.add(options)];
    lamps.remove(a);
    lamps.remove(a);
    expect(new Set(lamps.all)).toEqual(new Set([b, c]));
    lamps.remove(c);
    expect(lamps.all).toEqual([b]);
  });

  it('refuses a beam wider than half a sphere', () => {
    expect(() => new Lamps().add({ ...options, angle: 2 })).toThrow('angle');
  });
});
