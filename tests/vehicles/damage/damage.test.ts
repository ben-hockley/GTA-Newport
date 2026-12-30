import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vec3 } from '../../../src/engine/contracts.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import type { DamagedCar } from '../../../src/vehicles/damage/car.ts';
import { MODELS } from '../../../src/vehicles/visual/catalogue.ts';
import { crashLoss, dentDepth, FULL, powerAt, pullAt, STAGES } from '../../../src/vehicles/damage/rules.ts';
import { Yard } from './yard.ts';

let yard: Yard;
beforeEach(async () => { yard = await Yard.create(); });
afterEach(() => { yard.dispose(); });

const dent = ({ crush }: DamagedCar, x: number, y: number, z: number): number => {
  const out: Vec3 = { x: 0, y: 0, z: 0 };
  crush.at({ x, y, z }, out);
  return Math.hypot(out.x, out.y, out.z);
};

describe('the rules', () => {
  it('make harder crashes cost more and dent deeper', () => {
    expect(crashLoss(1.5, 0)).toBe(0);
    expect(crashLoss(20, 0)).toBeGreaterThan(2 * crashLoss(10, 0));
    expect(dentDepth(1, 2)).toBe(0);
    expect(dentDepth(15, 2)).toBeGreaterThan(dentDepth(6, 2));
    // A post goes in deeper than a wall.
    expect(dentDepth(15, 0.1)).toBeGreaterThan(dentDepth(15, 1.6));
    expect(dentDepth(80, 0)).toBeLessThan(1);
  });

  it('take power away as health goes', () => {
    expect(powerAt(FULL)).toBe(1);
    expect(powerAt(STAGES.fails)).toBeLessThan(powerAt(STAGES.smokes - 10));
    expect(powerAt(0)).toBe(0);
  });

  it('let a bent car pull to its side only when it is in a bad way', () => {
    expect(pullAt(FULL)).toBe(0);
    expect(pullAt(STAGES.smokes)).toBe(0);
    expect(pullAt((STAGES.smokes + STAGES.fails) / 2)).toBeCloseTo(0.5);
    expect(pullAt(STAGES.fails)).toBe(1);
    expect(pullAt(0)).toBe(1);
  });
});

describe('a crash', () => {
  it('dents the corner that was hit, and not the rest', () => {
    // It covers the left third of the nose.
    yard.box([0.5, 1, 0.5], [-0.95, 1, -8]);
    const { vehicle, car } = yard.spawn('saloon');
    yard.launch(vehicle, 15);
    yard.run(0.7);
    const { length } = vehicle.handling.size;
    expect(dent(car, -0.6, 0.5, -length / 2)).toBeGreaterThan(0.2);
    expect(dent(car, 0.8, 0.5, -length / 2)).toBeLessThan(0.6 * dent(car, -0.6, 0.5, -length / 2));
    expect(dent(car, 0, 0.6, length / 2)).toBe(0);
    expect(dent(car, 0.8, 0.6, 0.8)).toBeLessThan(0.02);
    expect(car.health).toBeLessThan(FULL * 0.85);
    expect(car.lamps[0]).toBe(true);
    expect(car.lamps[3]).toBe(false);
  });

  it('dents the side of a car that is hit there, and the nose of the other', () => {
    const { car: hit } = yard.spawn('saloon', 0, 0, Math.PI / 2);
    const { vehicle, car: hits } = yard.spawn('hatchback', 0, 9);
    yard.launch(vehicle, 16);
    yard.run(0.8);
    // It faces east, so its right side is towards the south.
    expect(dent(hit, 0.85, 0.6, 0)).toBeGreaterThan(0.06);
    expect(dent(hit, -0.85, 0.6, 0)).toBeLessThan(dent(hit, 0.85, 0.6, 0) / 2);
    expect(dent(hits, 0, 0.5, -vehicle.handling.size.length / 2)).toBeGreaterThan(0.08);
  });

  it('does not come from driving, braking or a nudge', () => {
    yard.box([3, 1, 0.5], [0, 1, -60]);
    const { vehicle, car } = yard.spawn('hatchback');
    vehicle.setControls({ throttle: 1, brake: 0, steer: 0.4, handbrake: false });
    yard.run(2);
    vehicle.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: true });
    yard.run(2);
    expect(car.health).toBe(FULL);
    expect(car.crush.whole).toBe(true);
  });

  it('hurts those inside if it is hard, and never kills the car at once', () => {
    yard.box([4, 1.5, 0.5], [0, 1.5, -9]);
    const { vehicle, car } = yard.spawn('hatchback');
    const driver = yard.person(50, 50);
    vehicle.occupants[0] = driver.entity;
    yard.launch(vehicle, 45);
    yard.run(0.6);
    expect(driver.hits[0]?.type).toBe('collision');
    expect(car.health).toBeGreaterThan(0);
    expect(car.health).toBeLessThanOrEqual(STAGES.burns);
    expect(yard.explosions).toHaveLength(0);
  });
});

