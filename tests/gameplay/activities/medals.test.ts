import { expect, test } from 'vitest';
import { JUMPS } from '../../../src/gameplay/activities/jumps.ts';
import { medalOf, medalOfJump, nextJump } from '../../../src/gameplay/activities/medals.ts';

test('the first three places are medals', () => {
  expect([undefined, 1, 2, 3, 4].map(medalOf)).toEqual(['none', 'gold', 'silver', 'bronze', 'none']);
});

test('a jump is worth the best medal that it is long enough for', () => {
  const medals = [70, 50, 30];
  expect([undefined, 29.9, 30, 50, 69.9, 70, 200].map((metres) => medalOfJump(metres, medals))).toEqual(['none', 'none', 'bronze', 'silver', 'silver', 'gold', 'gold']);
  expect([undefined, 30, 50, 70].map((metres) => nextJump(metres, medals))).toEqual(['Bronze needs 30 m.', 'Silver needs 50 m.', 'Gold needs 70 m.', '']);
});

test.each(JUMPS)('$name has three medals, further apart than luck', ({ medals }) => {
  const [gold = 0, silver = 0, bronze = 0] = medals;
  expect(medals).toHaveLength(3);
  expect(bronze).toBeGreaterThan(15);
  expect(silver - bronze).toBeGreaterThan(5);
  expect(gold - silver).toBeGreaterThan(5);
});
