import { expect, test, vi } from 'vitest';
import { Nearby, REACH } from '../../../src/world/districts/nearby.ts';

const area = { minX: 0, minZ: 0, maxX: 100, maxZ: 100 };
const at = (x: number): { x: number; z: number } => ({ x, z: 50 });
const settled = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });

function setUp(load = () => Promise.resolve({ name: 'docks' })) {
  const place = { area, load: vi.fn(load), drop: vi.fn() };
  const onError = vi.fn();
  return { place, onError, nearby: new Nearby([place], onError) };
}

test('a district is loaded near the camera or the player, and let go only well beyond that', async () => {
  const { place, nearby } = setUp();
  const [out, between, near, away] = [at(101 + REACH.load), at(100 + (REACH.load + REACH.leave) / 2), at(99 + REACH.load), at(101 + REACH.leave)];
  nearby.update(out, out);
  expect(place.load).not.toHaveBeenCalled();
  nearby.update(out, near);
  await settled();
  expect(nearby.get(0)).toEqual({ name: 'docks' });
  nearby.update(between, between);
  expect(place.drop).not.toHaveBeenCalled();
  nearby.update(away, away);
  expect(place.drop).toHaveBeenCalledOnce();
  expect(nearby.get(0)).toBeUndefined();
  nearby.update(near, near);
  expect(place.load).toHaveBeenCalledTimes(2);
});

test('a district stays while a chunk stands on it', async () => {
  const { place, nearby } = setUp();
  const away = at(5000);
  expect(await nearby.hold(0)).toEqual({ name: 'docks' });
  nearby.update(away, away);
  expect(place.drop).not.toHaveBeenCalled();
  nearby.release(0);
  nearby.update(away, away);
  expect(place.drop).toHaveBeenCalledOnce();
});

test('arriving waits for what is near and nothing else', async () => {
  const { place, nearby } = setUp();
  await nearby.arrive(5000, 50);
  expect(place.load).not.toHaveBeenCalled();
  await nearby.arrive(150, 50);
  expect(nearby.get(0)).toBeDefined();
});

test('a failure is told once, and is not tried again in every frame', async () => {
  const { place, onError, nearby } = setUp(() => Promise.reject(new Error('gone')));
  for (let i = 0; i < 3; i++) {
    nearby.update(at(50), at(50));
    await settled();
  }
  expect(place.load).toHaveBeenCalledOnce();
  expect(onError).toHaveBeenCalledOnce();
});

test('what arrives after the end is dropped', async () => {
  const { place, nearby } = setUp();
  nearby.update(at(50), at(50));
  nearby.dispose();
  await settled();
  expect(place.drop).toHaveBeenCalledOnce();
});
