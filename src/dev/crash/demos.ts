/** What can be made to happen on /dev/crash. The first thing that is hit stands with its face at z = 0. */
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { people, type Person } from '../../engine/people.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';

/** Metres that a car has to get going. */
const RUN_UP = 7;
/** Where the lamp post stands. The wall is at x = 0. */
export const POST = 16;
/** The middle of the car park. */
export const PARK = { x: -26, z: 6 };

export interface Stage {
  readonly world: World;
  readonly model: string;
  /** Metres per second. */
  readonly speed: number;
  readonly cars: Vehicle[];
  readonly people: Person[];
}

export interface Demo {
  readonly name: string;
  /** What the camera looks at. */
  readonly at: readonly [x: number, z: number];
  setUp(stage: Stage): void;
  /** Once per fixed step, with the seconds since the start. */
  run?(stage: Stage, time: number, dt: number): void;
}

function spawn({ cars }: Stage, model: string, x: number, z: number, heading = 0): Vehicle {
  const car = vehicles.spawn(model, { x, y: 0, z }, heading);
  cars.push(car);
  return car;
}

/** Rolls on as fast as it goes, without a driver. */
function launch(car: Vehicle, speed: number, heading = 0): void {
  car.body.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: -Math.cos(heading) * speed }, true);
}

const hurt = (world: World, car: Vehicle | undefined, amount: number, type: 'bullet' | 'explosion', point: Readonly<Vec3>, impulse: Readonly<Vec3>, source: EntityId | null = null): void => {
  if (car) world.get(car.entity, 'damageable')?.applyDamage({ amount, type, source, point, impulse });
};

const into = (x: number): Pick<Demo, 'setUp' | 'at'> => ({
  at: [x, 1.5],
  setUp: (stage) => {
    launch(spawn(stage, stage.model, x - (x === 0 ? 0 : 0.28), RUN_UP + 2.5), stage.speed);
  },
});

/** Eight of them, close together, in two rows. */
function carPark(stage: Stage): void {
  const models = ['saloon', 'hatchback', 'van', 'hatchback', 'saloon', 'hatchback', 'saloon', 'hatchback'];
  models.forEach((model, i) => {
    spawn(stage, model, PARK.x + (i % 4) * 2.9 - 4.35, PARK.z + (i < 4 ? -3 : 3), i < 4 ? 0 : Math.PI);
  });
}

/** Sets off the first car. */
function setOff({ world, cars }: Stage): void {
  const [first] = cars;
  if (!first) return;
  const { x, y, z } = first.position;
  hurt(world, first, 400, 'explosion', { x, y: y + 0.7, z }, { x: 0, y: 0, z: 0 });
}

const once = (time: number, at: number, dt: number): boolean => time >= at && time < at + dt;

export const DEMOS: Readonly<Record<string, Demo>> = {
  'wall': { name: 'Into a wall', ...into(0) },
  'post': { name: 'Into a post', ...into(POST) },
  'side': {
    name: 'Into its side',
    at: [31.5, -1.5],
    setUp: (stage) => {
      spawn(stage, stage.model === 'saloon' ? 'hatchback' : 'saloon', 32, 2, -Math.PI / 2);
      launch(spawn(stage, stage.model, 32.4, 2 + RUN_UP + 3), stage.speed);
    },
  },
  'rear': {
    name: 'Into its back',
    at: [32, 0],
    setUp: (stage) => {
      spawn(stage, stage.model === 'saloon' ? 'hatchback' : 'saloon', 32, 0);
      launch(spawn(stage, stage.model, 32.5, RUN_UP + 4.5), stage.speed);
    },
  },
  'shots': {
    name: 'Shoot at it',
    at: [32, 0],
    setUp: (stage) => { spawn(stage, stage.model, 32, 0); },
    run: ({ world, cars: [car] }, time, dt) => {
      if (!car || time > 2.4 || Math.floor(time / 0.12) === Math.floor((time - dt) / 0.12)) return;
      const shot = Math.floor(time / 0.12);
      const { x, y, z } = car.position;
      const side = shot % 3 === 0;
      // Along its side, and into its front.
      if (side) hurt(world, car, 30, 'bullet', { x: x + 0.82, y: y + (shot % 2 ? 1.15 : 0.25), z: z - 1.35 + (shot % 9) * 0.3 }, { x: -7, y: 0, z: 0 }, world.player);
      else hurt(world, car, 34, 'bullet', { x: x - 0.4 + (shot % 5) * 0.2, y: y + (shot % 2 ? 1.2 : 0.7), z: z - (shot % 2 ? 0.7 : 1.9) }, { x: 0, y: 0, z: 7 }, world.player);
    },
  },
  'smoke': {
    name: 'Make it smoke',
    at: [32, 0],
    setUp: (stage) => { spawn(stage, stage.model, 32, 0); },
    run: ({ world, cars: [car] }, time, dt) => {
      if (car && once(time, 0.2, dt)) hurt(world, car, 390, 'bullet', { x: car.position.x, y: 0.7, z: car.position.z - 1.8 }, { x: 0, y: 0, z: 7 });
      if (car && once(time, 4, dt)) hurt(world, car, 110, 'bullet', { x: car.position.x, y: 0.7, z: car.position.z - 1.8 }, { x: 0, y: 0, z: 7 });
    },
  },
  'fire': {
    name: 'Set it on fire',
    at: [32, 0],
    setUp: (stage) => { spawn(stage, stage.model, 32, 0); },
    run: ({ world, cars: [car] }, time, dt) => {
      if (car && once(time, 0.2, dt)) hurt(world, car, 900, 'bullet', { x: car.position.x, y: 0.7, z: car.position.z - 1.8 }, { x: 0, y: 0, z: 7 });
    },
  },
  'explosion': {
    name: 'Blow it up',
    at: [32, 0],
    setUp: (stage) => { spawn(stage, stage.model, 32, 0); },
    run: (stage, time, dt) => { if (once(time, 0.5, dt)) setOff(stage); },
  },
  'crowd': {
    name: 'With people near',
    at: [32, 0],
    setUp: (stage) => {
      spawn(stage, stage.model, 32, 0);
      if (!people.ready) return;
      [[-3, 1.5], [3.4, -1], [1, 5.5], [-6.5, -2]].forEach(([x = 0, z = 0], i) => {
        const person = people.create({ seed: 20 + i });
        person.place({ x: 32 + x, y: 0, z }, i);
        person.solid = true;
        stage.people.push(person);
      });
    },
    run: (stage, time, dt) => {
      for (const person of stage.people) if (!person.held) person.move(person.position, person.heading, { x: 0, y: 0, z: 0 });
      if (once(time, 0.5, dt)) setOff(stage);
    },
  },
  'chain': {
    name: 'Eight in a car park',
    at: [PARK.x, PARK.z],
    setUp: carPark,
    run: (stage, time, dt) => { if (once(time, 0.5, dt)) setOff(stage); },
  },
};
