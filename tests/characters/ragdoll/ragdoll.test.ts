import { Vector3 } from 'three/webgpu';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { bone } from '../../../src/characters/animation/pose.ts';
import { MOST } from '../../../src/characters/ragdoll/falls.ts';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { Street } from '../../gameplay/health/street.ts';
import { Walker } from '../animation/people.ts';

let street: Street;
beforeEach(async () => {
  street = await Street.create();
});
afterEach(() => {
  street.dispose();
});

/** The faller lines the body up with the first frame of these clips. */
test('the clips begin on the back with the head to the south, and on the front with it to the north', () => {
  for (const [name, head, face] of [['get-up-back', 1, 1], ['get-up-front', -1, -1]] as const) {
    const walker = new Walker();
    walker.run(0.1, 0);
    walker.animator.play(name, { blend: 0, hold: true });
    walker.step(0, 0, 0.001);
    const [neck, hips] = [walker.at('Neck'), walker.at('Hips')];
    expect(Math.sign(neck.z - hips.z)).toBe(head);
    expect(Math.sign(walker.at('Spine2', new Vector3(0, 0, -0.3)).y - walker.at('Spine2').y)).toBe(face);
  }
});

test('no more than twelve are limp at once', () => {
  const folk = Array.from({ length: 16 }, (_, i) => street.person((i % 4) * 3, Math.floor(i / 4) * 3));
  folk.forEach(({ entity }, i) => {
    ragdolls.drop(entity, { stays: i % 2 === 0, velocity: { x: 0, y: 0, z: -2 } });
    street.run(0.1);
  });
  const limp = folk.filter(({ entity }) => ragdolls.limp(entity));
  expect(limp).toHaveLength(MOST);
  // The dead who lost their physics lie where they fell.
  street.run(8);
  for (const [i, { held }] of folk.entries()) expect(held).toBe(i % 2 === 0);
});

test.each([0, 1, 2, 3, 4, 5])('someone goes limp and gets up without a jump (%i)', (i) => {
  const person = street.person(0, 0, { heading: i });
  street.run(0.5);
  const { rig, object } = person.animator;
  const joints = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map(bone);
  const place = (index: number): Vector3 => new Vector3().fromArray(rig.at, index * 3).applyQuaternion(object.quaternion).add(object.position);
  let last = joints.map(place);
  let most = 0;
  ragdolls.drop(person.entity, { velocity: { x: 0, y: 0, z: i % 2 ? 2 : -2 }, impulse: { x: 60, y: 0, z: 40 }, point: { x: 0, y: 1.3, z: 0 } });
  street.run(8, () => {
    const now = joints.map(place);
    // Limp arms fly as they like.
    if (!person.held || !person.animator.limp) now.forEach((at, k) => { most = Math.max(most, at.distanceTo(last[k] ?? at)); });
    last = now;
  });
  // Metres in one frame.
  expect(most).toBeLessThan(0.3);
  expect(person.held).toBe(false);
  expect(person.position.y).toBeCloseTo(0, 1);
});

test('someone who is pushed lightly takes a few steps', () => {
  const person = street.person(0, 0);
  expect(ragdolls.stumble(person.entity, { x: 3, y: 0, z: 0 })).toBe(true);
  street.run(1.2);
  expect(person.held).toBe(false);
  expect(person.position.x).toBeGreaterThan(0.8);
});

test('someone limp does not sink into a slope', () => {
  street.box([10, 0.5, 10], [100, 2, 0], { tilt: 0.45 });
  const person = street.person(100, 0, { y: 2.6 });
  ragdolls.drop(person.entity, { stays: true });
  street.run(6, () => {
    street.world.physics.forEachRigidBody((body) => {
      if ((body.userData as { limp?: boolean } | undefined)?.limp) expect(body.worldCom().y).toBeGreaterThan(0);
    });
  });
});
