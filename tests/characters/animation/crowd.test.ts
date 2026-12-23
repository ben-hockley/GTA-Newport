import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { AnimatedCrowd } from '../../../src/characters/animation/crowd.ts';
import { STEP, Walker } from './people.ts';

const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 500);
camera.position.set(0, 1.7, 0);
camera.lookAt(new Vector3(0, 1.7, -1));
camera.updateMatrixWorld();

/** How often the crowd has updated this person. */
function counted(walker: Walker): () => number {
  let count = 0;
  const { animator } = walker;
  const update = animator.update.bind(animator);
  animator.update = (dt) => {
    count++;
    update(dt);
  };
  return () => count;
}

test('people far away or off screen are updated less often, and time does not get lost', () => {
  const crowd = new AnimatedCrowd();
  const counts = ([[0, -5], [0, -15], [0, -30], [0, -80], [0, 60]] as const).map(([x, z]) => {
    const walker = new Walker();
    walker.object.position.set(x, 0, z);
    crowd.add(walker.animator);
    return counted(walker);
  });
  for (let i = 0; i < 60; i++) crowd.update(STEP, camera);
  expect(counts.map((count) => count())).toEqual([60, 30, 20, 15, 6]);
});

test('80 people who are close enough for every detail cost under 3 ms', () => {
  const walkers = Array.from({ length: 80 }, (_, i) => new Walker(i % 2 ? 'male' : 'female', i % 6, i));
  const crowd = new AnimatedCrowd();
  walkers.forEach((walker, i) => {
    walker.object.position.set(((i % 10) - 4.5) * 0.7, 0, -4 - Math.floor(i / 10) * 0.6);
    walker.animator.velocity.set(0, 0, -(i % 4 === 0 ? 0 : 1.4));
    crowd.add(walker.animator, true);
  });
  const times: number[] = [];
  for (let i = 0; i < 400; i++) {
    const before = performance.now();
    crowd.update(STEP, camera);
    if (i >= 150) times.push(performance.now() - before);
  }
  // The middle one, because machines that run many tests at once stall now and then.
  const typical = times.toSorted((a, b) => a - b)[times.length >> 1] ?? Infinity;
  expect(typical).toBeLessThan(3);
});
