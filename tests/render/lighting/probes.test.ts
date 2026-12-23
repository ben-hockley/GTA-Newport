import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../src/engine/contracts.ts';
import { bakeChunk, type Cast, FLOATS, HEIGHTS, type ProbeChunk, SPACING, SUNS } from '../../../src/render/lighting/probe-bake.ts';
import { ProbeField, sunsAt, WINDOW } from '../../../src/render/lighting/probe-field.ts';

const chunk = { id: 'a', minX: 0, minZ: 0, size: 64 };
const side = chunk.size / SPACING;
/** From the south, half way up. */
const suns: Vec3[] = Array.from({ length: SUNS }, () => ({ x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 }));

/** Flat ground, and, if asked for, a long wall that faces south with its front at this z. */
function scene(wall?: number, top = 10): Cast {
  return (from, direction, length, hit) => {
    let nearest = Infinity;
    const meet = (distance: number, normal: Vec3): void => {
      if (distance < 0 || distance > length || distance >= nearest) return;
      nearest = distance;
      Object.assign(hit.normal, normal);
    };
    if (direction.y < 0) meet(-from.y / direction.y, { x: 0, y: 1, z: 0 });
    if (wall !== undefined && direction.z < 0 && from.z > wall) {
      const distance = (wall - from.z) / direction.z;
      if (from.y + direction.y * distance < top) meet(distance, { x: 0, y: 0, z: 1 });
    }
    hit.distance = nearest;
    return nearest < Infinity;
  };
}

function bake(cast: Cast, of = chunk): ProbeChunk {
  const work = bakeChunk(of, suns, cast);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** The numbers of the lowest probe at a place. */
const probe = ({ light }: ProbeChunk, column: number, row: number): Float32Array =>
  light.subarray((row * side + column) * FLOATS, (row * side + column + 1) * FLOATS);

describe('bakeChunk', () => {
  it('changes nothing on open ground', () => {
    const baked = bake(scene());
    const [sky, , , , sun] = probe(baked, 3, 3);
    expect(sky).toBeCloseTo(1);
    expect(sun).toBeCloseTo(0);
    expect(baked.light).toHaveLength(side * side * HEIGHTS.length * FLOATS);
  });

  it('hides part of the sky and adds sunlight in front of a wall', () => {
    const baked = bake(scene(24));
    const [near, far] = [probe(baked, 4, 3), probe(baked, 4, 7)];
    expect(near[0]).toBeLessThan(0.95);
    expect(near[0]).toBeLessThan(far[0] ?? 0);
    // The light comes from the wall, which is to the north.
    expect(near[4]).toBeGreaterThan(0.01);
    expect(near[4]).toBeGreaterThan(far[4] ?? 0);
    expect(near[7]).toBeLessThan(0);
  });

  it('can be spread over many frames', () => {
    let steps = 0;
    for (const work = bakeChunk(chunk, suns, scene()); !work.next().done; ) steps++;
    expect(steps).toBeGreaterThanOrEqual(side * side);
  });
});

describe('sunsAt', () => {
  it('blends the two suns around an hour', () => {
    expect(sunsAt(11, [8, 10, 14])).toEqual({ from: 1, to: 2, share: 0.25 });
  });

  it('holds on to the first and the last', () => {
    expect(sunsAt(3, [8, 10, 14])).toEqual({ from: 0, to: 0, share: 0 });
    expect(sunsAt(22, [8, 10, 14])).toEqual({ from: 2, to: 2, share: 0 });
  });
});

describe('ProbeField', () => {
  const hours = [8, 10, 12, 14, 16];
  const eye = { x: 32, y: 2, z: 32 };

  it('is open sky where nothing is baked', () => {
    const field = new ProbeField();
    expect(field.update(eye, 12, hours)).toBe(true);
    expect(field.empty).toBe(true);
    expect(field.sky.every((value, i) => value === (i % 4 === 0 ? 1 : 0))).toBe(true);
  });

  it('puts a chunk where it belongs, and takes it away again', () => {
    const field = new ProbeField();
    const baked = bake(scene(24));
    field.add(baked);
    field.update(eye, 12, hours);
    const column = 4 - field.corner.x / SPACING;
    const row = 3 - field.corner.z / SPACING;
    const at = (row * HEIGHTS.length * WINDOW + column) * 4;
    expect(field.sky[at]).toBeCloseTo(probe(baked, 4, 3)[0] ?? NaN);
    field.remove('a');
    field.update(eye, 12, hours);
    expect(field.sky[at]).toBe(1);
  });

  it('only changes when there is a reason to', () => {
    const field = new ProbeField();
    field.update(eye, 12, hours);
    expect(field.update({ ...eye, x: 40 }, 12.01, hours)).toBe(false);
    expect(field.update(eye, 12.5, hours)).toBe(true);
    expect(field.update({ ...eye, x: 400 }, 12.5, hours)).toBe(true);
  });
});
