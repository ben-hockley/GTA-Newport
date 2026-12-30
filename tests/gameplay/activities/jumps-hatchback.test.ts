import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { JUMPS } from '../../../src/gameplay/activities/jumps.ts';
import { solidNewport } from '../../../tools/districts/solids.ts';
import { addRamps, jumpWith } from './course.ts';

describe('every stunt jump with a hatchback, through the whole city', () => {
  let physics: PhysicsWorld;
  beforeAll(async () => {
    physics = await solidNewport();
    addRamps(physics);
  }, 180_000);

  test.each(JUMPS)('$name', (jump) => {
    const { outcome, speed, off } = jumpWith(physics, jump, 'hatchback');
    console.log(jump.id, speed.toFixed(1), off.toFixed(1), outcome);
    expect(outcome).toMatchObject({ kind: 'landed', jump });
    expect(off).toBeLessThan(1);
    // Far enough for bronze.
    expect(outcome?.kind === 'landed' && outcome.metres).toBeGreaterThanOrEqual(jump.medals[2] ?? Infinity);
  }, 60_000);
});
