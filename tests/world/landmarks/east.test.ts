/** Spytty and the steelworks, as drivers and walkers feel them. */
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { buildSite, inWorld, placeOf } from './site.ts';

const STEP = 1 / 60;

/** A car among solid things, with a driver who follows points. */
class Drive {
  readonly car: RoadVehicle;
  readonly #fleet: Fleet;
  readonly #physics: PhysicsWorld;
  readonly #aim = new Vector3();
  readonly #forward = new Vector3();

  constructor(physics: PhysicsWorld, at: Vector3, heading: number, model = 'hatchback') {
    let last = 0;
    this.#physics = physics;
    this.#fleet = new Fleet({ physics, createEntity: () => ++last as EntityId, destroyEntity: () => undefined, attach: () => undefined });
    this.car = this.#fleet.spawn(model, at, heading);
  }

  step(controls: { throttle: number; brake: number; steer: number }): void {
    this.car.setControls({ ...controls, handbrake: false });
    this.#fleet.step(STEP);
    this.#physics.step();
    this.#fleet.settle();
  }

  /** One step towards a point at about a speed. */
  towards(point: Vector3, speed: number): void {
    const { car } = this;
    this.#forward.set(0, 0, -1).applyQuaternion(car.rotation);
    this.#aim.copy(point).sub(car.position);
    const angle = Math.atan2(this.#forward.x * this.#aim.z - this.#forward.z * this.#aim.x, this.#forward.x * this.#aim.x + this.#forward.z * this.#aim.z);
    this.step({ throttle: car.speed < speed ? 0.6 : 0, brake: car.speed > speed + 1.5 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, angle * 2)) });
  }

  end(): void {
    this.#fleet.remove(this.car.entity);
  }
}

describe('Spytty', () => {
  let physics: PhysicsWorld;
  let district: DistrictFiles;
  beforeAll(async () => { ({ physics, district } = await buildSite('spytty')); }, 180_000);

  /** Half a straight, the radius of the bends and the middle of the track, as in `velodrome.py`. */
  const [half, radius, middle] = [23.25, 25, -13.2];
  const round = 4 * half + 2 * Math.PI * radius;

  /** Metres along the inner edge, anticlockwise from the middle of the front straight, and metres out from it. */
  function onTrack(x: number, z: number): [along: number, out: number] {
    const dz = z - middle;
    if (Math.abs(x) <= half) return [dz > 0 ? x + half : 2 * half + Math.PI * radius + half - x, Math.abs(dz) - radius];
    const right = x > 0;
    const angle = right ? Math.atan2(x - half, dz) : Math.atan2(-x - half, -dz);
    return [(right ? 2 * half : 4 * half + Math.PI * radius) + angle * radius, Math.hypot(Math.abs(x) - half, dz) - radius];
  }

  function trackPoint(along: number, out: number): [x: number, z: number] {
    const s = ((along % round) + round) % round;
    const r = radius + out;
    if (s < 2 * half) return [s - half, middle + r];
    const bend = Math.PI * radius;
    if (s < 2 * half + bend) return [half + r * Math.sin((s - 2 * half) / radius), middle + r * Math.cos((s - 2 * half) / radius)];
    if (s < 4 * half + bend) return [half - (s - 2 * half - bend), middle - r];
    const a = (s - 4 * half - bend) / radius;
    return [-half - r * Math.sin(a), middle - r * Math.cos(a)];
  }

  test.each([['hatchback', 13.5], ['sports', 19], ['van', 12.5], ['hatchback', 6]])('a %s drives into the Velodrome and laps the track at %s m/s', (model, speed) => {
    const place = placeOf(district, 'east/velodrome');
    const start = inWorld(place, -15, 0.1, 60);
    const drive = new Drive(physics, start, 0, model);
    const point = new Vector3();
    const { car } = drive;
    const inside = (): [number, number] => [car.position.x - place.at[0], car.position.z - place.at[2]];
    // Up the passage and on to the boards.
    for (let i = 0; i < 60 * 20 && inside()[1] > 19; i++) drive.towards(inWorld(place, -15, 0, inside()[1] - 8), 6);
    expect(inside()[1]).toBeLessThan(19.1);
    let [gone, last, highest, slowest, off] = [0, onTrack(...inside())[0], 0, Infinity, 0];
    let time = 0;
    for (; gone < 2.5 * round && time < 200; time += STEP) {
      const [x, z] = inside();
      const [along, out] = onTrack(x, z);
      let on = along - last;
      if (on < -round / 2) on += round;
      if (on > round / 2) on -= round;
      gone += on;
      last = along;
      const ahead = along + 4 + car.speed * 0.4;
      const [ax, az] = trackPoint(ahead, 5.6);
      drive.towards(inWorld(place, ax, point.y, az), gone < 30 ? Math.min(speed, 9) : speed);
      if (gone > 60) {
        highest = Math.max(highest, car.position.y - place.at[1]);
        slowest = Math.min(slowest, car.speed);
        off = Math.max(off, Math.abs(out - 4));
      }
    }
    console.log(model, speed, { gone, time, highest, slowest, off });
    drive.end();
    expect(gone).toBeGreaterThan(2.5 * round);
    // High on the banking, and never down on the floor or against the fence.
    expect(highest).toBeGreaterThan(1.8);
    expect(slowest).toBeGreaterThan(speed * 0.6);
    expect(off).toBeLessThan(3.6);
  }, 120_000);
});
