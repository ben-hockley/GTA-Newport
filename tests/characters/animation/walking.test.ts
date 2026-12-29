import { expect, test } from 'vitest';
import { CLIP_NAMES } from '../../../src/characters/animation/names.ts';
import { bone } from '../../../src/characters/animation/pose.ts';
import { MIXAMO, QUATERNIUS } from '../../../tools/animation/clips.ts';
import { clips, SlideMeter, STEP, Walker } from './people.ts';

const BODIES = [['player', 0], ...[0, 1, 2, 3, 4, 5].flatMap((body) => [['male', body] as const, ['female', body] as const])] as const;

test('the game knows every clip that is built', () => {
  expect([...CLIP_NAMES]).toEqual([...Object.keys(MIXAMO), ...Object.keys(QUATERNIUS)].toSorted());
  for (const name of CLIP_NAMES) expect(clips.get(name).name).toBe(name);
});

test.each(BODIES)('feet of %s %i slide less than 3 cm a step at a walk and a run', (kit, body) => {
  // Short legs reach a sprint sooner, so a run is this body's own.
  const run = clips.get('run').speed * new Walker(kit, body).animator.rig.height;
  for (const speed of [1, 1.4, 1.7, 2.5, run]) {
    const walker = new Walker(kit, body);
    walker.run(2, speed);
    const meter = new SlideMeter(walker);
    walker.run(6, speed, () => {
      meter.look();
    });
    expect(meter.slides.length).toBeGreaterThan(10);
    expect(Math.max(...meter.slides), `${String(speed)} m/s`).toBeLessThan(0.03);
  }
});

test('feet land once a step and say where', () => {
  const walker = new Walker();
  const steps: number[] = [];
  walker.run(1, 1.5);
  walker.animator.onStep = (foot, x, y, z, speed) => {
    steps.push(foot);
    expect(speed).toBeCloseTo(1.5);
    expect(Math.hypot(x - walker.object.position.x, y, z - walker.object.position.z)).toBeLessThan(0.8);
  };
  walker.run(4, 1.5);
  expect(steps.length).toBeGreaterThan(5);
  steps.forEach((foot, i) => {
    if (i > 0) expect(foot).not.toBe(steps[i - 1]);
  });
});

/** Fastest that the hands, feet and head move relative to the body, in m/s. */
function watch(walker: Walker): { look: () => void; fastest: () => number } {
  const parts = ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head'].map((name) => bone(name) * 3);
  const { at } = walker.animator.rig;
  let before = at.slice();
  let most = 0;
  return {
    look() {
      for (const i of parts) most = Math.max(most, Math.hypot(...[0, 1, 2].map((k) => (at[i + k] ?? 0) - (before[i + k] ?? 0))) / STEP);
      before = at.slice();
    },
    fastest: () => most,
  };
}

test('starting, stopping and turning round use clips of their own, and nothing jumps', () => {
  const walker = new Walker();
  const { animator } = walker;
  const seen: string[] = [];
  const motion = watch(walker);
  const each = (): void => {
    motion.look();
    const { state, clip } = animator.playing;
    if (state !== 'gait' && seen.at(-1) !== clip) seen.push(clip);
  };
  let speed = 0;
  const change = (to: number, rate: number): void => {
    animator.wantedSpeed = to;
    while (speed !== to) {
      speed = to > speed ? Math.min(to, speed + rate * STEP) : Math.max(to, speed - rate * STEP);
      walker.step(speed);
      each();
    }
  };
  walker.run(1, 0, each);
  change(1.6, 6);
  walker.run(2.5, 1.6, each);
  change(0, 6);
  walker.run(2, 0, each);
  expect(seen).toEqual(['walk-start', 'walk-stop']);
  animator.turn(Math.PI);
  walker.run(3, 0, each);
  expect(seen.at(-1)).toBe('turn-back-left');
  expect(walker.heading).toBeCloseTo(Math.PI, 2);
  animator.turn(-Math.PI);
  walker.run(3, 0, each);
  expect(seen.at(-1)).toBe('turn-back-right');
  expect(walker.heading).toBeCloseTo(0, 2);
  expect(animator.playing.state).toBe('gait');
  expect(motion.fastest()).toBeLessThan(9);
});

