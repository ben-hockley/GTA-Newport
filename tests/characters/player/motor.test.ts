import { expect, test } from 'vitest';
import { SPEEDS } from '../../../src/characters/player/motor.ts';
import { POOL } from '../../../src/dev/gym/course.ts';
import { enterGym } from './gym.ts';

const NORTH = { z: -1, ahead: 1 };

test('walks, runs and stops', async () => {
  const { motor, position, run } = await enterGym(0, 0, 30);
  run(1, NORTH);
  expect(-motor.velocity.z).toBeCloseTo(SPEEDS.walk, 1);
  run(3, { ...NORTH, sprint: true });
  expect(-motor.velocity.z).toBeGreaterThan(1);
  expect(motor.mode).toBe('ground');
  expect(Math.abs(position.y)).toBeLessThan(0.03);
  run(1);
  expect(motor.velocity.length()).toBeLessThan(0.01);
});

test('a runner who turns back slows down first, and someone who stands turns at once', async () => {
  const { motor, position, run } = await enterGym(0, 0, 26);
  run(2.5, { ...NORTH, sprint: true });
  expect(-motor.velocity.z).toBeGreaterThan(5.5);
  const from = position.z;
  run(0.3, { z: 1, sprint: true });
  expect(position.z).toBeLessThan(from - 0.8);
  run(1.5, { z: 1, sprint: true });
  expect(motor.velocity.z).toBeGreaterThan(3);

  const other = await enterGym(0, 0, 14);
  other.run(0.4, { z: 1 });
  expect(other.motor.velocity.z).toBeGreaterThan(1);
});

test.each([[9.5, 'low'], [13.5, 'high']])('walks up and down stairs at x %f (%s steps)', async (x) => {
  const { motor, position, run } = await enterGym(x, 0, -6);
  run(9, NORTH, () => {
    expect(motor.mode).toBe('ground');
    return position.z > -15;
  });
  expect(position.y).toBeCloseTo(3.06, 1);
  run(9, { z: 1 }, () => {
    expect(motor.mode).toBe('ground');
    return position.z < -6;
  });
  expect(position.y).toBeCloseTo(0, 1);
});

test('climbs slopes of 45 degrees but not of 60', async () => {
  for (const [x, up] of [[-26.3, true], [-22.3, true], [-18.3, true], [-14.3, false]] as const) {
    const { position, run } = await enterGym(x, 0, -6);
    run(9, NORTH, () => position.z > -17);
    if (up) expect(position.y, String(x)).toBeCloseTo(2.4, 1);
    else expect(position.y).toBeLessThan(1);
  }
});

test('stays put on a slope', async () => {
  const { position, run } = await enterGym(-18.3, 0, -6);
  run(9, NORTH, () => position.y < 1.2);
  run(0.5);
  const from = position.clone();
  run(3);
  expect(position.distanceTo(from)).toBeLessThan(0.02);
});

test.each([[-7.7, 0.5], [-4.3, 0.8], [-0.9, 1], [2.5, 1.25]])('vaults the wall at x %f, %f m high', async (x) => {
  for (const sprint of [false, true]) {
    const { motor, position, run } = await enterGym(x, 0, 6);
    const kinds: string[] = [];
    motor.events.began = (kind) => kinds.push(kind);
    run(5, { ...NORTH, sprint }, () => position.z > 2.75);
    run(1.3, { ...NORTH, sprint, jump: true });
    expect(kinds).toEqual(['vault']);
    expect(position.z).toBeLessThan(1.6);
    expect(motor.mode).toBe('ground');
    expect(motor.velocity.length()).toBeGreaterThan(1);
  }
});

test('vaults a railing', async () => {
  const { motor, position, run } = await enterGym(10, 0, 3);
  run(1, NORTH);
  run(1.2, { ...NORTH, jump: true });
  expect(position.z).toBeLessThan(1.6);
  expect(motor.rescues).toBe(0);
});

