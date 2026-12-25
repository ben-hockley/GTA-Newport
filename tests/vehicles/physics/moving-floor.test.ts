import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { controls, ProvingGround } from './proving-ground.ts';

const MODELS = ['hatchback', 'saloon', 'van', 'sports', 'suv'] as const;
/** Along the floor's way, across it and at an angle. */
const HEADINGS = [0, Math.PI / 2, 0.7] as const;
const TOP = 6;
/** Where the gondola of the Transporter Bridge starts. This far out, positions are rounded enough to matter. */
const START = 60;
const Z = 1230;
const LENGTH = 180;
const FASTEST = 3;
const PUSH = 0.3;

/** A deck that goes east like the gondola of the Transporter Bridge: speeds up, runs 180 m in all and stops. */
class Deck {
  readonly body: RigidBody;
  x = START;
  speed = 0;

  constructor({ physics }: ProvingGround) {
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(START, TOP - 0.2, Z));
    physics.createCollider(RAPIER.ColliderDesc.cuboid(8, 0.2, 8).setCollisionGroups(collisionGroups('static')), this.body);
    physics.step();
  }

  get arrived(): boolean {
    return this.x === START + LENGTH;
  }

  /** Before the physics step. */
  move(): void {
    if (this.arrived) return;
    const left = START + LENGTH - this.x;
    this.speed = Math.min(FASTEST, Math.sqrt(2 * PUSH * left) + 0.01, this.speed + PUSH * FIXED_STEP);
    this.x = left <= this.speed * FIXED_STEP + 0.001 ? START + LENGTH : this.x + this.speed * FIXED_STEP;
    this.body.setNextKinematicTranslation({ x: this.x, y: TOP - 0.2, z: Z });
  }
}

/** Rides all the way and three seconds more. */
function ride(ground: ProvingGround, deck: Deck, car: RoadVehicle): { furthest: number; fastest: number; world: number } {
  const place = (): Vector3 => new Vector3().copy(car.position).sub(deck.body.translation());
  const from = place();
  const result = { furthest: 0, fastest: 0, world: 0 };
  let after = 0;
  for (let i = 0; i < 120 / FIXED_STEP && after < 3; i++) {
    deck.move();
    ground.run(FIXED_STEP);
    result.furthest = Math.max(result.furthest, place().distanceTo(from));
    result.fastest = Math.max(result.fastest, Math.abs(car.speed));
    result.world = Math.max(result.world, car.velocity.x);
    if (deck.arrived) after += FIXED_STEP;
  }
  expect(deck.arrived).toBe(true);
  return result;
}

describe.each(MODELS)('the %s on a moving deck', (model) => {
  it.each(HEADINGS)('keeps its place, asleep and awake, with and without a driver, facing %f', async (heading) => {
    for (const asleep of [true, false]) {
      for (const driver of [false, true]) {
        const ground = await ProvingGround.create();
        const deck = new Deck(ground);
        const car = ground.fleet.spawn(model, { x: START, y: TOP, z: Z }, heading);
        if (driver) {
          car.occupants[0] = 99 as EntityId;
          car.setControls(controls());
        }
        // Long enough to settle on the springs, but not to fall asleep.
        ground.run(asleep ? 3 : 0.4);
        expect(car.body.isSleeping()).toBe(asleep);
        const { furthest, fastest, world } = ride(ground, deck, car);
        const label = `asleep ${String(asleep)}, driver ${String(driver)}`;
        // The issue asks for 5 cm. Creeping would add up over many crossings, so ask for less.
        expect(furthest, label).toBeLessThan(0.02);
        expect(fastest, label).toBeLessThan(0.1);
        // `velocity` stays the one in the world.
        expect(world, label).toBeCloseTo(FASTEST, 1);
        expect(car.body.isSleeping(), label).toBe(true);
      }
    }
  });
});

describe('a deck', () => {
  it('can be driven on to and off again while it stands still', async () => {
    const ground = await ProvingGround.create();
    // Land on both sides, at the height of the deck.
    for (const side of [-1, 1]) ground.box('asphalt', [30, 0.2, 8], [START + side * 38.05, TOP - 0.2, Z]);
    const deck = new Deck(ground);
    const car = ground.fleet.spawn('hatchback', { x: START - 20, y: TOP, z: Z }, Math.PI / 2);
    car.setControls(controls({ throttle: 0.4 }));
    ground.run(20, () => car.position.x < START - 6);
    car.setControls(controls({ brake: 1 }));
    ground.run(4);
    expect(Math.abs(car.position.x - START)).toBeLessThan(6);
    expect(car.wheels.every(({ surface }) => surface === 'other')).toBe(true);
    expect(car.body.isSleeping()).toBe(true);
    car.setControls(controls({ throttle: 0.4 }));
    ground.run(20, () => car.position.x < START + 15);
    expect(car.position.x).toBeGreaterThan(START + 14);
    expect(car.position.y).toBeCloseTo(TOP, 1);
    expect(Math.abs(car.position.z - Z)).toBeLessThan(0.2);
    expect(deck.speed).toBe(0);
  });

  it('can be driven about on while it moves', async () => {
    const ground = await ProvingGround.create();
    const deck = new Deck(ground);
    const car = ground.fleet.spawn('hatchback', { x: START, y: TOP, z: Z + 5 }, 0);
    const drive = (seconds: number): void => {
      for (let i = 0; i < seconds / FIXED_STEP; i++) {
        deck.move();
        ground.run(FIXED_STEP);
      }
    };
    drive(15);
    car.setControls(controls({ throttle: 0.3 }));
    drive(1.5);
    expect(car.speed).toBeGreaterThan(1);
    car.setControls(controls({ brake: 1 }));
    drive(2);
    expect(Math.abs(car.speed)).toBeLessThan(0.05);
    expect(car.position.z).toBeLessThan(Z + 4);
    expect(car.position.x - deck.x).toBeCloseTo(0, 1);
  });

  it('lets the car fall when it is taken away', async () => {
    const ground = await ProvingGround.create();
    const deck = new Deck(ground);
    const car = ground.fleet.spawn('van', { x: START, y: TOP, z: Z }, 0);
    ground.run(3);
    expect(car.body.isSleeping()).toBe(true);
    ground.physics.removeRigidBody(deck.body);
    ground.run(4);
    expect(car.position.y).toBeLessThan(1);
  });
});

it('a parked car on fixed ground falls asleep and stays asleep', async () => {
  const ground = await ProvingGround.create();
  const deck = new Deck(ground);
  const car = ground.fleet.spawn('hatchback', { x: 0, y: 0, z: 30 }, 0);
  ground.run(2);
  expect(car.body.isSleeping()).toBe(true);
  // Something moving elsewhere does not matter to it.
  for (let i = 0; i < 300; i++) {
    deck.move();
    ground.run(FIXED_STEP);
    expect(car.body.isSleeping()).toBe(true);
  }
});
