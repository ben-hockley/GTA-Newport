import { expect, test } from 'vitest';
import { climber, HIGH, LOW, type Stairs } from './climber.ts';

/** How far a shoe or a shin may be in a step before one sees it. */
const DEEP = 0.02;
const ROUND = Math.PI;
const PACES = [['walks', false, 1], ['runs', true, 0.72], ['sprints', true, 1]] as const;

/** The deepest that a shoe and a shin get into the steps on the way, in metres. */
async function deepest(stairs: Stairs, down: boolean, wish: { x?: number; z?: number; face?: number; sprint?: boolean }): Promise<{ sole: number; shin: number }> {
  const middle = (stairs.west + stairs.east) / 2;
  const { go } = await climber(wish.x ? stairs.west + 0.2 : middle, down ? 3.06 : 0, down ? -16.2 : -4, wish.face ?? (down ? ROUND : 0));
  const worst = { sole: 0, shin: 0 };
  let arrived = false;
  go(14, { z: down ? 1 : -1, ahead: 1, ...wish }, ({ sole, shin, z }) => {
    worst.sole = Math.max(worst.sole, sole);
    worst.shin = Math.max(worst.shin, shin);
    arrived = down ? z > -5 : z < -15;
    return !arrived;
  }, stairs);
  expect(arrived).toBe(true);
  return worst;
}

for (const [does, sprint, push] of PACES) {
  test.each([['up', false], ['down', true]] as const)(`the player ${does} %s stairs without a leg in the steps`, async (_, down) => {
    const { sole, shin } = await deepest(LOW, down, { z: down ? push : -push, sprint });
    expect(sole).toBeLessThan(DEEP);
    expect(shin).toBeLessThan(DEEP);
  });
}

test.each([['at an angle', { x: 0.26, z: -0.966 }], ['sideways', { face: ROUND / 2 }]] as const)('the player climbs stairs %s without a leg in the steps', async (_, wish) => {
  const { sole, shin } = await deepest(LOW, false, wish);
  expect(sole).toBeLessThan(DEEP);
  expect(shin).toBeLessThan(DEEP);
});

test('the player walks up and down steps of 34 cm without a leg in them', async () => {
  for (const down of [false, true]) {
    const { sole, shin } = await deepest(HIGH, down, {});
    expect(sole).toBeLessThan(DEEP);
    expect(shin).toBeLessThan(DEEP);
  }
});

test.each([['walk', false], ['sprint', true]] as const)('feet stand still on the steps at a %s', async (_, sprint) => {
  const { go } = await climber(9.5, 0, -4);
  const slides: number[] = [];
  const down: Partial<Record<'Left' | 'Right', { x: number; z: number; step: number; frames: number; most: number } | undefined>> = {};
  go(6, { z: -1, ahead: 1, sprint }, ({ walker, z }) => {
    for (const side of ['Left', 'Right'] as const) {
      const { ball } = walker.soles(side);
      const step = Math.round(ball.y / LOW.rise);
      const on = Math.abs(ball.y - step * LOW.rise) < 0.006;
      const foot = down[side];
      if (foot && on && foot.step === step) {
        foot.frames++;
        foot.most = Math.max(foot.most, Math.hypot(ball.x - foot.x, ball.z - foot.z));
      } else {
        // In fewer frames it only swings past.
        if (foot && foot.step > 0 && foot.frames > 3) slides.push(foot.most);
        down[side] = on ? { x: ball.x, z: ball.z, step, frames: 1, most: 0 } : undefined;
      }
    }
    return z > -14;
  }, LOW);
  expect(slides.length).toBeGreaterThan(1);
  expect(Math.max(...slides)).toBeLessThan(0.02);
});
