import { afterEach, describe, expect, it } from 'vitest';
import type { Car } from '../../../src/ai/traffic/car.ts';
import { Drivers } from '../../../src/ai/traffic/drivers.ts';
import { isLong, MAIN_ROAD } from '../../../src/ai/traffic/models.ts';
import { lineAt, type Network, type Track } from '../../../src/ai/traffic/network.ts';
import { Reactions, type Shout } from '../../../src/ai/traffic/reactions.ts';
import type { EntityId, World } from '../../../src/engine/contracts.ts';
import { createNetwork, overlap, randomFrom, Town, Watcher } from './town.ts';

/** A new one for each test, because its lanes know the cars on them. */
let network: Network = createNetwork();
let town: Town | undefined;

async function open(seed = 1): Promise<Town> {
  network = createNetwork();
  town = await Town.create(network, seed);
  return town;
}

afterEach(() => {
  town?.dispose();
  town = undefined;
});

/** A long lane that ends at traffic lights. */
function withSignal(): Track {
  const track = network.tracks.find((each) => !each.isJunction && !each.bus && each.length > 120 && lineAt(each)?.signal);
  if (!track) throw new Error('No lane has lights');
  return track;
}

function only(cars: readonly Car[]): Car {
  const [car] = cars;
  if (!car) throw new Error('There is no car');
  return car;
}

describe('driving', () => {
  it('waits at a red light and goes when it is green', async () => {
    const { simulation, outside } = await open();
    const track = withSignal();
    let light: 0 | 2 = 0;
    outside.signal = () => light;
    const car = simulation.add('hatchback', track, track.length - 70, 8);
    town?.run(25);
    expect(car.track).toBe(track);
    expect(car.v).toBeLessThan(0.1);
    expect(car.s + car.half).toBeLessThanOrEqual((lineAt(track)?.at ?? 0) + 0.1);
    expect(car.s + car.half).toBeGreaterThan((lineAt(track)?.at ?? 0) - 7);
    light = 2;
    town?.run(8);
    expect(car.track).not.toBe(track);
  });

  it('queues without touching the car ahead', async () => {
    const { simulation, outside } = await open();
    const track = withSignal();
    outside.signal = () => 0;
    const queue = [20, 38, 56, 74].map((back) => simulation.add('saloon', track, track.length - back, 7));
    town?.run(30, () => {
      queue.forEach((car, i) => {
        const ahead = queue[i - 1];
        if (ahead) expect(overlap(ahead, car)).toBeLessThan(0);
      });
    });
    for (const car of queue) expect(car.v).toBeLessThan(0.1);
  });

  it('does not run into someone who steps off the kerb', async () => {
    const { simulation, outside } = await open();
    const track = withSignal();
    const middle = track.at(track.length - 60, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 });
    // Across from the left at walking pace, a second and a half before the car would be there.
    const [rx, rz] = [-middle.tz, middle.tx];
    let aside = -4;
    const at = { x: 0, y: middle.y, z: 0 };
    outside.gather = (things, dt): void => {
      aside += dt * 1.4;
      [at.x, at.z] = [middle.x + rx * aside, middle.z + rz * aside];
      things.add(7778 as EntityId, 'person', at, rx * 1.4, rz * 1.4, 0.3, 0.3, 0, -1, dt);
    };
    const car = simulation.add('hatchback', track, track.length - 88, 8);
    town?.run(8, () => {
      const { x, z } = car.vehicle.position;
      const [dx, dz] = [at.x - x, at.z - z];
      const [along, across] = [dx * middle.tx + dz * middle.tz, dx * rx + dz * rz];
      expect(Math.abs(along) < car.half && Math.abs(across) < car.size.width / 2).toBe(false);
    });
    expect(car.s).toBeGreaterThan(track.length - 60);
  });

  it('stops for someone who stands in the lane, and sounds the horn', async () => {
    const { simulation, outside } = await open();
    // With nowhere to go round.
    const track = network.tracks.find((each) => !each.isJunction && !each.bus && each.length > 120 && !each.opposite && !each.left && !each.right && each.width < 4);
    if (!track) throw new Error('Every road has room');
    const at = track.at(80, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 });
    const honked: Car[] = [];
    simulation.hooks.horn = (car): void => { honked.push(car); };
    outside.gather = (things, dt): void => { things.add(7777 as EntityId, 'person', at, 0, 0, 0.3, 0.3, 0, -1, dt); };
    const car = simulation.add('van', track, 20, 9);
    town?.run(16);
    expect(car.s + car.half).toBeLessThan(80);
    expect(car.v).toBeLessThan(0.1);
    expect(honked).toContain(car);
  });

  it('edges forward at last when someone who stands there waits for the car', async () => {
    const { simulation, outside } = await open();
    const track = network.tracks.find((each) => !each.isJunction && !each.bus && each.length > 120 && !each.opposite && !each.left && !each.right && each.width < 4);
    if (!track) throw new Error('Every road has room');
    const at = track.at(60, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 });
    let gone = false;
    outside.gather = (things, dt): void => { if (!gone) things.add(7777 as EntityId, 'person', at, 0, 0, 0.3, 0.3, 0, -1, dt); };
    const car = simulation.add('van', track, 30, 5);
    town?.run(40, () => {
      if (gone || car.s + car.half < 59.7) return;
      // Slow enough not to hurt, so whoever stands there steps aside.
      expect(car.v).toBeLessThan(1.2);
      gone = true;
    });
    expect(gone).toBe(true);
    expect(car.v).toBeGreaterThan(3);
  });
});

