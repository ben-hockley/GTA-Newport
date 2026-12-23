import { type Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { bone } from '../../../src/characters/animation/pose.ts';
import { clips, STEP, Walker } from './people.ts';

const AHEAD = new Vector3(0, 0, -1);

function facing(walker: Walker, name: string, out = AHEAD): Vector3 {
  return out.clone().applyQuaternion(new Quaternion().fromArray(walker.animator.rig.turn, bone(name) * 4));
}

function barrel(walker: Walker, grip: Object3D): Vector3 {
  return facing(walker, 'RightHand', AHEAD.clone().applyQuaternion(grip.quaternion));
}

const towards = (yaw: number, pitch: number): Vector3 =>
  new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

test.each(['pistol', 'rifle'] as const)('a %s points where its owner aims, and the eyes follow', (stance) => {
  for (const [yaw, pitch, speed] of [[0, 0, 0], [0.8, 0.4, 0], [-0.7, -0.5, 0], [0, 0.2, 1.8]] as const) {
    const walker = new Walker('player');
    const { animator } = walker;
    animator.stance = stance;
    Object.assign(animator.aim, { active: true, yaw, pitch });
    walker.run(1.5, speed);
    expect(barrel(walker, animator.grip(stance)).angleTo(towards(yaw, pitch))).toBeLessThan(0.06);
    expect(facing(walker, 'Head').angleTo(towards(yaw, pitch))).toBeLessThan(0.35);
  }
});

test('the head turns to look, but not further than a neck goes', () => {
  const walker = new Walker();
  walker.run(1, 0);
  const ahead = facing(walker, 'Head');
  walker.animator.lookAt = new Vector3(-3, 1.6, -3);
  walker.run(1, 0);
  const left = facing(walker, 'Head');
  expect(Math.atan2(-left.x, -left.z) - Math.atan2(-ahead.x, -ahead.z)).toBeCloseTo(Math.PI / 4, 0);
  walker.animator.lookAt = new Vector3(0, 1.6, 5);
  walker.run(1.5, 0);
  expect(facing(walker, 'Head').angleTo(ahead)).toBeLessThan(0.2);
});

test('hands reach the wheel while the car moves', () => {
  const walker = new Walker('player');
  const { animator, object } = walker;
  animator.mode = 'seat';
  const wheel = [new Vector3(-0.17, 0.98, -0.48), new Vector3(0.17, 0.98, -0.48)] as const;
  animator.hands[0] = { position: new Vector3(), grip: true };
  animator.hands[1] = { position: new Vector3(), grip: true };
  for (let t = 0; t < 1.5; t += STEP) {
    walker.heading += 0.01;
    // The car carries its driver before the hands are placed.
    animator.velocity.set(0, 0, -20).applyAxisAngle(new Vector3(0, 1, 0), walker.heading);
    wheel.forEach((at, side) => {
      animator.hands[side]?.position.copy(at).applyAxisAngle(new Vector3(0, 1, 0), walker.heading).add(object.position).addScaledVector(animator.velocity, STEP);
    });
    walker.step(20);
  }
  expect(walker.at('LeftHand').distanceTo(animator.hands[0].position)).toBeLessThan(0.01);
  expect(walker.at('RightHand').distanceTo(animator.hands[1].position)).toBeLessThan(0.01);
});

test('a layer moves the chest and arms and leaves the legs alone', () => {
  const [plain, caller] = [new Walker(), new Walker()];
  caller.animator.play('phone-talk', { over: 'upper' });
  for (const walker of [plain, caller]) walker.run(2, 1.4);
  for (const name of ['LeftFoot', 'RightLeg']) expect(caller.at(name).distanceTo(plain.at(name))).toBeLessThan(0.01);
  // The phone is at the ear.
  expect(caller.at('RightHand').distanceTo(caller.at('Head'))).toBeLessThan(0.3);
  expect(caller.at('RightHand').distanceTo(plain.at('RightHand'))).toBeGreaterThan(0.4);
  caller.animator.stop('layer');
  for (const walker of [plain, caller]) walker.run(1, 1.4);
  expect(caller.at('RightHand').distanceTo(plain.at('RightHand'))).toBeLessThan(0.02);
});

test('a blow is added to whatever the legs do', () => {
  const [plain, hurt] = [new Walker(), new Walker()];
  for (const walker of [plain, hurt]) walker.run(1, 1.4);
  hurt.animator.play('hit-shoulder', { over: 'added' });
  let most = 0;
  for (let t = 0; t < 3; t += STEP) {
    for (const walker of [plain, hurt]) walker.step(1.4);
    most = Math.max(most, hurt.at('Head').distanceTo(plain.at('Head')));
    expect(hurt.at('LeftFoot').distanceTo(plain.at('LeftFoot'))).toBeLessThan(0.01);
  }
  expect(most).toBeGreaterThan(0.08);
  expect(hurt.at('Head').distanceTo(plain.at('Head'))).toBeLessThan(0.01);
});

test('marks come in order, once each, and a mirrored clip goes the other way', () => {
  const ways = [false, true].map((mirrored) => {
    const walker = new Walker();
    const marks: string[] = [];
    walker.animator.onMark = (mark) => marks.push(mark);
    walker.animator.play('car-enter', { mirrored });
    walker.run(clips.get('car-enter').seconds + 0.5, 0);
    expect(marks).toEqual(['open', 'seat', 'close', 'end']);
    return walker.object.position;
  });
  const [there, mirrored] = ways;
  expect(there?.length()).toBeGreaterThan(0.3);
  expect(mirrored?.x).toBeCloseTo(-(there?.x ?? 0), 2);
  expect(mirrored?.z).toBeCloseTo(there?.z ?? 0, 2);
});

test('an override has the last word on the pose', () => {
  const walker = new Walker();
  walker.run(0.5, 0);
  const before = walker.at('Hips').y;
  walker.animator.override = (pose) => {
    pose.hips[1] = -0.5;
  };
  walker.animator.mode = 'air';
  walker.run(1, 0);
  expect(walker.at('Hips').y).toBeLessThan(before - 0.3);
});
