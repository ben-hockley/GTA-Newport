import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { controls, lean, ProvingGround } from './proving-ground.ts';

const ORIGIN = { x: 0, y: 0, z: 0 };

function trailerOf(ground: ProvingGround, lorry: RoadVehicle): RoadVehicle {
  const trailer = lorry.trailer && ground.fleet.of(lorry.trailer.entity);
  if (!trailer) throw new Error('it has no trailer');
  return trailer;
}
const at = (car: RoadVehicle, z: number): Vector3 => new Vector3(0, 1.2, z).applyQuaternion(car.rotation).add(car.position);
/** How far the two halves of the coupling are apart, in metres. */
const gap = (lorry: RoadVehicle, trailer: RoadVehicle): number => at(lorry, lorry.handling.hitch?.z ?? 0).distanceTo(at(trailer, trailer.handling.hitch?.z ?? 0));
/** Degrees between the two halves. */
function fold(lorry: RoadVehicle, trailer: RoadVehicle): number {
  const [a, b] = [lorry, trailer].map((half) => new Vector3(0, 0, -1).applyQuaternion(half.rotation).setY(0));
  return a && b ? (a.angleTo(b) * 180) / Math.PI : 0;
}

describe('the articulated lorry', () => {
  it('comes and goes with its trailer, straight behind it on the ground', async () => {
    const ground = await ProvingGround.create();
    const lorry = ground.fleet.spawn('articulated-lorry', ORIGIN, 0.7);
    const trailer = trailerOf(ground, lorry);
    expect(trailer.pulledBy).toBe(lorry);
    ground.run(6);
    expect(lean(trailer)).toBeLessThan(0.1);
    expect(gap(lorry, trailer)).toBeLessThan(0.02);
    expect(fold(lorry, trailer)).toBeLessThan(0.5);
    expect(lorry.body.isSleeping() && trailer.body.isSleeping()).toBe(true);
    ground.fleet.remove(trailer.entity);
    expect(ground.fleet.count).toBe(0);
  });

  it('pulls away, bends in the middle and stops in a line', async () => {
    const ground = await ProvingGround.create();
    const lorry = ground.fleet.spawn('articulated-lorry', ORIGIN, 0);
    const trailer = trailerOf(ground, lorry);
    let [apart, folded, leaned] = [0, 0, 0];
    const watch = (): undefined => {
      apart = Math.max(apart, gap(lorry, trailer));
      folded = Math.max(folded, fold(lorry, trailer));
      leaned = Math.max(leaned, lean(trailer));
    };
    lorry.setControls(controls({ throttle: 1 }));
    ground.run(12, watch);
    expect(lorry.speed).toBeGreaterThan(14);
    lorry.setControls(controls({ throttle: 0.2, steer: 1 }));
    ground.run(8, watch);
    expect(folded).toBeGreaterThan(15);
    expect(folded).toBeLessThan(60);
    expect(leaned).toBeGreaterThan(1.5);
    expect(leaned).toBeLessThan(8);
    lorry.setControls(controls());
    ground.run(2, watch);
    lorry.setControls(controls({ brake: 1 }));
    expect(ground.run(8, () => lorry.speed > 0.1)).toBeLessThan(4);
    ground.run(3);
    expect(trailer.body.isSleeping()).toBe(true);
    expect(apart).toBeLessThan(0.02);
  });

  it('survives a jackknife', async () => {
    const ground = await ProvingGround.create();
    const lorry = ground.fleet.spawn('articulated-lorry', ORIGIN, 0);
    const trailer = trailerOf(ground, lorry);
    lorry.setControls(controls({ throttle: 1 }));
    ground.run(14);
    let [apart, folded] = [0, 0];
    lorry.setControls(controls({ steer: 1, handbrake: true }));
    ground.run(10, () => {
      apart = Math.max(apart, gap(lorry, trailer));
      folded = Math.max(folded, fold(lorry, trailer));
      return undefined;
    });
    // The trailer hits the cab before it can go through it.
    expect(folded).toBeLessThan(125);
    expect(apart).toBeLessThan(0.1);
    expect(lean(lorry)).toBeLessThan(5);
    expect(lorry.body.isSleeping()).toBe(true);
    // And backwards, until it folds.
    lorry.setControls(controls({ throttle: -0.6, steer: 0.3 }));
    ground.run(10, () => { apart = Math.max(apart, gap(lorry, trailer)); return undefined; });
    expect(apart).toBeLessThan(0.1);
    expect(lean(lorry)).toBeLessThan(10);
  });

  it('is drawn along a line in traffic, cuts its corners and drives on from there', async () => {
    const slope = 0.05;
    const ground = await ProvingGround.create('asphalt', Math.atan(slope));
    const height = (z: number): number => -z * slope + 0.5 * (Math.hypot(1, slope) - 1);
    const lorry = ground.fleet.spawn('articulated-lorry', { x: 0, y: height(0), z: 0 }, 0);
    const trailer = trailerOf(ground, lorry);
    expect(gap(lorry, trailer)).toBeLessThan(0.1);
    ground.run(1);
    lorry.setKinematic(true);
    expect(trailer.kinematic).toBe(true);
    // Straight on, then round a bend of 14 m to the east.
    let [s, apart, folded, off] = [0, 0, 0, 0];
    const [road, ahead] = [new Vector3(), new Vector3()];
    const radius = 14;
    ground.run(12, () => {
      s += 5 / 60;
      const angle = Math.min(Math.PI / 2, Math.max(0, s - 30) / radius);
      const past = Math.max(0, s - 30 - (radius * Math.PI) / 2);
      const z = -Math.min(s, 30) - radius * Math.sin(angle);
      road.set(radius * (1 - Math.cos(angle)) + past, height(z), z);
      ahead.set(Math.sin(angle), Math.cos(angle) * slope, -Math.cos(angle)).normalize();
      lorry.follow(road, ahead);
      apart = Math.max(apart, gap(lorry, trailer));
      folded = Math.max(folded, fold(lorry, trailer));
      off = Math.max(off, Math.abs(trailer.position.y - height(trailer.position.z)));
      return undefined;
    });
    expect(apart).toBeLessThan(0.12);
    expect(folded).toBeGreaterThan(20);
    expect(folded).toBeLessThan(50);
    expect(off).toBeLessThan(0.12);
    lorry.setKinematic(false);
    expect(trailer.kinematic).toBe(false);
    const before = trailer.position.clone();
    lorry.setControls(controls({ throttle: 0.2 }));
    ground.run(1, () => { apart = Math.max(apart, gap(lorry, trailer)); return undefined; });
    expect(trailer.position.distanceTo(before)).toBeGreaterThan(3);
    expect(apart).toBeLessThan(0.12);
  });
});
