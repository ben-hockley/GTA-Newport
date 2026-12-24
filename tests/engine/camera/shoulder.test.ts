import RAPIER from '@dimforge/rapier3d-compat';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { isThin, type ShoulderSubject, ShoulderView } from '../../../src/engine/camera/shoulder.ts';
import type { InputState } from '../../../src/engine/contracts.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { settings } from '../../../src/engine/settings.ts';
import { PIECES } from '../../../src/dev/gym/course.ts';
import { DT, enterGym, still } from '../../characters/player/gym.ts';

const STATIC = queryGroups('static');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

/** A mouse that the test moves, and a player in the gym with a camera behind them. */
async function follow(x: number, y: number, z: number) {
  const gym = await enterGym(x, y, z);
  const { motor, physics } = gym;
  const mouse = { x: 0, y: 0, back: false };
  const input: InputState = {
    held: (action) => action === 'lookBack' && mouse.back,
    pressed: () => false,
    released: () => false,
    axis: (axis) => (axis === 'lookX' ? mouse.x : axis === 'lookY' ? mouse.y : 0),
  };
  const view = new ShoulderView(physics, input, settings);
  const subject: ShoulderSubject = { feet: new Vector3(), shoulders: 1.5, heading: 0, speed: 0, sprint: 0, body: motor.body.rigid };
  view.subject = subject;
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 100);
  const look = (): void => {
    subject.feet.copy(motor.body.position);
    subject.shoulders = motor.crouched ? 0.95 : Math.max(1.5, motor.depth + 0.3);
    subject.heading = motor.heading;
    subject.speed = Math.hypot(motor.velocity.x, motor.velocity.z);
    subject.sprint = motor.sprinting;
    view.update(camera, DT);
    camera.updateMatrixWorld();
  };
  look();
  return { ...gym, view, camera, mouse, look };
}

test('stands behind the right shoulder and turns with the mouse', async () => {
  const { camera, look, mouse, position, view } = await follow(0, 0, 14);
  for (let i = 0; i < 60; i++) look();
  expect(camera.position.z - position.z).toBeGreaterThan(2.4);
  expect(camera.position.x - position.x).toBeCloseTo(0.48, 1);
  mouse.x = Math.PI / 2 / 30;
  for (let i = 0; i < 30; i++) look();
  mouse.x = 0;
  look();
  expect(view.yaw).toBeCloseTo(-Math.PI / 2);
  // To the right is east, so the camera is in the west.
  expect(camera.position.x - position.x).toBeLessThan(-2.4);
  mouse.back = true;
  for (let i = 0; i < 60; i++) look();
  expect(camera.position.x - position.x).toBeGreaterThan(2.4);
});

test('sprinting widens the view', async () => {
  const { camera, look, run } = await follow(0, 0, 30);
  run(4, { z: -1, sprint: true }, () => {
    look();
    return undefined;
  });
  expect(camera.fov).toBeLessThan(75);
  expect(camera.fov).toBeGreaterThan(66);
});

test('the camera never enters a wall, wherever the player goes and looks', async () => {
  const { camera, look, mouse, motor, physics, position } = await follow(0, 0, 14);
  let state = 5;
  const random = (): number => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const intent = still();
  const lens = new RAPIER.Ball(0.18);
  const corner = new Vector3();
  const isThick = (collider: RAPIER.Collider): boolean => !isThin(collider);
  let hold = 0;
  let closest = Infinity;
  let [inside, corners, behind] = [0, 0, 0];
  const line = new Vector3();
  for (let i = 0; i < 36_000; i++) {
    if (i % 300 === 0) {
      for (;;) {
        const { corners: spots } = PIECES[Math.floor(random() * PIECES.length)] ?? { corners: [] };
        const spot = spots[Math.floor(random() * spots.length)];
        const place = new Vector3((random() - 0.5) * 2, 0.1, (random() - 0.5) * 2).add(spot ?? new Vector3());
        if (place.y < 0 || Math.max(Math.abs(place.x), Math.abs(place.z)) > 31.5 || !motor.body.fits(place)) continue;
        motor.place(place);
        break;
      }
    }
    if (--hold <= 0) {
      hold = 5 + Math.floor(random() * 80);
      const angle = random() * Math.PI * 2;
      Object.assign(intent, { x: Math.sin(angle), z: Math.cos(angle), ahead: 1, sprint: random() < 0.5 });
      mouse.x = random() < 0.4 ? 0 : (random() - 0.5) * 0.25;
      mouse.y = (random() - 0.5) * 0.06;
      mouse.back = random() < 0.1;
    }
    intent.jump = random() < 0.02;
    intent.crouch = random() < 0.004;
    motor.step(DT, intent);
    physics.step();
    look();
    if (physics.intersectionWithShape(camera.position, UPRIGHT, lens, undefined, STATIC, undefined, undefined, isThick)) inside++;
    // The corners of the picture, where the near plane would cut into a wall first.
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      corner.set(x, y, -1).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
      physics.intersectionsWithPoint(corner, () => {
        corners++;
        return false;
      }, undefined, STATIC, undefined, undefined, isThick);
    }
    // Nor may it be on the other side of one.
    if (motor.mode !== 'script') {
      line.copy(position).y += motor.crouched ? 0.95 : 1.5;
      const away = line.distanceTo(camera.position);
      closest = Math.min(closest, away);
      if (away > 5.5) behind++;
    }
  }
  expect({ inside, corners, behind }).toEqual({ inside: 0, corners: 0, behind: 0 });
}, 60_000);

test('a wall behind the player brings the camera in at once and lets it out slowly', async () => {
  const { camera, look, position, run } = await follow(0, 0, 14);
  run(1.5, {}, () => {
    look();
    return undefined;
  });
  const free = camera.position.distanceTo(position);
  const near = await follow(0, 0, 31.4);
  near.look();
  expect(near.camera.position.z).toBeLessThan(31.75);
  expect(near.camera.position.distanceTo(near.position)).toBeLessThan(free);
  // Walking away from the wall.
  let before = near.camera.position.z - near.position.z;
  near.run(3, { z: -1 }, () => {
    near.look();
    const now = near.camera.position.z - near.position.z;
    expect(now - before).toBeLessThan(0.12);
    before = now;
    return undefined;
  });
  expect(before).toBeGreaterThan(2.4);
});