describe.each(MODELS.filter((name) => name !== 'trailer'))('the %s', (model) => {
  it('dents and loses parts in crashes, burns, blows up once and can be repaired', () => {
    yard.box([4, 1.5, 0.5], [0, 1.5, -9]);
    const { vehicle, car } = yard.spawn(model);
    const { length } = vehicle.handling.size;
    yard.launch(vehicle, 18);
    yard.run(0.8);
    expect(dent(car, 0, 0.5, -length / 2)).toBeGreaterThan(0.12);
    expect(dent(car, 0, 0.5, length / 2)).toBe(0);
    expect(car.health).toBeLessThan(FULL * 0.85);
    expect(car.health).toBeGreaterThan(0);
    expect(car.lamps[0] && car.lamps[1]).toBe(true);

    for (let i = 0; i < 40; i++) yard.hurt(vehicle.entity, { amount: 41, point: { x: vehicle.position.x, y: 0.7, z: vehicle.position.z }, impulse: { x: 0, y: 0, z: 12 } });
    expect(car.burns).toBe(true);
    yard.run(11);
    expect(yard.explosions).toHaveLength(1);
    expect(vehicle.wrecked).toBe(true);
    // Whatever has hinges comes off.
    if (model !== 'golf-buggy' && model !== 'motorbike') expect(Object.values(car.fittings.off).some((place) => place !== undefined)).toBe(true);

    vehicles.repair(vehicle);
    expect(car.crush.whole).toBe(true);
    expect(Object.values(car.fittings.off).every((place) => place === undefined)).toBe(true);
  });
});

describe('a car that is bent on one side', () => {
  /** Hits a block with the left of its nose. */
  const clip = (model: string, speed: number): ReturnType<Yard['spawn']> => {
    yard.box([0.5, 1, 0.5], [-0.95, 1, -8]);
    const spawned = yard.spawn(model);
    yard.launch(spawned.vehicle, speed);
    yard.run(1);
    return spawned;
  };
  /** Metres to the side after three seconds with nobody at the wheel. */
  const strays = ({ vehicle }: ReturnType<Yard['spawn']>): number => {
    vehicle.place({ x: 200, y: 0, z: 0 }, 0);
    yard.run(0.3);
    vehicle.setControls({ throttle: 0.6, brake: 0, steer: 0, handbrake: false });
    yard.launch(vehicle, 15);
    yard.run(3);
    expect(vehicle.position.z).toBeLessThan(-30);
    return Math.abs(vehicle.position.x - 200);
  };

  it.each(['hatchback', 'saloon', 'van'].flatMap((model) => [6, 10, 13, 16].map((speed) => [model, speed] as const)))('drives straight if it is a %s that crashed at %d m/s', (model, speed) => {
    const spawned = clip(model, speed);
    expect(spawned.car.health).toBeLessThan(FULL);
    expect(spawned.car.health).toBeGreaterThan(STAGES.smokes);
    expect(spawned.car.crush.whole).toBe(false);
    expect(spawned.vehicle.flat).not.toContain(true);
    expect(strays(spawned)).toBeLessThan(0.5);
  });

  it.each(['hatchback', 'saloon', 'van'])('swerves if it is a %s that is nearly done for', (model) => {
    const spawned = clip(model, 25);
    expect(spawned.car.health).toBeLessThan(STAGES.fails);
    expect(spawned.vehicle.bend).toBeLessThan(-0.05);
    expect(strays(spawned)).toBeGreaterThan(10);
  });

  it('starts to pull when bullets do the rest', () => {
    const { vehicle, car } = clip('hatchback', 10);
    expect(vehicle.bend).toBe(0);
    while (car.health > STAGES.fails) yard.hurt(vehicle.entity, { amount: 41, point: { x: vehicle.position.x, y: 0.7, z: vehicle.position.z }, impulse: { x: 0, y: 0, z: 12 } });
    expect(vehicle.flat).not.toContain(true);
    expect(vehicle.bend).toBeLessThan(-0.05);
  });

  it('follows the same rule when it comes from a save', () => {
    const { vehicle, car } = clip('hatchback', 10);
    const saved = car.describe();
    // As games saved it before there was a rule.
    car.wear({ ...saved, bend: -0.075 });
    expect(vehicle.bend).toBe(0);
    car.wear({ ...saved, health: STAGES.fails });
    expect(vehicle.bend).toBeLessThan(-0.05);
  });
});

