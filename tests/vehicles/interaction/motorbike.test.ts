import { Object3D, Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it } from 'vitest';
import type { Vehicle } from '../../../src/engine/vehicles.ts';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { Posture } from '../../../src/vehicles/interaction/posture.ts';
import { LOOKS } from '../../../src/vehicles/visual/catalogue.ts';
import { Doors } from './scene.ts';

const F = 'KeyF';
let scene: Doors | undefined;
afterEach(() => {
  scene?.dispose();
  scene = undefined;
  ragdolls.provide(undefined);
});

async function ride(x = 1.6): Promise<{ own: Doors; bike: Vehicle }> {
  const own = (scene = await Doors.create());
  const bike = own.fleet.spawn('motorbike', { x: 0, y: 0, z: 0 }, 0);
  own.stand(x, 0.5, Math.PI / 2);
  own.run(0.5);
  own.tap(F);
  expect(own.run(10, () => own.boarding.stage === 'drive')).toBe(true);
  return { own, bike };
}
const local = (own: Doors, body: Object3D, bone: string): Vector3 => own.walker.at(bone).sub(body.position).applyQuaternion(body.quaternion.clone().invert());

describe('on the motorbike', () => {
  it.each([1.6, -1.6])('gets on from either side, starting at %d m', async (x) => {
    const { own, bike } = await ride(x);
    expect(bike.occupants[0]).toBe(own.world.player);
    own.run(1);
    own.tap(F);
    expect(own.run(6, () => own.boarding.stage === 'foot')).toBe(true);
    expect(bike.occupants[0]).toBeNull();
    expect(bike.fallen).toBe(false);
  });

  it('sits with a leg on each side and both fists on the bars, whichever way they steer', async () => {
    const { own, bike } = await ride();
    const [posture, body] = [new Posture(), new Object3D()];
    let worst = 0;
    let [low, high] = [0, 0];
    for (let i = 0; i < 480; i++) {
      own.press('KeyW', i % 240 < 150);
      own.press('KeyA', i % 160 < 60);
      own.press('KeyD', i % 160 >= 80 && i % 160 < 140);
      own.step();
      bike.applyBody(body, 1);
      posture.sit(own.actor, bike, body, 0, 1 / 60);
      own.walker.animator.update(1 / 60);
      [low, high] = [Math.min(low, bike.lean), Math.max(high, bike.lean)];
      if (i < 60) continue;
      const { at, tilt } = LOOKS.motorbike.steering;
      const lean = (tilt * Math.PI) / 180;
      const axis = new Vector3(0, Math.sin(lean), Math.cos(lean));
      for (const [side, name] of [[-1, 'LeftHand'], [1, 'RightHand']] as const) {
        const { x, y, z } = LOOKS.motorbike.bars ?? { x: 0, y: 0, z: 0 };
        const pivot = new Vector3().copy(at);
        const grip = new Vector3(side * x, y, z).sub(pivot).applyAxisAngle(axis, -(bike.wheels[0]?.steer ?? 0)).add(pivot);
        // From the wrist to the middle of the fist.
        worst = Math.max(worst, Math.abs(local(own, body, name).distanceTo(grip) - 0.102));
      }
      expect(local(own, body, 'LeftFoot').x).toBeLessThan(-0.14);
      expect(local(own, body, 'RightFoot').x).toBeGreaterThan(0.14);
    }
    expect(worst).toBeLessThan(0.03);
    // They lean with it, to both sides.
    expect(low).toBeLessThan(-0.15);
    expect(high).toBeGreaterThan(0.15);
  });

  it('holds on to the bars at any distance from the camera', async () => {
    const { own, bike } = await ride();
    const [posture, body] = [new Posture(), new Object3D()];
    own.walker.animator.detail = 2;
    for (let i = 0; i < 60; i++) {
      own.step();
      bike.applyBody(body, 1);
      posture.sit(own.actor, bike, body, 0, 1 / 60);
      own.walker.animator.update(1 / 60);
    }
    const { x, y, z } = LOOKS.motorbike.bars ?? { x: 0, y: 0, z: 0 };
    expect(local(own, body, 'RightHand').distanceTo(new Vector3(x, y, z))).toBeLessThan(0.13);
  });

  it('is thrown off with the speed they had, and can pick the bike up and ride on', async () => {
    const { own, bike } = await ride();
    const dropped: Vector3[] = [];
    ragdolls.provide({
      drop: (_, { velocity }) => { dropped.push(new Vector3().copy(velocity as Vector3)); return false; },
      stumble: () => false, limp: () => false, wet: () => false, release: () => undefined,
    });
    own.press('KeyW');
    own.run(2);
    own.press('KeyW', false);
    const { velocity } = bike;
    const speed = Math.hypot(velocity.x, velocity.z);
    expect(speed).toBeGreaterThan(8);
    bike.topple(1);
    expect(own.boarding.thrown(bike, velocity)).toBe(true);
    expect(own.boarding.stage).toBe('foot');
    expect(bike.occupants[0]).toBeNull();
    expect(dropped[0]?.z).toBeCloseTo(velocity.z, 1);
    expect(dropped[0]?.y).toBeGreaterThan(1);
    own.run(6);
    expect(bike.fallen).toBe(true);
    const { x, z } = bike.position;
    own.stand(x + 2, z, Math.PI / 2);
    own.run(0.5);
    own.tap(F);
    const stages = new Set<string>();
    expect(own.run(12, () => (stages.add(own.boarding.stage), own.boarding.stage === 'drive'))).toBe(true);
    expect(stages.has('lift')).toBe(true);
    expect(bike.fallen).toBe(false);
  });

  it('falls over when its rider jumps off at speed', async () => {
    const { own, bike } = await ride();
    own.press('KeyW');
    own.run(3);
    own.press('KeyW', false);
    own.tap(F);
    expect(own.boarding.stage).toBe('foot');
    expect(bike.fallen).toBe(true);
  });
});
