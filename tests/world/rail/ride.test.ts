import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import { CLEAR } from '../../../src/world/rail/train.ts';
import { addRailway, SolidTrain } from './site.ts';

/** Always the same numbers from 0 to 1. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Rides from one side of the map to the other. `wander` runs about all the time. */
async function ride(kind: 'passenger' | 'freight', way: 1 | -1, car: number, at: readonly [number, number, number], wander: boolean, seed = 1): Promise<{ motor: Motor; train: SolidTrain; low: number; high: number; wide: number; slid: number; shook: number }> {
  const physics = await createPhysicsWorld();
  addRailway(physics);
  const { keep } = new SolidTrain(physics, { kind, way }).train.journey;
  const train = new SolidTrain(physics, { kind, way }, keep.from + 230);
  // It is already moving when they get on.
  for (let i = 0; i < 3; i++) {
    train.step();
    physics.step();
  }
  const motor = new Motor(physics, 1 as EntityId);
  motor.place(train.out(car, ...at));
  const roll = dice(seed);
  const intent: Intent = { x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false };
  const seen = { low: Infinity, high: -Infinity, wide: 0, slid: 0, shook: 0 };
  let before = train.into(car, motor.body.position);
  const start = before.clone();
  for (let i = 0; train.train.at < keep.to - 30; i++) {
    if (wander && i % 40 === 0) {
      const angle = roll() * Math.PI * 2;
      const push = roll() < 0.2 ? 0 : 1;
      intent.x = Math.sin(angle) * push;
      intent.z = Math.cos(angle) * push;
      intent.sprint = roll() < 0.5;
    }
    intent.jump = wander && roll() < 0.004;
    // Stays on board while the doors are open.
    if (train.train.doors > 0) intent.x = intent.z = 0;
    train.step({ ...CLEAR });
    motor.step(FIXED_STEP, intent);
    physics.step();
    let nearest = car;
    if (wander) train.cars.forEach((_, k) => { if (Math.abs(train.into(k, motor.body.position).z) < Math.abs(train.into(nearest, motor.body.position).z)) nearest = k; });
    const now = train.into(nearest, motor.body.position);
    seen.low = Math.min(seen.low, now.y);
    seen.high = Math.max(seen.high, now.y);
    seen.wide = Math.max(seen.wide, Math.abs(now.x));
    if (i > 60) {
      seen.slid = Math.max(seen.slid, Math.hypot(now.x - start.x, now.z - start.z));
      seen.shook = Math.max(seen.shook, now.distanceTo(before));
    }
    before = now;
  }
  return { motor, train, ...seen };
}

describe('the player on a train at full speed', () => {
  it.each([
    ['inside', 'passenger', 1, 1, [0, 1.2, 1.5], 1.15],
    ['on the roof', 'passenger', -1, 2, [0.2, 3.8, 0], 3.7],
    ['on a container', 'freight', 1, 5, [0, 3.7, 1], 3.62],
    ['in a wagon of stones', 'freight', -1, 2, [0.3, 2.7, 1], 2.6],
  ] as const)('stands still %s for the whole journey', async (_, kind, way, car, at, floor) => {
    const { slid, shook, low, high, motor } = await ride(kind, way, car, at, false);
    expect(slid).toBeLessThan(0.35);
    expect(shook).toBeLessThan(0.03);
    expect(low).toBeGreaterThan(floor - 0.08);
    expect(high).toBeLessThan(floor + 0.2);
    expect(motor.rescues).toBe(0);
  }, 90_000);

  it.each([[1, 1], [-1, 2]] as const)('runs about inside, from car to car, way %i', async (way, seed) => {
    const { low, wide, high, motor } = await ride('passenger', way, 1, [0, 1.2, 1.5], true, seed);
    expect(low).toBeGreaterThan(1.05);
    expect(high).toBeLessThan(3);
    expect(wide).toBeLessThan(1.1);
    expect(motor.rescues).toBe(0);
  }, 90_000);
});