test.each([[-7.7, 0.6], [-4.3, 1.2], [-0.9, 1.6], [2.5, 2]])('climbs on to the block at x %f, %f m high', async (x, height) => {
  const { motor, position, run } = await enterGym(x, 0, -1);
  run(1, NORTH);
  run(1.5, { jump: true });
  expect(position.y).toBeCloseTo(height, 1);
  expect(motor.mode).toBe('ground');
});

test('cannot climb what is over 2.1 m, not even with a jump', async () => {
  const { position, run } = await enterGym(5.9, 0, -1);
  for (let i = 0; i < 6; i++) run(1, { ...NORTH, jump: true, reach: true });
  expect(position.y).toBeLessThan(0.1);
});

test('jumps about 0.8 m high, and clears wide gaps only at a run', async () => {
  const { position, run } = await enterGym(0, 0, 14);
  let top = 0;
  run(1.5, { jump: true }, () => {
    top = Math.max(top, position.y);
    return undefined;
  });
  expect(top).toBeGreaterThan(0.7);
  expect(top).toBeLessThan(0.95);
  // The gap of 2.5 m between 10.5 and 8.
  for (const [sprint, clears] of [[true, true], [false, false]] as const) {
    const gym = await enterGym(19.5, 3.05, 14);
    gym.run(4, { ...NORTH, sprint }, () => gym.position.z > 10.75);
    gym.run(1.5, { ...NORTH, sprint, jump: true }, () => gym.position.z > 6);
    expect(gym.position.y > 2.5, `sprint ${String(sprint)}`).toBe(clears);
  }
});

test('falls hurt from 3 m or more', async () => {
  for (const [y, hurts] of [[2, false], [5, true]] as const) {
    const { motor, position, run } = await enterGym(0, 0, 14);
    let hit = 0;
    motor.events.landed = (speed) => {
      hit = speed;
    };
    position.y = y;
    motor.mode = 'air';
    run(2);
    expect(hit > 8.5).toBe(hurts);
    expect(hit).toBeCloseTo(Math.sqrt(2 * 12.5 * y), 0);
  }
});

test('crouches under a low ceiling and stands up only behind it', async () => {
  const { motor, position, run } = await enterGym(0.5, 0, -18);
  run(2, NORTH);
  expect(position.z).toBeGreaterThan(-20);
  run(3, { ...NORTH, crouch: true });
  expect(position.z).toBeLessThan(-21.5);
  run(0.5, { crouch: true });
  expect(motor.crouched).toBe(true);
  run(6, NORTH);
  expect(position.z).toBeLessThan(-28);
  run(0.5, { crouch: true });
  expect(motor.crouched).toBe(false);
});

test('climbs ladders up, over the top and down again', async () => {
  const { motor, position, run } = await enterGym(27, 0, -6);
  run(8, NORTH, () => position.y < 3.3);
  run(1.2);
  expect(motor.mode).toBe('ground');
  expect(position.y).toBeCloseTo(3.4, 1);
  expect(position.z).toBeLessThan(-9.2);
  expect(motor.climbDown()).toBe(true);
  run(6, { z: -1, ahead: -1 }, () => motor.mode !== 'ground');
  expect(position.y).toBeCloseTo(0, 1);
  expect(position.z).toBeGreaterThan(-8.8);
});

test('swims, wades out on the slope and climbs out by the ladder and over the edge', async () => {
  const { motor, position, run } = await enterGym(-20, 0, 9);
  run(3, { z: 1 });
  expect(motor.mode).toBe('swim');
  run(2);
  expect(position.y).toBeCloseTo(POOL.water - 1.45, 1);
  run(6, { x: -1 });
  run(14, { z: 1 }, () => position.y < -0.05);
  expect(motor.mode).toBe('ground');

  const ladder = await enterGym(-15, -1.5, 20);
  ladder.run(12, { x: 1, ahead: 1 }, () => ladder.position.x < -11.5);
  ladder.run(0.5);
  expect(ladder.position.y).toBeCloseTo(0, 1);

  const side = await enterGym(-15, -1.5, 25);
  side.run(3, { x: 1 });
  side.run(1.5, { x: 1, jump: true });
  expect(side.position.y).toBeCloseTo(0, 1);
});
