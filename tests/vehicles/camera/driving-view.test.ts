import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it } from 'vitest';
import { DrivingView, MODES } from '../../../src/vehicles/camera/driving-view.ts';
import { DT, Doors } from '../interaction/scene.ts';

let scene: Doors | undefined;
afterEach(() => {
  scene?.dispose();
  scene = undefined;
});

async function drive() {
  const own = await Doors.create();
  scene = own;
  own.stand(30, 0);
  const car = own.fleet.spawn('hatchback', { x: 0, y: 0, z: 0 }, 0);
  const view = new DrivingView(own.world);
  const camera = own.camera;
  camera.position.set(3, 2, 6);
  view.follow(car, { x: 0.9, z: 2.1 });
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < seconds * 60; i++) {
      own.step();
      view.update(camera, DT, 1);
      camera.updateMatrixWorld();
      each?.();
    }
  };
  const ahead = (): Vector3 => new PerspectiveCamera().copy(camera).getWorldDirection(new Vector3());
  return { own, car, view, camera, run, ahead };
}

describe('the driving camera', () => {
  it('goes smoothly from where it was to behind the car', async () => {
    const { camera, run, car } = await drive();
    const last = camera.position.clone();
    let most = 0;
    run(2, () => {
      most = Math.max(most, last.distanceTo(camera.position));
      last.copy(camera.position);
    });
    expect(most).toBeLessThan(0.2);
    expect(camera.position.z).toBeGreaterThan(car.position.z + 4);
    expect(camera.position.y).toBeGreaterThan(1.5);
  });

  it('never goes into a wall', async () => {
    const { own, camera, run } = await drive();
    own.box([5, 3, 0.2], [0, 3, 3.6]);
    own.world.physics.step();
    run(2);
    expect(camera.position.z).toBeLessThan(3.4);
  });

  it('looks back, and widens with speed', async () => {
    const { own, car, camera, run, ahead } = await drive();
    run(2);
    const { fov } = camera;
    expect(ahead().z).toBeLessThan(-0.7);
    own.press('KeyC');
    run(0.1);
    expect(ahead().z).toBeGreaterThan(0.7);
    own.press('KeyC', false);
    run(0.1);
    expect(ahead().z).toBeLessThan(-0.7);
    car.setControls({ throttle: 1, brake: 0, steer: 0, handbrake: false });
    run(7);
    expect(camera.fov).toBeGreaterThan(fov + 4);
  });

  it.each(MODES)('has a good view of the way in every mode: %s', async (mode) => {
    const { car, view, camera, run, ahead } = await drive();
    view.mode = mode;
    car.setControls({ throttle: 1, brake: 0, steer: 0.1, handbrake: false });
    run(3);
    let widest = 0;
    run(5, () => {
      widest = Math.max(widest, camera.fov);
      expect(camera.position.y).toBeGreaterThan(0.4);
      expect(Number.isFinite(camera.quaternion.w)).toBe(true);
      const to = new Vector3().copy(car.position).sub(camera.position);
      // The car is in the picture, or the camera is on it.
      if (to.length() > 2) expect(to.normalize().dot(ahead())).toBeGreaterThan(0.8);
      expect(to.length()).toBeLessThan(62);
    });
    if (mode !== 'cinematic') expect(widest).toBeGreaterThan(55);
  });
});
