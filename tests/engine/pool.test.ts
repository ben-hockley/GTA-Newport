import { expect, test, vi } from 'vitest';
import { ObjectPool } from '../../src/engine/pool.ts';
import { Scratch } from '../../src/engine/scratch.ts';

test('a pool reuses objects and only makes more when it runs out', () => {
  const create = vi.fn(() => ({}));
  const pool = new ObjectPool(create, 2);
  const a = pool.acquire();
  pool.acquire();
  expect(create).toHaveBeenCalledTimes(2);
  pool.release(a);
  expect(pool.acquire()).toBe(a);
  pool.acquire();
  expect(create).toHaveBeenCalledTimes(3);
  expect(pool.inUse).toBe(3);
  expect(pool.available).toBe(0);
});

test('a pool notices when more comes back than went out', () => {
  const pool = new ObjectPool(() => ({}), 1);
  const item = pool.acquire();
  pool.release(item);
  expect(() => {
    pool.release(item);
  }).toThrow('more objects');
});

test('scratch objects differ within a pass, and are the same again, but clean, in the next', () => {
  const scratch = new Scratch();
  const a = scratch.vec3(1, 2, 3);
  const b = scratch.vec3();
  const rotation = scratch.quat().set(1, 0, 0, 0);
  expect(a).not.toBe(b);
  scratch.reset();
  expect(scratch.vec3()).toBe(a);
  expect(a.toArray()).toEqual([0, 0, 0]);
  expect(scratch.quat()).toBe(rotation);
  expect(rotation.toArray()).toEqual([0, 0, 0, 1]);
});
