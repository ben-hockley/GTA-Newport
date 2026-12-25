import { Object3D, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { controls, KMH, lean, ProvingGround } from './proving-ground.ts';

const ORIGIN = { x: 0, y: 0, z: 0 };
const RIDER = 1 as EntityId;
const DEGREES = 180 / Math.PI;

async function riding(speed: number): Promise<{ ground: ProvingGround; bike: RoadVehicle; seconds: number }> {
  const ground = await ProvingGround.create();
  const bike = ground.fleet.spawn('motorbike', ORIGIN, 0);
  bike.occupants[0] = RIDER;
  bike.setControls(controls({ throttle: 1 }));
  let seconds = 0;
  ground.run(30, () => ++seconds > 0 && bike.speed < speed);
  return { ground, bike, seconds: seconds / 60 };
}
/** Where its top is drawn, to the right of its tyres, in metres. */
function top(bike: RoadVehicle): number {
  const object = new Object3D();
  bike.applyBody(object, 1);
  const right = new Vector3(1, 0, 0).applyQuaternion(bike.rotation);
  return new Vector3(0, 1, 0).applyQuaternion(object.quaternion).dot(right);
}

describe('the motorbike', () => {
  it('rests on its stand and goes to sleep, on a hill too', async () => {
    for (const slope of [0, 12]) {
      const ground = await ProvingGround.create('asphalt', slope / DEGREES);
      const bike = ground.fleet.spawn('motorbike', ORIGIN, 0.8);
      ground.run(2);
      const from = new Vector3().copy(bike.position);
      ground.run(6);
      expect(from.distanceTo(bike.position)).toBeLessThan(0.02);
      expect(bike.lean * DEGREES).toBeCloseTo(bike.handling.bike?.stand ?? 0, 0);
      if (slope === 0) expect(bike.body.isSleeping()).toBe(true);
    }
  });

  it('is quicker than any car', async () => {
    const { bike, seconds } = await riding(100 * KMH);
    expect(seconds).toBeLessThan(6);
    expect(seconds).toBeGreaterThan(2.5);
    expect(Math.abs(bike.position.x)).toBeLessThan(0.3);
    expect(lean(bike)).toBeLessThan(5);
  });

  it('leans into bends, and further the faster it goes', async () => {
    let last = 0;
    for (const speed of [15, 25, 40]) {
      const { ground, bike } = await riding(speed * KMH);
      bike.setControls(controls({ throttle: 0.2, steer: 0.3 }));
      ground.run(1.2);
      expect(top(bike)).toBeGreaterThan(last + 0.05);
      last = top(bike);
      bike.setControls(controls({ throttle: 0.2, steer: -0.3 }));
      ground.run(1.5);
      expect(top(bike)).toBeLessThan(-0.05);
    }
  });

  it('never tips over from riding, steering and braking', async () => {
    for (const speed of [40, 80, 130]) for (const period of [Infinity, 2.4, 1.2, 0.8]) {
      const { ground, bike } = await riding(speed * KMH);
      let [worst, most] = [0, 0];
      ground.run(8, (time) => {
        const steer = period === Infinity || time % period < period / 2 ? 1 : -1;
        bike.setControls(controls({ throttle: time < 5 ? 0.6 : 0, brake: time < 5 ? 0 : 1, steer }));
        worst = Math.max(worst, lean(bike));
        most = Math.max(most, Math.abs(bike.lean) * DEGREES);
        return undefined;
      });
      expect(worst, `${String(speed)} km/h, ${String(period)} s`).toBeLessThan(14);
      expect(most).toBeLessThan(45);
    }
  });

  it('stops from 100 km/h in a straight line, on both wheels', async () => {
    const { ground, bike } = await riding(100 * KMH);
    const from = bike.position.z;
    bike.setControls(controls({ brake: 1 }));
    let air = 0;
    ground.run(8, () => {
      if (bike.wheels.filter(({ grounded }) => grounded).length < 3) air++;
      return bike.speed > 0.5;
    });
    expect(from - bike.position.z).toBeLessThan(55);
    expect(from - bike.position.z).toBeGreaterThan(30);
    expect(air).toBeLessThan(5);
  });

  it('falls on its side, slides, lies still and can be picked up', async () => {
    const { ground, bike } = await riding(60 * KMH);
    bike.occupants[0] = null;
    bike.topple(-1);
    const from = bike.position.z;
    ground.run(1);
    expect(bike.fallen).toBe(true);
    expect(top(bike)).toBeGreaterThan(0.95);
    ground.run(6);
    expect(Math.abs(bike.speed)).toBeLessThan(0.1);
    // Further than with its brakes, and not for ever.
    expect(from - bike.position.z).toBeGreaterThan(14);
    expect(from - bike.position.z).toBeLessThan(50);
    // The throttle does nothing for it.
    bike.setControls(controls({ throttle: 1 }));
    ground.run(1);
    expect(Math.abs(bike.speed)).toBeLessThan(0.1);
    bike.setControls(controls({}));
    bike.raise();
    ground.run(3);
    expect(bike.fallen).toBe(false);
    expect(bike.lean * DEGREES).toBeCloseTo(bike.handling.bike?.stand ?? 0, 0);
    expect(Math.abs(bike.position.y)).toBeLessThan(0.02);
  });

  it('leans while it only follows its line', async () => {
    const ground = await ProvingGround.create();
    const bike = ground.fleet.spawn('motorbike', { x: 20, y: 0, z: 0 }, 0);
    bike.occupants[0] = RIDER;
    bike.setKinematic(true);
    // To the left round a circle of 20 m, at 10 m/s.
    for (let i = 0; i < 120; i++) {
      const angle = (i * 10) / 60 / 20;
      bike.follow({ x: Math.cos(angle) * 20, y: 0, z: -Math.sin(angle) * 20 }, { x: -Math.sin(angle), y: 0, z: -Math.cos(angle) });
      ground.run(1 / 60);
    }
    expect(bike.lean * DEGREES).toBeGreaterThan(20);
    expect(bike.lean * DEGREES).toBeLessThan(34);
  });
});
