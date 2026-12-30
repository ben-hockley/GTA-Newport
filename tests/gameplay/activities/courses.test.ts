import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { SIZES } from '../../../src/ai/traffic/models.ts';
import { LINE_STRIDE, type Racer } from '../../../src/engine/racing.ts';
import { Course, COURSES, LEAD } from '../../../src/gameplay/activities/courses.ts';
import { clock, medalFor, ordinal, Race } from '../../../src/gameplay/activities/race.ts';
import { solidNewport } from '../../../tools/districts/solids.ts';

test('there are four races and three time trials', () => {
  expect(COURSES.filter(({ file }) => file.kind === 'race')).toHaveLength(4);
  expect(COURSES.filter(({ file }) => file.kind === 'trial')).toHaveLength(3);
  expect(new Set(COURSES.map(({ id }) => id)).size).toBe(7);
  for (const { file } of COURSES) {
    expect(file.prizes).toHaveLength(3);
    expect(file.kind === 'race' ? file.rivals.length : file.medals?.length).toBeGreaterThanOrEqual(3);
    for (const model of file.rivals) expect(SIZES.has(model), model).toBe(true);
  }
});

describe('through the whole city, a car can follow', () => {
  let physics: PhysicsWorld;
  beforeAll(async () => {
    physics = await solidNewport();
    physics.step();
  }, 180_000);

  test.each(COURSES.map((course) => [course.file.name, course] as const))('%s', (_, { line, start, finish }) => {
    const [from, way] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }];
    const ray = new RAPIER.Ray(from, way);
    const faults: string[] = [];
    for (let i = Math.round(start / LINE_STRIDE); i < finish / LINE_STRIDE; i++) {
      const [a, b] = [line[i], line[i + 1]];
      if (!a || !b) break;
      const where = `${a.x.toFixed(0)}, ${a.z.toFixed(0)}`;
      Object.assign(from, { x: a.x, y: a.y + 1.5, z: a.z });
      Object.assign(way, { x: 0, y: -1, z: 0 });
      const ground = physics.castRay(ray, 3, true)?.timeOfImpact;
      if (ground === undefined || Math.abs(ground - 1.5) > 0.45) faults.push(`no road at ${where}`);
      const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const long = Math.hypot(dx, dy, dz);
      expect(long).toBeLessThan(LINE_STRIDE * 1.3);
      // Both wings of the car, at the height of the bumper.
      for (const side of [-0.95, 0, 0.95]) {
        Object.assign(from, { x: a.x - (dz / long) * side, y: a.y + 0.9, z: a.z + (dx / long) * side });
        Object.assign(way, { x: dx / long, y: dy / long, z: dz / long });
        if (physics.castRay(ray, long, true)) faults.push(`something in the way at ${where}`);
      }
    }
    expect(faults).toEqual([]);
  }, 60_000);
});

/** A circle of about 400 m. */
const ROUND = new Course({
  id: 'round', name: 'Round', about: '', kind: 'race', laps: 2, rivals: ['van'], prizes: [3, 2, 1],
  line: Array.from({ length: 65 }, (_, i) => [Math.sin((i / 32) * Math.PI) * 64, 0, Math.cos((i / 32) * Math.PI) * 64]),
});

describe('a race', () => {
  test('goes from gate to gate, lap by lap', () => {
    const { gates, inLap, start, finish } = ROUND;
    expect(gates).toHaveLength(inLap * 2);
    expect(gates.at(-1)?.metres).toBeCloseTo(finish);
    expect(start).toBe(LEAD);
    const race = new Race(ROUND, []);
    race.step(3.1, ROUND.at(start));
    // The last gate of the lap is where it begins, and does not count yet.
    expect(race.passed).toBe(0);
    for (const [i, gate] of gates.entries()) {
      expect(race.lap).toBe(i < inLap ? 1 : 2);
      expect(race.step(1, gate)).toBe(true);
    }
    expect(race.finished).toEqual({ seconds: expect.closeTo(0.1 + gates.length, 5) as number, place: 1 });
  });

  test('counts who is ahead, and who was home first', () => {
    const rival = { metres: 0, out: false } as { -readonly [K in keyof Racer]: Racer[K] };
    const race = new Race(ROUND, [rival]);
    race.step(4, ROUND.at(LEAD + 20));
    expect(race.place).toBe(1);
    rival.metres = LEAD + 60;
    expect(race.place).toBe(2);
    rival.out = true;
    expect(race.place).toBe(1);
    rival.out = false;
    rival.metres = ROUND.finish;
    for (const gate of ROUND.gates) race.step(1, gate);
    expect(race.finished?.place).toBe(2);
  });
});

test('medals and times', () => {
  expect([10, 20, 20.1, 31].map((seconds) => medalFor(seconds, [10, 20, 30]))).toEqual([0, 1, 2, 3]);
  expect(clock(83.46)).toBe('1:23.4');
  expect(clock(-2)).toBe('0:00.0');
  expect([1, 2, 3, 4].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th']);
});
