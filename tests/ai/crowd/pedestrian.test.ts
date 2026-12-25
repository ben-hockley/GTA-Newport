import { afterEach, expect, test } from 'vitest';
import type { Car } from '../../../src/ai/crowd/cars.ts';
import type { Pedestrian } from '../../../src/ai/crowd/pedestrian.ts';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { redLeft, type SignalPhase, signals } from '../../../src/engine/signals.ts';
import { type PoliceCall, witnesses } from '../../../src/engine/witnesses.ts';
import { apart, newport, openStreet, type Street } from './street.ts';

let street: Street;
afterEach(() => { street.dispose(); });

const PLAYER = 5000 as EntityId;
/** Commercial Street, where nothing drives. */
const SHOPS = { x: -66, y: 7.3, z: 275 };
/** The signals by the castle and Old Green. */
const LIGHTS = { x: -10, y: 2, z: 20 };

function shoot(at = SHOPS): void {
  street.world.events.emit('shotFired', { shooter: PLAYER, weapon: 'pistol', origin: at, direction: { x: 0, y: 0, z: 1 }, audibleRadius: 120 });
}

test('people keep to pavements and crossings, wait for the lights and do not walk through each other', async () => {
  street = await openStreet(LIGHTS.x, LIGHTS.z);
  for (let i = 0; i < 80; i++) street.add();
  const { people, town } = street;
  street.run(4);
  const crossed = new Set<Pedestrian>();
  const before = new Map<Pedestrian, number>();
  let [onRoad, tooClose, looks, onRed] = [0, 0, 0, 0];
  street.run(60, () => {
    looks++;
    for (const each of people) {
      if (each.crossing >= 0 && before.get(each) !== each.crossing) {
        crossed.add(each);
        const crossing = newport.crossings[each.crossing];
        if (crossing?.phases !== undefined && each.mode === 'walk' && redLeft(crossing as SignalPhase, signals.seconds) <= 0) onRed++;
      }
      before.set(each, each.crossing);
    }
    if (looks % 15) return;
    for (const [i, each] of people.entries()) {
      // Those far from the player keep to a line instead.
      if (each.mode !== 'walk' || !each.person.solid) continue;
      const ground = town.navigation.nearest(each.position, 'calm');
      if (each.crossing < 0 && (!ground || apart(ground, each.position) > 0.4)) onRoad++;
      for (const other of people.slice(i + 1)) if (other.mode === 'walk' && apart(each.position, other.position) < 0.35) tooClose++;
    }
  });
  expect(crossed.size).toBeGreaterThan(15);
  expect(onRed).toBe(0);
  expect(onRoad).toBe(0);
  expect(tooClose).toBe(0);
});

test('gunfire empties a street within 5 seconds', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  for (let i = 0; i < 80; i++) street.add();
  street.run(2);
  const close = street.people.filter((each) => each.awake && apart(each.position, SHOPS) < 20).map((each) => ({ each, from: apart(each.position, SHOPS) }));
  expect(close.length).toBeGreaterThan(8);
  shoot();
  let nearest = Infinity;
  const apartAll = (): void => {
    for (const [i, a] of street.people.entries()) {
      for (const b of street.people.slice(i + 1)) if ((a.mode === 'cower' && b.mode === 'flee') || (a.mode === 'flee' && b.mode === 'cower')) nearest = Math.min(nearest, apart(a.position, b.position));
    }
  };
  street.run(1.5, apartAll);
  // Nobody strolls on.
  expect(close.filter(({ each }) => each.calm)).toHaveLength(0);
  street.run(3.5, apartAll);
  // Those who run go round those who cower.
  expect(nearest).toBeGreaterThan(0.4);
  const left = close.filter(({ each }) => street.people.includes(each) && each.mode !== 'cower' && apart(each.position, SHOPS) < 20);
  expect(left.length).toBeLessThanOrEqual(close.length * 0.15);
  // Nobody has come to look either, and those who ran are on their feet and not in a wall.
  for (const { position } of street.people) {
    const ground = street.town.navigation.nearest(position, 'free');
    expect(ground && apart(ground, position)).toBeLessThan(0.5);
  }
  // Life goes on after a while.
  street.run(70);
  expect(street.people.filter((each) => each.calm).length).toBeGreaterThan(street.people.length * 0.9);
});

/** A vehicle that comes for someone from the north. */
function drive(at: Pedestrian, speed: number, seconds: number, look?: (car: Car) => void): Car {
  const car: Car = { entity: 6000 as EntityId, x: at.position.x, y: at.position.y, z: at.position.z - speed * 1.5 - 2, ax: 0, az: 1, vx: 0, vz: speed, speed, halfLength: 2.2, halfWidth: 0.9, driver: PLAYER };
  street.town.cars.near.push(car);
  street.run(seconds, () => {
    car.z += speed / 30;
    look?.(car);
  });
  street.town.cars.near.length = 0;
  return car;
}

