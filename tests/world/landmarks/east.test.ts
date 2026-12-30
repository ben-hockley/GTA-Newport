/** Spytty and the steelworks, as drivers and walkers feel them. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import type { DistrictFiles } from '../../../tools/districts/files.ts';
import { addLandmark, buildSite, inWorld, placeOf, walkAll } from './site.ts';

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
  towards(point: Vector3, speed: number, throttle = 0.6): void {
    const { car } = this;
    this.#forward.set(0, 0, -1).applyQuaternion(car.rotation);
    this.#aim.copy(point).sub(car.position);
    const angle = Math.atan2(this.#forward.x * this.#aim.z - this.#forward.z * this.#aim.x, this.#forward.x * this.#aim.x + this.#forward.z * this.#aim.z);
    this.step({ throttle: car.speed < speed ? throttle : 0, brake: car.speed > speed + 1.5 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, angle * 2)) });
  }

  end(): void {
    this.#fleet.remove(this.car.entity);
  }
}

/** Every landmark with something solid in the way of traffic, and where. A lorry is 3.5 m high and drives over a kerb. */
async function inLanes({ landmarks, inTraffic, ground }: DistrictFiles): Promise<string[]> {
  const found: string[] = [];
  const [low, high] = [0.35, 3.5];
  const box = new RAPIER.Cuboid(0.5, (high - low) / 2, 0.5);
  for (const place of landmarks) {
    const alone = await createPhysicsWorld();
    await addLandmark(alone, place);
    alone.step();
    const points: Vector3[] = [];
    alone.forEachCollider((collider) => {
      const corners = collider.vertices();
      for (let i = 0; i < corners.length; i += 3) points.push(new Vector3(corners[i], corners[i + 1], corners[i + 2]));
    });
    const [xs, zs] = [points.map(({ x }) => x), points.map(({ z }) => z)];
    const hit: string[] = [];
    for (let x = Math.floor(Math.min(...xs)) + 0.5; x < Math.max(...xs) + 1; x++) {
      for (let z = Math.floor(Math.min(...zs)) + 0.5; z < Math.max(...zs) + 1; z++) {
        if (!inTraffic(x, z)) continue;
        const middle = { x, y: ground.heightAt(x, z) + (low + high) / 2, z };
        if (alone.intersectionWithShape(middle, { x: 0, y: 0, z: 0, w: 1 }, box)) hit.push(`${String(x)}, ${String(z)}`);
      }
    }
    alone.free();
    if (hit.length > 0) found.push(`${place.model} stands in a lane at ${hit[0] ?? ''} and ${String(hit.length - 1)} more places`);
  }
  return found;
}

