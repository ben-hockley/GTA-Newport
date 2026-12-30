/** Kerbs jolt a vehicle, but must not throw it off its line. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { Pilot } from '../../../src/ai/police/pilot.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { createNetwork, Town } from '../../ai/traffic/town.ts';
import { controls, KMH, lean, ProvingGround } from './proving-ground.ts';

const MODELS = ['supermini', 'saloon', 'sports', 'van', 'bus', 'motorbike', 'hatchback', 'police-car', 'articulated-lorry'] as const;
const DEGREES = 180 / Math.PI;
/** As in the streets: the height of a kerb, and how far its face leans back. */
const [HEIGHT, LEAN] = [0.12, 0.042];
/** The face is so narrow that a wheel often steps over it, so each case starts at this many places within one step. */
const PLACES = 6;

/** A raised pavement with kerbs all around: its middle, half its width and length, and how far it is turned to the left. */
function pavement({ physics }: { physics: RAPIER.World }, x: number, z: number, halfWidth: number, halfLength: number, turned = 0, y = 0): void {
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(turned / 2), z: 0, w: Math.cos(turned / 2) }));
  body.userData = { surface: 'paving' };
  const corners = [[0, 0], [HEIGHT, LEAN]].flatMap(([up = 0, inset = 0]) =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([sx = 0, sz = 0]) => [sx * (halfWidth - inset), up, sz * (halfLength - inset)]));
  const shape = RAPIER.ColliderDesc.convexHull(Float32Array.from(corners));
  if (!shape) throw new Error('The pavement has no volume');
  physics.createCollider(shape.setCollisionGroups(collisionGroups('static')), body);
}

const SHALLOW = 12 / DEGREES;
/** Each puts a kerb about 20 m ahead of a vehicle that drives north along x = 0. */
const KERBS = {
  'head-on': (ground, z) => { pavement(ground, 0, z - 50, 40, 30); },
  'at a shallow angle': (ground, z) => { pavement(ground, Math.cos(SHALLOW) * 20, z - 20 - Math.sin(SHALLOW) * 20, 20, 60, SHALLOW); },
  'with two wheels only': (ground, z) => { pavement(ground, 20.02, z - 50, 20, 30); },
} satisfies Record<string, (ground: ProvingGround, z: number) => void>;

interface Ride { turned: number; lean: number; load: number }

/** Drives hands off for some seconds. Returns the furthest it turned and leaned, and the most load on a wheel, relative to that at rest. */
function coast(ground: ProvingGround, car: RoadVehicle, seconds: number): Ride {
  car.setControls(controls());
  const ride = { turned: 0, lean: 0, load: 0 };
  const forward = new Vector3();
  ground.run(seconds, () => {
    forward.set(0, 0, -1).applyQuaternion(car.rotation);
    ride.turned = Math.max(ride.turned, Math.abs(Math.atan2(forward.x, -forward.z)) * DEGREES);
    ride.lean = Math.max(ride.lean, lean(car));
    for (const wheel of car.wheels) ride.load = Math.max(ride.load, wheel.load / wheel.restLoad);
    return undefined;
  });
  return ride;
}

describe.each(MODELS)('the %s over a kerb', (model) => {
  it.each(Object.keys(KERBS) as (keyof typeof KERBS)[])('stays on its line %s, hands off', async (kerb) => {
    for (const speed of [30, 50, 80]) for (let place = 0; place < PLACES; place++) {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
      car.occupants[0] = 1 as EntityId;
      car.setControls(controls({ throttle: 1 }));
      ground.run(60, () => car.speed < speed * KMH);
      KERBS[kerb](ground, car.position.z - (place / PLACES) * speed * KMH * FIXED_STEP);
      const ride = coast(ground, car, 5);
      const label = `${String(speed)} km/h, place ${String(place)}`;
      expect(ride.turned, label).toBeLessThan(15);
      expect(ride.lean, label).toBeLessThan(20);
      // It is still felt, and no wheel is hit as if by a hammer.
      expect(ride.load, label).toBeGreaterThan(1.5);
      expect(ride.load, label).toBeLessThan(12);
    }
  }, 60_000);
});

describe.each(['supermini', 'saloon', 'sports', 'van', 'bus', 'motorbike'])('the %s at a ledge of 25 cm', (model) => {
  // Too high for the body to miss, so it has to let the ledge pass. In streets it is a step, a low plinth or the end of a slab.
  const drive = async (height: number, angle: number, speed: number, place: number): Promise<{ kept: number; ride: Ride; car: RoadVehicle }> => {
    const ground = await ProvingGround.create();
    const car = ground.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
    car.occupants[0] = 1 as EntityId;
    car.setControls(controls({ throttle: 1 }));
    ground.run(60, () => car.speed < speed * KMH);
    const away = car.handling.size.length / 2 + 8 + (place / PLACES) * speed * KMH * FIXED_STEP;
    const body = ground.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, car.position.z - away).setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) }));
    ground.physics.createCollider(RAPIER.ColliderDesc.cuboid(100, height / 2, 40).setTranslation(0, height / 2, -40).setCollisionGroups(collisionGroups('static')), body);
    const before = car.speed;
    const ride = coast(ground, car, 1 + 10 / before);
    return { kept: car.speed / before, ride, car };
  };

  it.each([['head-on', 0], ['at an angle', 30 / DEGREES]] as const)('drives over it %s', async (_, angle) => {
    for (const speed of [30, 60, 100]) for (let place = 0; place < PLACES; place++) {
      const { kept, ride, car } = await drive(0.25, angle, speed, place);
      const label = `${String(speed)} km/h, place ${String(place)}`;
      expect(kept, label).toBeGreaterThan(0.65);
      expect(ride.turned, label).toBeLessThan(15);
      expect(ride.lean, label).toBeLessThan(35);
      expect(ride.load, label).toBeGreaterThan(1.5);
      expect(ride.load, label).toBeLessThan(15);
      expect(car.position.y, label).toBeGreaterThan(0.1);
    }
  }, 60_000);

  it('is still stopped by a low wall', async () => {
    for (const speed of [30, 60, 100]) for (let place = 0; place < PLACES; place++) {
      expect((await drive(0.5, 0, speed, place)).kept, `${String(speed)} km/h, place ${String(place)}`).toBeLessThan(0.3);
    }
  }, 60_000);
});