test('people get out of the way of cars, some of them with a dive', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  const people = Array.from({ length: 30 }, () => street.add());
  street.run(1);
  let safe = 0;
  for (const each of people) {
    if (!street.people.includes(each) || !each.awake) continue;
    const hits: number[] = [];
    drive(each, 9, 3, (car) => {
      // In front of it, and not on the way out of it already.
      if (each.mode !== 'clip' && each.position.z > car.z && street.town.cars.touching(each.position, 0.28, { x: 0, z: 0 })) hits.push(car.z);
    });
    if (hits.length === 0) safe++;
  }
  expect(safe).toBeGreaterThan(people.length * 0.6);
  expect(street.played).toContain('car-dive');
});

test('someone who is knocked down does something about it when they are up again', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  const each = street.add();
  street.run(1);
  const person = each.person as { held: boolean };
  const hurt = (amount: number): void => {
    street.world.get(each.entity, 'damageable')?.applyDamage({ amount, type: 'bullet', source: null, point: { x: each.position.x + 3, y: each.position.y, z: each.position.z }, impulse: { x: 0, y: 0, z: 0 } });
  };
  // The health system takes hold of them first.
  person.held = true;
  hurt(20);
  street.run(1);
  expect(each.mode).toBe('held');
  person.held = false;
  each.person.onRelease?.({ feet: each.position.clone(), heading: 0 });
  expect(each.mode).toBe('flee');
  street.run(1);
  expect(each.speed).toBeGreaterThan(2);
  person.held = true;
  hurt(200);
  street.run(1);
  expect(each.mode).toBe('dead');
});

test('some of those who are hit fight back and others run', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  const people = Array.from({ length: 24 }, () => street.add());
  street.run(1);
  const at = { x: 0, y: 0, z: 0 };
  const modes = new Set<string>();
  for (const each of people) {
    if (!each.awake) continue;
    // Whoever does it stands next to them.
    const foe = street.world.createEntity();
    street.world.attach(foe, 'transform', { position: each.position.clone().add({ x: 1, y: 0, z: 0 }) } as never);
    street.world.get(each.entity, 'damageable')?.applyDamage({ amount: 8, type: 'melee', source: foe, point: each.position, impulse: at });
    modes.add(each.mode);
  }
  expect([...modes].sort()).toEqual(['fight', 'flee']);
  street.run(2);
  expect(street.played.some((clip) => clip === 'punch-left' || clip === 'punch-right')).toBe(true);
});

test('witnesses of a crime call the police once they are safe', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  for (let i = 0; i < 60; i++) street.add();
  street.run(1);
  const calls: PoliceCall[] = [];
  const stop = witnesses.onCall((call) => { calls.push(call); });
  shoot();
  street.run(5);
  expect(calls).toHaveLength(0);
  street.run(45);
  stop();
  expect(calls.length).toBeGreaterThan(0);
  expect(calls[0]).toMatchObject({ crime: 'shooting', offender: PLAYER });
});

test('people hurry on or shelter in the rain, and leave the benches', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  const { town } = street;
  for (let i = 0; i < 12; i++) {
    const goal = town.choose(SHOPS, town.random, [0, 90], false);
    if (goal) street.add().startAt(goal);
  }
  const bench = newport.spots.find(({ kind, at }) => kind === 'sit' && Math.hypot(at[0] - SHOPS.x, at[2] - SHOPS.z) < 90);
  const goal = bench && town.take(bench);
  if (goal) street.add().startAt(goal);
  expect(street.people.some(({ kind }) => kind === 'sit')).toBe(true);
  town.weather = 'heavyRain';
  street.run(5);
  expect(street.people.some(({ kind }) => kind === 'sit')).toBe(false);
  expect(street.people.some(({ sheltered }) => sheltered)).toBe(true);
});

test('people get up from a bench on the side that they face', async () => {
  street = await openStreet(SHOPS.x, SHOPS.z);
  const { town } = street;
  const benches = newport.spots.filter(({ kind, at }) => kind === 'sit' && Math.hypot(at[0] - SHOPS.x, at[2] - SHOPS.z) < 50);
  const sitters = benches.flatMap((bench) => {
    const goal = town.take(bench);
    if (!goal) return [];
    const each = street.add();
    each.startAt(goal);
    return [{ each, goal }];
  });
  expect(sitters.length).toBeGreaterThan(10);
  street.run(0.5);
  town.weather = 'heavyRain';
  const last = new Map(sitters.map(({ each }) => [each, each.position.clone()]));
  street.run(4, () => {
    for (const { each, goal } of sitters) {
      const before = last.get(each);
      if (!before || !street.people.includes(each)) continue;
      const aside = Math.abs((each.position.x - goal.x) * Math.cos(goal.heading) - (each.position.z - goal.z) * Math.sin(goal.heading));
      const ahead = -(each.position.x - goal.x) * Math.sin(goal.heading) - (each.position.z - goal.z) * Math.cos(goal.heading);
      // Beside the bench they may go where they like.
      if (aside < 0.8) expect(ahead).toBeGreaterThan(-0.05);
      expect(apart(before, each.position)).toBeLessThan(0.3);
      before.copy(each.position);
    }
  });
  expect(sitters.every(({ each }) => each.mode !== 'busy' && each.mode !== 'rise')).toBe(true);
});
