import { Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { ViewStackRig } from '../../src/engine/camera-rig.ts';
import type { CameraView } from '../../src/engine/contracts.ts';
import { InterpolatedTransform } from '../../src/engine/interpolation.ts';
import { settings } from '../../src/engine/settings.ts';

const at = (x: number): CameraView => ({
  update: (camera) => {
    camera.position.set(x, 0, 0);
  },
});

test('the last view pushed is active, and removing it brings back the one before', () => {
  const rig = new ViewStackRig(settings);
  const removeFirst = rig.pushView(at(1));
  const removeSecond = rig.pushView(at(2));
  rig.update(0.016, 0);
  expect(rig.camera.position.x).toBe(2);
  removeSecond();
  rig.update(0.016, 0);
  expect(rig.camera.position.x).toBe(1);
  removeFirst();
  rig.update(0.016, 0);
  expect(rig.camera.position.x).toBe(1);
});

test('a new field of view takes effect', () => {
  const rig = new ViewStackRig(settings);
  const before = rig.camera.projectionMatrix.clone();
  rig.pushView({
    update: (camera) => {
      camera.fov = 30;
    },
  });
  rig.update(0.016, 0);
  expect(rig.camera.projectionMatrix.equals(before)).toBe(false);
});

test('shake moves the camera, then leaves it exactly where it was', () => {
  const rig = new ViewStackRig(settings);
  rig.camera.position.set(1, 2, 3);
  const position = new Vector3().copy(rig.camera.position);
  const rotation = new Quaternion().copy(rig.camera.quaternion);

  rig.shake(1, 0.5);
  let furthest = 0;
  for (let i = 0; i < 40; i++) {
    rig.update(1 / 60, 0);
    furthest = Math.max(furthest, rig.camera.position.distanceTo(position));
  }
  expect(furthest).toBeGreaterThan(0.02);
  expect(furthest).toBeLessThan(0.5);
  expect(rig.camera.position.equals(position)).toBe(true);
  expect(rig.camera.quaternion.equals(rotation)).toBe(true);
});

test('drawn objects glide between steps, except after a snap', () => {
  const transform = new InterpolatedTransform();
  const object = new Object3D();
  const still = new Quaternion();
  transform.snap({ x: 10, y: 0, z: 0 }, still);
  transform.apply(object, 0);
  expect(object.position.x).toBe(10);
  transform.record({ x: 12, y: 0, z: 0 }, still);
  transform.apply(object, 0.25);
  expect(object.position.x).toBe(10.5);
  expect(transform.position.x).toBe(12);
});