it.each(['supermini', 'saloon', 'van', 'bus'])('the %s does not sink into the ground when it lands', async (model) => {
  for (const height of [1, 2, 4]) for (const speed of [0, 25]) {
    const ground = await ProvingGround.create();
    const car = ground.fleet.spawn(model, { x: 0, y: height, z: 0 }, 0);
    ground.run(FIXED_STEP);
    car.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
    let low = 0;
    ground.run(4, () => { low = Math.min(low, car.position.y); return undefined; });
    // A little beyond its clearance, because fast bodies go in for a step before they are pushed out.
    expect(low, `${String(height)} m at ${String(speed)} m/s`).toBeGreaterThan(-Math.max(0.18, car.handling.clearance) - 0.09);
    expect(Math.abs(car.position.y)).toBeLessThan(0.02);
  }
});

/** Radians from one direction along the ground to another. */
const between = (ax: number, az: number, bx: number, bz: number): number => Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));

describe('drivers who run over a kerb', () => {
  // Their left wheels go up on it and come down again.
  it.each([30, 50, 80])('police keep going at %i km/h', async (speed) => {
    for (let place = 0; place < PLACES; place++) {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn('police-car', { x: 0, y: 0, z: 0 }, 0);
      const pilot = new Pilot(car, 1);
      for (let z = 0; z > -500; z -= 2) pilot.route.add(0, 0, z);
      pilot.route.pace(speed * KMH, 5, 6);
      const from = -200 - (place / PLACES) * speed * KMH * FIXED_STEP;
      pavement(ground, -20.02, from - 20, 20, 20);
      let [turned, load, aside] = [0, 0, 0];
      ground.run(60, () => {
        pilot.feel();
        pilot.follow(FIXED_STEP, { cars: [], walkers: [], walking: 0, blocked: () => false }, speed * KMH);
        turned = Math.max(turned, between(0, -1, pilot.fx, pilot.fz) * DEGREES);
        aside = Math.max(aside, Math.abs(car.position.x));
        for (const wheel of car.wheels) load = Math.max(load, wheel.load / wheel.restLoad);
        return car.position.z > from - 100;
      });
      expect(car.position.z).toBeLessThan(from - 99);
      expect(load).toBeGreaterThan(2);
      expect(load).toBeLessThan(12);
      expect(turned).toBeLessThan(15);
      expect(aside).toBeLessThan(1.5);
    }
  });

  it.each(['hatchback', 'van', 'taxi'])('the %s in traffic keeps to its lane', async (model) => {
    const network = createNetwork();
    const spot = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };
    // A straight and level lane, so that a flat floor will do for the road.
    const track = network.tracks.find((each) => {
      if (each.isJunction || each.bus || each.length < 110) return false;
      const { y, tx, tz } = each.at(0, { ...spot });
      return Array.from({ length: 11 }, (_, i) => each.at(i * 10, { ...spot })).every((at) => Math.abs(at.y - y) < 0.05 && between(at.tx, at.tz, tx, tz) < 0.01);
    });
    if (!track) throw new Error('No lane is straight and level');
    for (let place = 0; place < PLACES; place++) {
      const town = await Town.create(network, 1);
      const start = track.at(10, { ...spot });
      const turned = Math.atan2(-start.tx, -start.tz);
      const floor = town.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(start.x, start.y - 0.5, start.z));
      floor.userData = { surface: 'asphalt' };
      town.physics.createCollider(RAPIER.ColliderDesc.cuboid(400, 0.5, 400).setCollisionGroups(collisionGroups('static')), floor);
      const car = town.simulation.add(model, track, 10, 13);
      const kerb = track.at(50 + (place / PLACES) * 13 * FIXED_STEP, { ...spot });
      // To the left of the middle of the lane.
      pavement(town, kerb.x + kerb.tz * 3.02, kerb.z - kerb.tx * 3.02, 3, 5, turned, start.y);
      town.physics.step();
      town.simulation.setReal(car, true);
      town.run(0.5);
      const atRest = car.vehicle.wheels.map((wheel) => wheel.load);
      let [most, load, aside] = [0, 0, 0];
      const forward = new Vector3();
      town.run(10, () => {
        if (car.track !== track || car.s > 95) return;
        forward.set(0, 0, -1).applyQuaternion(car.vehicle.rotation);
        most = Math.max(most, between(start.tx, start.tz, forward.x, forward.z) * DEGREES);
        aside = Math.max(aside, Math.abs((car.vehicle.position.x - start.x) * start.tz - (car.vehicle.position.z - start.z) * start.tx));
        car.vehicle.wheels.forEach((wheel, i) => { load = Math.max(load, wheel.load / (atRest[i] ?? 1)); });
      });
      expect(car.vehicle.kinematic).toBe(false);
      expect(load).toBeGreaterThan(2);
      expect(load).toBeLessThan(12);
      expect(most).toBeLessThan(15);
      expect(aside).toBeLessThan(1.5);
      town.simulation.remove(car);
      town.dispose();
    }
  });
});
