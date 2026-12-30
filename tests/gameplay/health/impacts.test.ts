/** 500 people who are hit in every way, among walls, steps, slopes and vehicles. */
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { Street } from './street.ts';

const STREETS = 50;
const SPACING = 30;
const SECONDS = 5;
/**
 * Metres. A bumper at 100 km/h opens a joint for a step or two, and a little longer if it drives up some steps and pins
 * someone against the next. Nobody sees it, because bones are drawn at their own length.
 */
const OPEN = 0.12;

/** Mulberry32. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const [a, b] = [new Vector3(), new Vector3()];
const turn = new Quaternion();
const isLimp = (body: RigidBody): boolean => (body.userData as { limp?: boolean } | undefined)?.limp === true;

/** How far the two halves of a joint are apart, in metres. */
function worstGap(street: Street): number {
  let worst = 0;
  street.world.physics.impulseJoints.forEach((joint) => {
    const [one, two] = [joint.body1(), joint.body2()];
    if (!isLimp(one)) return;
    a.copy(joint.anchor1()).applyQuaternion(turn.copy(one.rotation())).add(one.translation());
    b.copy(joint.anchor2()).applyQuaternion(turn.copy(two.rotation())).add(two.translation());
    worst = Math.max(worst, a.distanceTo(b));
  });
  return worst;
}

function furnish(street: Street, x: number, z: number, random: () => number): void {
  const kind = Math.floor(random() * 6);
  if (kind === 1) street.box([4, 2, 0.15], [x, 2, z - 2 - random() * 4], { turn: random() - 0.5 });
  if (kind === 2) for (let i = 0; i < 6; i++) street.box([2, 0.08 * (i + 1), 0.15], [x, 0.08 * (i + 1), z - 1.5 - i * 0.3]);
  if (kind === 3) street.box([4, 0.3, 5], [x, 0.3, z - 6], { tilt: 0.35 });
  if (kind === 4) for (let i = 0; i < 4; i++) street.box([0.06, 0.6, 0.06], [x - 1.5 + i, 0.6, z - 2]);
  if (kind === 5) street.car(x + 0.8, z - 5, 0, { model: 'van', heading: random() * 6 });
}

test('500 impacts never make anyone fly apart, stretch or sink', { timeout: 120_000 }, async () => {
  const worst = { gap: 0, open: 0, speed: 0, bounce: 0, low: 0, drawn: Infinity };
  let [hits, fell, sunk] = [0, 0, 0];
  for (let i = 0; i < STREETS; i++) {
    const random = seeded(1000 + i);
    const street = await Street.create();
    const ways: string[] = [];
    for (let n = 0; n < 10; n++) {
      const [x, z] = [(n % 5) * SPACING - 60, Math.floor(n / 5) * 60 - 30];
      furnish(street, x, z, random);
      const way = n % 5;
      const high = way === 3 ? 3 + random() * 9 : 0;
      if (high) street.box([1.5, high / 2, 1.5], [x, high / 2, z + 1.3]);
      const person = street.person(x, z, { heading: random() * 6.3, y: high, seed: i * 10 + n });
      hits++;
      const angle = random() * 6.3;
      const [east, south] = [Math.sin(angle), Math.cos(angle)];
      if (way < 2) street.car(x + (random() - 0.5) * 2, z + 5, 22 + random() * 90, { model: ['hatchback', 'saloon', 'van'][Math.floor(random() * 3)] ?? 'van' });
      else if (way === 2) street.hurt(person.entity, { amount: 200, impulse: { x: east * 12, y: 0, z: south * 12 } });
      // Shoved off a roof.
      else if (way === 3) ragdolls.drop(person.entity, { velocity: { x: 0, y: 1, z: -4 - random() * 4 } });
      else street.hurt(person.entity, { amount: random() * 150, type: 'explosion', impulse: { x: east * 500, y: 250 + random() * 300, z: south * 500 } });
      ways.push(['car', 'car', 'shot', 'roof', 'blast'][way] ?? '');
    }
    const [limp, landed] = [new Set<number>(), new Set<number>()];
    let [open, deep] = [0, 0];
    street.run(SECONDS, () => {
      const before = worst.low;
      worst.low = 0;
      const gap = worstGap(street);
      worst.gap = Math.max(worst.gap, gap);
      open = gap > OPEN ? open + 1 : 0;
      worst.open = Math.max(worst.open, open);
      street.folk.forEach((person, n) => {
        if (ragdolls.limp(person.entity)) limp.add(n);
        if (ways[n] !== 'roof') return;
        const [, high] = street.heights(person.animator);
        if (high < 1.5) landed.add(n);
        if (landed.has(n) && person.animator.limp) worst.bounce = Math.max(worst.bounce, high);
      });
      street.world.physics.forEachRigidBody((body) => {
        if (!isLimp(body)) return;
        const { x, y, z } = body.linvel();
        const speed = Math.hypot(x, y, z);
        expect(Number.isFinite(speed)).toBe(true);
        worst.speed = Math.max(worst.speed, speed);
        worst.low = Math.min(worst.low, body.worldCom().y);
      });
      deep = worst.low < 0 ? deep + 1 : 0;
      worst.low = Math.min(before, worst.low);
      sunk = Math.max(sunk, deep);
    });
    for (const { animator } of street.folk) worst.drawn = Math.min(worst.drawn, street.heights(animator)[0]);
    fell += limp.size;
    street.dispose();
  }
  expect(hits).toBe(500);
  expect(fell).toBeGreaterThan(450);
  // Of 10 people together, in steps.
  expect(worst.open).toBeLessThan(9);
  expect(worst.gap).toBeLessThan(0.8);
  expect(worst.speed).toBeLessThan(45);
  // From up to 12 m.
  expect(worst.bounce).toBeLessThan(4);
  // The wheels press an arm into the road for a moment.
  expect(sunk).toBeLessThan(6);
  expect(worst.low).toBeGreaterThan(-0.15);
  // Fingers, and a knee of someone who has just begun to get up.
  expect(worst.drawn).toBeGreaterThan(-0.12);
});

test('nobody lies there propped up by their own arms and legs', { timeout: 60_000 }, async () => {
  // Joints at their ends once held up six of these 80 people.
  let [lay, propped] = [0, 0];
  for (const first of [110, 140, 190, 220, 280, 410, 440, 450]) {
    const street = await Street.create();
    for (let n = 0; n < 10; n++) {
      const [x, z] = [(n % 5) * SPACING - 60, Math.floor(n / 5) * 60 - 30];
      const person = street.person(x, z, { heading: 1.2, seed: first + n });
      const car = street.car(x - 0.25, z + 6.75, 30);
      const stop = street.world.events.on('damage', ({ target }) => {
        if (target !== person.entity) return;
        stop();
        car.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: false });
      });
    }
    /** How high the chest and the pelvis were when each of them last lay still, in metres. */
    const heights = new Map<unknown, number>();
    street.run(5, () => {
      const bodies = new Map<unknown, RigidBody[]>();
      street.world.physics.forEachRigidBody((body) => {
        if (isLimp(body)) bodies.set(body.userData, [...(bodies.get(body.userData) ?? []), body]);
      });
      for (const [who, [pelvis, chest]] of bodies) {
        if (!pelvis || !chest || a.copy(chest.linvel()).length() > 0.3) continue;
        heights.set(who, Math.max(pelvis.worldCom().y, chest.worldCom().y));
      }
    });
    lay += heights.size;
    propped += [...heights.values()].filter((high) => high > 0.27).length;
    street.dispose();
  }
  expect(lay).toBeGreaterThan(70);
  expect(propped).toBeLessThan(3);
});