describe('a trailer', () => {
  it('dents at its tail, but neither burns nor blows up, and is repaired with its lorry', () => {
    const { vehicle: lorry } = yard.spawn('articulated-lorry');
    const trailer = lorry.trailer;
    if (!trailer) throw new Error('it has no trailer');
    yard.run(0.1);
    const car = yard.world.get(trailer.entity, 'damageable') as DamagedCar;
    // The tail is 10.5 m behind the middle of the lorry.
    const { vehicle: van } = yard.spawn('van', 0, 16);
    yard.launch(van, 20);
    yard.run(0.8);
    expect(dent(car, 0, 1.4, 2.6)).toBeGreaterThan(0.02);
    expect(dent(car, 0, 1.4, -7.5)).toBe(0);
    yard.hurt(trailer.entity, { amount: 5000, type: 'explosion' });
    yard.run(8);
    expect(car.burns).toBe(false);
    expect(trailer.wrecked).toBe(false);
    vehicles.repair(lorry);
    expect(car.crush.whole).toBe(true);
    expect(car.health).toBe(FULL);
  });
});

describe('a motorbike', () => {
  it('throws its rider off when it hits a wall, but not from a nudge, and is stood up by a repair', () => {
    const unseat = vi.spyOn(vehicles, 'unseat').mockImplementation((vehicle) => { vehicle.topple(1); });
    yard.box([4, 1.5, 0.5], [0, 1.5, -9]);
    const { vehicle, car } = yard.spawn('motorbike');
    vehicle.occupants[0] = yard.person(50, 50).entity;
    yard.launch(vehicle, 3);
    yard.run(3);
    expect(unseat).not.toHaveBeenCalled();
    vehicle.place({ x: 0, y: 0, z: 0 }, 0);
    yard.run(0.2);
    let speed = 0;
    unseat.mockImplementation((bike, { z }) => { speed = z; bike.topple(1); });
    yard.launch(vehicle, 16);
    yard.run(0.8);
    expect(unseat).toHaveBeenCalledTimes(1);
    expect(speed).toBeLessThan(-10);
    expect(vehicle.fallen).toBe(true);
    expect(car.health).toBeLessThan(FULL);
    vehicles.repair(vehicle);
    expect(vehicle.fallen).toBe(false);
    unseat.mockRestore();
  });
});

describe('repair', () => {
  it('returns a wrecked car exactly to how it was built', () => {
    yard.box([0.5, 1, 0.5], [-0.6, 1, -8]);
    const { vehicle, car } = yard.spawn('saloon');
    const shape = (): string => JSON.stringify([0, 1].map((i) => [vehicle.body.collider(i).halfExtents(), vehicle.body.collider(i).translationWrtParent()]));
    const before = shape();
    yard.launch(vehicle, 25);
    yard.run(0.8);
    yard.hurt(vehicle.entity, { amount: 5000, type: 'fire' });
    // Until it has come down again.
    yard.run(5);
    expect(car.crush.whole).toBe(false);
    expect(vehicle.wrecked).toBe(true);
    expect(shape()).not.toBe(before);
    expect(Object.values(car.fittings.off).some((place) => place !== undefined)).toBe(true);
    const bodies = yard.physics.bodies.len();

    vehicles.repair(vehicle);
    expect(car.crush.values.every((value) => value === 0)).toBe(true);
    expect(car.crush.whole).toBe(true);
    expect(car.health).toBe(FULL);
    expect(car.soot).toBe(0);
    expect([...Object.values(car.panes), ...car.lamps, ...vehicle.flat].every((broken) => !broken)).toBe(true);
    expect([...Object.values(car.fittings.off), ...Object.values(car.fittings.swings)].every((moved) => moved === undefined)).toBe(true);
    expect([vehicle.power, vehicle.bend, vehicle.wrecked]).toEqual([1, 0, false]);
    expect(shape()).toBe(before);
    // The parts are off the road, too.
    expect(yard.physics.bodies.len()).toBeLessThan(bodies);
    yard.run(2);
    expect(car.health).toBe(FULL);
    expect(yard.explosions).toHaveLength(1);
  });
});