describe('Spytty', () => {
  let physics: PhysicsWorld;
  let district: DistrictFiles;
  beforeAll(async () => { ({ physics, district } = await buildSite('spytty')); }, 180_000);

  test('nothing solid stands in the way of traffic', async () => {
    expect(await inLanes(district)).toEqual([]);
  }, 60_000);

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

describe('the steelworks', () => {
  let physics: PhysicsWorld;
  let district: DistrictFiles;
  beforeAll(async () => { ({ physics, district } = await buildSite('steelworks')); }, 180_000);

  test('nothing solid stands in the way of traffic', async () => {
    expect(await inLanes(district)).toEqual([]);
  }, 60_000);

  test.each([['hatchback', 60], ['sports', 60], ['van', 60]])('a %s jumps from the conveyor over Queen\'s Way on to the slag', (model, speed) => {
    const place = placeOf(district, 'east/jump');
    const drive = new Drive(physics, inWorld(place, 0, 0.3, 82), Math.PI, model);
    const { car } = drive;
    const aim = new Vector3();
    let [highest, off, low] = [0, 0, Infinity];
    let [time, fastest] = [0, 0];
    for (; car.position.z < 790 && time < 40; time += STEP) {
      // In the air a driver holds the nose along the way it flies: the throttle tips it down and the brake lifts it.
      if (car.position.z > place.at[2] + 81 && car.wheels.every(({ grounded }) => !grounded)) {
        const nose = Math.asin(aim.set(0, 0, -1).applyQuaternion(car.rotation).y);
        const tip = Math.max(-1, Math.min(1, 4 * (nose - Math.atan2(car.velocity.y * 0.7, Math.hypot(car.velocity.x, car.velocity.z)))));
        drive.step({ throttle: Math.max(0, tip), brake: Math.max(0, -tip), steer: 0 });
      } else drive.towards(aim.set(place.at[0], 0, car.position.z + 25), car.position.z > place.at[2] + 81 ? 12 : speed, 1);
      if (car.position.z < place.at[2] + 82) fastest = car.speed;
      highest = Math.max(highest, car.position.y - place.at[1]);
      off = Math.max(off, Math.abs(car.position.x - place.at[0]));
      if (car.position.z > 683 && car.position.z < 704) low = Math.min(low, car.position.y - place.at[1]);
    }
    const upright = new Vector3(0, 1, 0).applyQuaternion(car.rotation).y;
    const landed = car.position.z;
    console.log(model, { time, fastest, highest, off, low, landed, upright });
    drive.end();
    expect(landed).toBeGreaterThan(789);
    expect(highest).toBeGreaterThan(8);
    // Over the lorries, not through them.
    expect(low).toBeGreaterThan(5);
    expect(off).toBeLessThan(5);
    expect(upright).toBeGreaterThan(0.9);
  }, 120_000);

  test('a lorry drives through the whole strip mill', () => {
    const place = placeOf(district, 'east/mill');
    const drive = new Drive(physics, inWorld(place, -172, 0.3, -21), Math.PI, 'box-lorry');
    const { car } = drive;
    const aim = new Vector3();
    let time = 0;
    for (; car.position.z < place.at[2] + 156 && time < 60; time += STEP) drive.towards(aim.set(place.at[0] + 21, 0, car.position.z + 14), 11);
    const [x, z] = [car.position.x, car.position.z];
    drive.end();
    expect(z).toBeGreaterThan(place.at[2] + 155);
    expect(Math.abs(x - place.at[0] - 21)).toBeLessThan(2);
  }, 120_000);

  test('the stairs lead up the blast furnace, and down again', () => {
    const place = placeOf(district, 'east/furnace');
    const [x, , z] = place.at;
    const { reached, stuck } = walkAll(physics, inWorld(place, 22, 0.2, 14), [x - 15, z - 16, x + 24, z + 20]);
    for (const floor of [13, 25, 37, 49]) expect(reached.some((at) => Math.abs(at.y - place.at[1] - floor) < 0.4 && Math.hypot(at.x - x, at.z - z) < 15), `${String(floor)} m`).toBe(true);
    expect(stuck.map((at) => at.toArray().map(Math.round))).toEqual([]);
  }, 120_000);

  test('the stairs lead on to the roofs of the mill, and down again', () => {
    const place = placeOf(district, 'east/mill');
    const start = inWorld(place, 92, 0.2, 40);
    const { reached, stuck } = walkAll(physics, start, [start.x - 12, start.z - 26, start.x + 82, start.z + 36]);
    const highest = Math.max(...reached.map(({ y }) => y - place.at[1]));
    expect(highest).toBeGreaterThan(20);
    expect(stuck.map((at) => at.toArray().map(Math.round))).toEqual([]);
  }, 120_000);
});

describe('on foot at Spytty', () => {
  let physics: PhysicsWorld;
  let district: DistrictFiles;
  beforeAll(async () => { ({ physics, district } = await buildSite('spytty')); }, 180_000);

  test('one can walk into the Velodrome, on to its track, and out', () => {
    const place = placeOf(district, 'east/velodrome');
    const [x, , z] = place.at;
    const { reached, stuck } = walkAll(physics, inWorld(place, -15, 0.2, 60), [x - 62, z - 66, x + 62, z + 61.5]);
    expect(reached.some((at) => Math.abs(at.x - x) < 5 && Math.abs(at.z - z + 13.2) < 5)).toBe(true);
    expect(stuck.map((at) => at.toArray().map(Math.round))).toEqual([]);
  }, 120_000);

  test('one can cross the A48 by the footbridge', () => {
    const place = placeOf(district, 'east/retail-bridge');
    const [x, , z] = place.at;
    const { reached, stuck } = walkAll(physics, inWorld(place, -17, 0.2, 14), [x - 24, z - 24, x + 24, z + 24]);
    const deck = reached.filter((at) => at.y - place.at[1] > 5.8).map((at) => (at.x - x) * inWorld(place, 1, 0, 0).sub(new Vector3(...place.at)).x + (at.z - z) * inWorld(place, 1, 0, 0).sub(new Vector3(...place.at)).z);
    expect(Math.min(...deck)).toBeLessThan(-14);
    expect(Math.max(...deck)).toBeGreaterThan(14);
    expect(stuck.map((at) => at.toArray().map(Math.round))).toEqual([]);
  }, 120_000);

  test('the stands of the stadium can be climbed and left', () => {
    const place = placeOf(district, 'east/athletics-ground');
    const [x, , z] = place.at;
    const { reached, stuck } = walkAll(physics, new Vector3(676.5, -0.9, z + 5), [x - 70, z - 50, x + 62, z + 50]);
    expect(Math.max(...reached.map(({ y }) => y - place.at[1]))).toBeGreaterThan(3);
    expect(stuck.map((at) => at.toArray().map(Math.round))).toEqual([]);
  }, 120_000);
});