describe('who waits where', () => {
  it('leaves room beside the tight way out of the Old Green roundabout', () => {
    expect(network.of('upper-dock-street/b0').setback).toBeGreaterThan(3);
    expect(network.of('@old-green/0/2>upper-dock-street/f0').tight).toBe(true);
    expect(network.tracks.filter(({ setback }) => setback > 0).length).toBeLessThan(network.tracks.length / 4);
  });
});

describe('population', () => {
  it('fills the roads, and neither adds nor removes a car close by', async () => {
    const { simulation } = await open(3);
    const watcher = new Watcher(0, 30);
    // Nobody is in full physics without solid roads.
    watcher.playerX = watcher.playerZ = 1e6;
    const population = town?.fill(watcher, 12, 9);
    town?.run(2);
    expect(population?.driving).toBeGreaterThan(20);
    expect(population?.driving).toBeLessThanOrEqual(30);
    const near = (): Set<Car> => new Set(simulation.cars.filter(({ vehicle: { position: { x, z } } }) => Math.hypot(x, z - 30) < 60));
    let before = near();
    const all = new Set(simulation.cars);
    town?.run(20, () => {
      const now = near();
      for (const car of now) expect(all.has(car) || before.has(car)).toBe(true);
      for (const car of before) expect(simulation.cars).toContain(car);
      for (const car of simulation.cars) all.add(car);
      before = now;
    });
  });

  it('keeps buses and lorries on main roads', async () => {
    const { simulation } = await open(3);
    town?.fill(new Watcher(0, 30), 17.5, 5);
    let [main, side] = [0, 0];
    const models = new Set<string>();
    town?.run(60, () => {
      for (const { size, track, vehicle, mood } of simulation.cars) {
        if (!isLong(size) || track.isJunction) continue;
        models.add(vehicle.model);
        if (mood === 'parked') side = Infinity;
        else if (track.limit < MAIN_ROAD) side++;
        else main++;
      }
    });
    expect(models.size).toBeGreaterThan(1);
    expect(main).toBeGreaterThan(1000);
    expect(side / main).toBeLessThan(0.1);
  }, 20_000);

  it('never has more cars than can be drawn', async () => {
    const { simulation } = await open(3);
    const watcher = new Watcher(0, 30);
    watcher.playerX = watcher.playerZ = 1e6;
    const population = town?.fill(watcher, 17.5, 9);
    if (population) population.room = 22;
    town?.run(20, () => { expect(simulation.cars.length).toBeLessThanOrEqual(22); });
    expect(population?.driving).toBeGreaterThan(17);
  });

  it('is quiet at night', async () => {
    await open(3);
    const watcher = new Watcher(0, 30);
    watcher.playerX = watcher.playerZ = 1e6;
    const population = town?.fill(watcher, 3, 9);
    town?.run(2);
    expect(population?.driving).toBeLessThan(10);
  });

  it('does not ask for more cars because many wait', async () => {
    const { simulation } = await open(3);
    const watcher = new Watcher(0, 30);
    watcher.playerX = watcher.playerZ = 1e6;
    const population = town?.fill(watcher, 12, 9);
    if (!population) throw new Error('There is no traffic');
    const wait = (): void => {
      for (const car of simulation.cars) car.stuck = 20;
      for (let i = 0; i < 40; i++) population.step(watcher);
    };
    population.step(watcher);
    const free = population.target;
    wait();
    expect(population.target).toBeLessThan(free);
    // At night fewer belong there than come in a jam at noon.
    population.hours = 3;
    wait();
    expect(population.target).toBeLessThan(10);
  });
});