describe('bullets', () => {
  it('break the window and the tyre that they hit', () => {
    const { vehicle, car } = yard.spawn('hatchback');
    yard.hurt(vehicle.entity, { amount: 30, point: { x: 0.8, y: 1.15, z: -0.1 }, impulse: { x: -7, y: 0, z: 0 } });
    expect(car.panes['front-right']).toBe(2);
    expect(car.panes['front-left']).toBeUndefined();
    yard.hurt(vehicle.entity, { amount: 30, point: { x: -0.84, y: 0.25, z: -vehicle.handling.wheelbase / 2 }, impulse: { x: 7, y: 0, z: 0 } });
    expect(vehicle.flat).toEqual([true, false, false, false]);
    yard.run(0.5);
    expect(car.health).toBeLessThan(FULL);
  });

  it('hit whoever sits in their way', () => {
    const { vehicle } = yard.spawn('hatchback');
    const driver = yard.person(50, 50);
    vehicle.occupants[0] = driver.entity;
    yard.hurt(vehicle.entity, { amount: 30, point: { x: 0.8, y: 1.05, z: 0.08 }, impulse: { x: -7, y: 0, z: 0 }, source: yard.world.player });
    expect(driver.hits).toHaveLength(1);
    expect(yard.crimes).toContain('assault');
    // Behind the seat.
    yard.hurt(vehicle.entity, { amount: 30, point: { x: 0.8, y: 1.05, z: 1.1 }, impulse: { x: -7, y: 0, z: 0 } });
    expect(driver.hits).toHaveLength(1);
  });

  it('set the engine on fire, which blows it up some seconds later', () => {
    const { vehicle, car } = yard.spawn('saloon');
    for (let i = 0; i < 40; i++) yard.hurt(vehicle.entity, { amount: 41, point: { x: 0, y: 0.7, z: -2.2 }, impulse: { x: 0, y: 0, z: 12 }, source: yard.world.player });
    expect(car.burns).toBe(true);
    yard.run(4);
    expect(yard.explosions).toHaveLength(0);
    yard.run(6);
    expect(yard.explosions).toHaveLength(1);
    expect(yard.deaths).toEqual([vehicle.entity]);
    expect(yard.crimes).toContain('explosion');
    expect(vehicle.wrecked).toBe(true);
  });
});

describe('an explosion', () => {
  it('goes through eight parked cars, one after another', () => {
    const cars = Array.from({ length: 8 }, (_, i) => yard.spawn('hatchback', (i % 4) * 2.9, i < 4 ? 0 : 6));
    yard.time = 0;
    const [first] = cars;
    if (first) yard.hurt(first.vehicle.entity, { amount: 400, type: 'explosion' });
    yard.run(8);
    expect(yard.explosions).toHaveLength(8);
    expect(cars.every(({ vehicle }) => vehicle.wrecked)).toBe(true);
    // Not all in the same moment.
    expect(new Set(yard.explosions.map(({ at }) => at.toFixed(2))).size).toBeGreaterThan(4);
    for (const { vehicle: { position } } of cars) expect(position.y).toBeGreaterThan(-0.5);
  });

  it('throws people away from it and up, and a wall shelters them', () => {
    yard.box([1.5, 2, 0.2], [0, 2, 3]);
    const [near, sheltered, far] = [yard.person(3, 0), yard.person(0, 4), yard.person(30, 0)];
    yard.events.emit('explosion', { position: { x: 0, y: 0.7, z: 0 }, radius: 8, damage: 320, source: yard.world.player });
    expect(near.health).toBe(0);
    expect(near.hits[0]?.impulse.x).toBeGreaterThan(200);
    expect(near.hits[0]?.impulse.y).toBeGreaterThan(150);
    expect(sheltered.health).toBeGreaterThan(50);
    expect(far.hits).toHaveLength(0);
    expect(yard.crimes).toEqual(expect.arrayContaining(['explosion', 'murder']));
  });
});

describe('a golf buggy', () => {
  it('has no doors, bumpers or side windows to lose', () => {
    yard.box([0.5, 1, 0.5], [-0.3, 1, -6]);
    const { vehicle, car } = yard.spawn('golf-buggy');
    const bodies = yard.physics.bodies.len();
    yard.hurt(vehicle.entity, { amount: 30, point: { x: 0.6, y: 1.35, z: 0.1 }, impulse: { x: -7, y: 0, z: 0 } });
    expect(car.panes).toEqual({});
    yard.launch(vehicle, 11);
    yard.run(0.8);
    expect(dent(car, -0.3, 0.5, -vehicle.handling.size.length / 2)).toBeGreaterThan(0.15);
    yard.hurt(vehicle.entity, { amount: 5000, type: 'fire' });
    yard.run(5);
    expect(vehicle.wrecked).toBe(true);
    expect(car.panes).toEqual({ windscreen: 2 });
    expect(yard.physics.bodies.len()).toBe(bodies);
    vehicles.repair(vehicle);
    expect([car.health, vehicle.wrecked]).toEqual([FULL, false]);
  });

  it('protects its driver from no bullet', () => {
    const { vehicle } = yard.spawn('golf-buggy');
    const driver = yard.person(50, 50);
    vehicle.occupants[0] = driver.entity;
    yard.hurt(vehicle.entity, { amount: 30, point: { x: 0.6, y: 1.3, z: 0.22 }, impulse: { x: -7, y: 0, z: 0 } });
    expect(driver.hits).toHaveLength(1);
  });
});