test('soles follow a slope and a kerb, and never go into the ground', () => {
  const height = (z: number): number => (z > -4 ? 0 : z > -8 ? (-z - 4) * 0.2 : z > -10 ? 0.8 : 0.67);
  const walker = new Walker();
  walker.animator.ground = (_x, _y, z, out) => {
    const sloping = z < -4 && z > -8;
    const size = Math.hypot(1, 0.2);
    Object.assign(out, { height: height(z), nx: 0, ny: sloping ? 1 / size : 1, nz: sloping ? 0.2 / size : 0 });
    return true;
  };
  let [deepest, tilted] = [0, 0];
  walker.run(8, 1.5, () => {
    walker.object.position.y = height(walker.object.position.z);
    for (const side of ['Left', 'Right'] as const) {
      const { ball, heel } = walker.soles(side);
      const { x, y, z } = ball.clone().add(heel).divideScalar(2);
      expect(Math.abs(x)).toBeLessThan(1);
      // Steps are met with a leg that is still on its way, so only the slope and the flat are held to this.
      if (z > -7.5 || z < -10.8) deepest = Math.max(deepest, height(z) - y);
      if (z < -5 && z > -7 && Math.abs(y - height(z)) < 0.015) tilted = Math.max(tilted, (ball.y - heel.y) / Math.hypot(ball.z - heel.z, ball.y - heel.y));
    }
  });
  expect(deepest).toBeLessThan(0.05);
  expect(tilted).toBeGreaterThan(0.12);
});

test('someone put down elsewhere stands there at once', () => {
  const walker = new Walker();
  walker.run(1, 1.4);
  walker.object.position.set(40, 3, -70);
  walker.step(0);
  const { ball } = walker.soles('Left');
  expect(ball.distanceTo(walker.object.position)).toBeLessThan(1);
});

test('a jump keeps its feet off the ground and lands on them', () => {
  const walker = new Walker();
  const { animator, object } = walker;
  walker.run(1, 4.5);
  animator.mode = 'air';
  animator.velocity.y = 4;
  let lowest = 0;
  const see = (): void => {
    for (const side of ['Left', 'Right'] as const) for (const { y } of Object.values(walker.soles(side))) lowest = Math.min(lowest, y - Math.max(0, object.position.y));
  };
  walker.step(4.5);
  expect(animator.playing.clip).toBe('running-jump');
  while (object.position.y > 0 && animator.velocity.y > -9) {
    see();
    animator.velocity.y -= 9.81 * STEP;
    walker.step(4.5);
  }
  object.position.y = animator.velocity.y = 0;
  animator.mode = 'ground';
  walker.run(1, 4.5, see);
  expect(animator.playing).toMatchObject({ state: 'gait', clip: 'none' });
  expect(lowest).toBeGreaterThan(-0.03);
});

test('people without a ground of their own keep their soles at their own height, however high the street is and as it climbs', () => {
  for (const [level, climb] of [[7, 0], [-3, 0], [7, 0.08], [7, -0.08]] as const) {
    const walker = new Walker();
    walker.object.position.y = level;
    let [lowest, highest, hips] = [Infinity, -Infinity, Infinity];
    const follow = (): void => { walker.object.position.y = level - walker.object.position.z * climb; };
    walker.run(1, 1.4, follow);
    walker.run(6, 1.4, () => {
      follow();
      const { y } = walker.object.position;
      // One foot always carries the weight, so the lower one is on the ground.
      const low = Math.min(...(['Left', 'Right'] as const).flatMap((side) => Object.values(walker.soles(side)).map((at) => at.y))) - y;
      lowest = Math.min(lowest, low);
      highest = Math.max(highest, low);
      hips = Math.min(hips, walker.at('Hips').y - y);
    });
    const where = `${String(level)} m up, climbing ${String(climb)}`;
    expect(lowest, where).toBeGreaterThan(-0.04);
    expect(highest, where).toBeLessThan(0.04);
    expect(hips, where).toBeGreaterThan(0.75);
  }
});