describe('reactions', () => {
  async function meet(nerve: number, out = false): Promise<{ car: Car; reactions: Reactions; said: Shout[]; honked: Car[] }> {
    const { simulation } = await open();
    const track = withSignal();
    const car = simulation.add('hatchback', track, 40, 6);
    Object.assign(car.temper, { nerve });
    const [said, honked]: [Shout[], Car[]] = [[], []];
    simulation.hooks.horn = (each): void => { honked.push(each); };
    const reactions = new Reactions(simulation, { getOut: () => out }, { hears: () => true, say: (_car, about) => said.push(about) }, () => 0.1);
    return { car, reactions, said, honked };
  }

  it('lets the player past, or answers the horn', async () => {
    const calm = await meet(0.2);
    const { position, rotation: { x, y, z, w } } = calm.car.vehicle;
    const [fx, fz] = [-2 * (x * z + w * y), -(1 - 2 * (x * x + y * y))];
    const behind = { x: position.x - fx * 10, y: position.y, z: position.z - fz * 10 };
    calm.reactions.horn(behind, fx, fz);
    expect(calm.car.nudged).toBeGreaterThan(0);
    expect(calm.said).toHaveLength(1);
    // Facing the other way, the horn is not meant for this car.
    calm.car.nudged = 0;
    calm.reactions.step(2);
    calm.reactions.horn(behind, -fx, -fz);
    expect(calm.car.nudged).toBe(0);
  });

  it('stops after a bump, and gives up a wreck', async () => {
    const { car, reactions, said } = await meet(0.5);
    reactions.crash(car, 4, true);
    expect(car.mood).toBe('stopped');
    expect(said).toHaveLength(1);
    town?.run(12);
    expect(car.mood).toBe('drives');
    reactions.crash(car, 15, false);
    expect(car.mood).not.toBe('drives');
  });

  it('flees from shots nearby and ignores those far away', async () => {
    const { car, reactions, said } = await meet(0.5);
    const { x, y, z } = car.vehicle.position;
    reactions.shot({ x: x + 300, y, z }, 400);
    expect(car.panic).toBe(0);
    reactions.shot({ x: x + 20, y, z }, 400);
    expect(car.panic).toBeGreaterThan(5);
    expect(said).toHaveLength(1);
  });
});

describe('drivers', () => {
  it('puts someone in each car and takes them out with it', async () => {
    const { simulation } = await open();
    const car = simulation.add('saloon', withSignal(), 30, 5);
    const alive = new Set<EntityId>();
    let last = 100;
    const world = {
      createEntity: () => { alive.add(++last as EntityId); return last as EntityId; },
      destroyEntity: (id: EntityId) => { alive.delete(id); },
      events: { emit: () => undefined },
    } as unknown as World;
    const drivers = new Drivers(world, randomFrom(1));
    drivers.step(simulation.cars, 0, 0);
    const [occupant] = car.vehicle.occupants;
    expect(occupant).toBe(101);
    expect(drivers.carOf(occupant as EntityId)).toBe(only(simulation.cars));
    drivers.drop(car);
    expect(car.vehicle.occupants[0]).toBeNull();
    expect(alive.size).toBe(0);
    // Whoever takes the car keeps it.
    car.vehicle.occupants[0] = 5 as EntityId;
    drivers.step(simulation.cars, 0, 0);
    expect(car.vehicle.occupants[0]).toBe(5);
  });
});
