import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { police } from '../../../src/engine/police.ts';
import { BURNS_BELOW, type VehiclePaint, type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { CarsOut, objection, respray, store } from '../../../src/gameplay/places/bay.ts';
import { BAYS, CarStore, conditionOf, isWelcome } from '../../../src/gameplay/places/garage.ts';
import { COATS } from '../../../src/gameplay/places/goods.ts';
import { HANDLING } from '../../../src/vehicles/physics/handling.ts';
import { Yard } from '../../vehicles/damage/yard.ts';

let yard: Yard;
let cars: CarStore;
let out: CarsOut;
const paints = new Map<EntityId, VehiclePaint>();
const PLAIN: VehiclePaint = { colour: 0x336699, metallic: 1, dirt: 0.4, plate: 12, smashed: [] };
const count = (): number => cars.bays.filter((car) => car !== undefined).length;

beforeEach(async () => {
  yard = await Yard.create();
  cars = new CarStore();
  out = new CarsOut(cars);
  paints.clear();
  vehicles.painter = {
    read: ({ entity }) => paints.get(entity) ?? PLAIN,
    write: ({ entity }, paint) => { paints.set(entity, paint); },
  };
  vehicles.eject = () => {
    yard.world.each('drivable', (drivable) => {
      const { occupants } = drivable as Vehicle;
      if (occupants[0] === yard.world.player) occupants[0] = null;
    });
  };
  wallet.restore(1000);
});

afterEach(() => {
  yard.dispose();
  vehicles.painter = undefined;
  vehicles.eject = () => undefined;
  vi.restoreAllMocks();
});

/** Something that has been through a lot. */
function wreckish(x = 0): Vehicle {
  const { vehicle, car } = yard.spawn('hatchback', x);
  car.applyDamage({ amount: 50, type: 'explosion', source: null, point: { x, y: 0.6, z: -2 }, impulse: { x: 0, y: 0, z: 900 } });
  vehicle.flat[1] = true;
  paints.set(vehicle.entity, { ...PLAIN, colour: 0xa3130f });
  vehicle.occupants[0] = yard.world.player;
  return vehicle;
}

describe('the lock-up', () => {
  test('gives a car back with its colour and all its damage', () => {
    const vehicle = wreckish();
    const before = vehicles.describe(vehicle);
    expect(before.wear?.health).toBeLessThan(1000);
    expect(before.wear?.dents.some((dent) => dent !== 0)).toBe(true);
    expect(store(yard.world, cars, vehicle)).toBeUndefined();
    expect(vehicles.of(vehicle.entity)).toBeUndefined();
    // As a saved game would keep it.
    const saved: unknown = JSON.parse(JSON.stringify(out.saved));
    const again = new CarStore();
    const next = new CarsOut(again);
    next.restore(saved);
    const back = next.take(0, { x: 10, y: 0, z: 0 }, 0);
    if (!back) return expect.fail();
    yard.run(0.1);
    const after = vehicles.describe(back);
    expect(after.model).toBe('hatchback');
    expect(after.paint).toEqual(before.paint);
    expect(after.wear).toEqual(before.wear);
    expect(back.flat[1]).toBe(true);
    expect(conditionOf(after)).toBe('Flat tyre');
  });

  test('holds four, and leaves the fifth where it is', () => {
    for (let i = 0; i < BAYS; i++) expect(store(yard.world, cars, yard.spawn('hatchback', i * 8).vehicle)).toBeUndefined();
    const fifth = yard.spawn('saloon', 60).vehicle;
    expect(store(yard.world, cars, fifth)).toMatch(/taken/);
    expect(vehicles.of(fifth.entity)).toBeDefined();
    expect(count()).toBe(4);
  });

  test('a car is inside or outside, and never both', () => {
    store(yard.world, cars, wreckish());
    const vehicle = out.take(0, { x: 0, y: 0, z: 0 }, 0);
    if (!vehicle) return expect.fail();
    expect(count()).toBe(0);
    expect(out.take(0, { x: 0, y: 0, z: 0 }, 0)).toBeUndefined();
    // In a saved game it stands in the garage, because the streets are not saved.
    expect(out.saved.filter(Boolean)).toHaveLength(1);
    out.restore(out.saved);
    expect(count()).toBe(1);
    expect(vehicles.of(vehicle.entity)).toBeUndefined();
  });

  test('a car that is left behind goes back, but not from under someone, and not when it is burnt out', () => {
    store(yard.world, cars, wreckish());
    const vehicle = out.take(0, { x: 0, y: 0, z: 0 }, 0);
    if (!vehicle) return expect.fail();
    out.collect(() => false);
    vehicle.occupants[0] = yard.world.player;
    out.collect(() => true);
    expect(count()).toBe(0);
    vehicle.occupants[0] = null;
    out.collect(() => true);
    out.collect(() => true);
    expect(count()).toBe(1);
    const burnt = out.take(0, { x: 0, y: 0, z: 0 }, 0);
    if (!burnt) return expect.fail();
    burnt.wrecked = true;
    out.collect(() => true);
    expect(count()).toBe(0);
  });

  test('refuses what does not fit, burns, is wrecked or has someone else in it', () => {
    expect([...HANDLING.keys()].filter((model) => !isWelcome(model)).sort()).toEqual(['ambulance', 'articulated-lorry', 'box-lorry', 'bus', 'double-decker', 'flatbed', 'police-car', 'trailer']);
    expect(objection(yard.world, yard.spawn('bus').vehicle)).toBeDefined();
    const { vehicle, car } = yard.spawn('hatchback', 20);
    expect(objection(yard.world, vehicle)).toBeUndefined();
    vehicle.occupants[1] = 99 as EntityId;
    expect(objection(yard.world, vehicle)).toMatch(/someone else/);
    vehicle.occupants[1] = null;
    while (car.health > BURNS_BELOW) car.applyDamage({ amount: 60, type: 'collision', source: null, point: vehicle.position, impulse: { x: 0, y: 0, z: 0 } });
    expect(car.health).toBeGreaterThan(0);
    expect(objection(yard.world, vehicle)).toMatch(/burns/);
  });

  test('makes sense of anything that a file says', () => {
    for (const nonsense of [undefined, 5, 'cars', {}, [1, null, { state: { model: 'tank' } }, { state: { model: 'bus' } }]]) {
      cars.restore(nonsense, [...HANDLING.keys()]);
      expect(count()).toBe(0);
    }
    const many = Array.from({ length: 9 }, () => ({ name: 7, state: { model: 'saloon', wear: { health: 'x', flat: [true, 'no'], panes: { a: 1, b: 'c' } } } }));
    cars.restore(many, [...HANDLING.keys()]);
    expect(count()).toBe(4);
    expect(cars.bays[0]).toMatchObject({ name: 'saloon', state: { wear: { health: 1000, flat: [true], panes: { a: 1 } } } });
  });
});

describe('a respray', () => {
  const coat = COATS[2] ?? expect.fail();

  test('paints, repairs, and shakes off the police', () => {
    const vehicle = wreckish();
    const shake = vi.spyOn(police, 'respray').mockReturnValue(true);
    expect(respray(yard.world, vehicle, coat)).toBeUndefined();
    expect(shake).toHaveBeenCalledOnce();
    expect(wallet.balance).toBe(1000 - coat.price);
    expect(paints.get(vehicle.entity)).toMatchObject({ colour: coat.colour, metallic: coat.metallic, plate: 12 });
    expect(vehicles.describe(vehicle).wear).toMatchObject({ health: 1000, flat: [false, false, false, false] });
  });

  test('costs nothing and does nothing when an officer was watching, or without the money', () => {
    const vehicle = wreckish();
    const before = vehicles.describe(vehicle);
    const shake = vi.spyOn(police, 'respray').mockReturnValue(false);
    expect(respray(yard.world, vehicle, coat)).toMatch(/seen you/);
    expect(wallet.balance).toBe(1000);
    shake.mockClear();
    wallet.restore(5);
    expect(respray(yard.world, vehicle, coat)).toMatch(/short/);
    // The search must not end for someone who cannot pay.
    expect(shake).not.toHaveBeenCalled();
    expect(wallet.balance).toBe(5);
    expect(vehicles.describe(vehicle)).toEqual(before);
  });
});
