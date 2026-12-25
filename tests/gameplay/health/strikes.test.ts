import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { kindOf, strikeDamage } from '../../../src/gameplay/health/strikes.ts';
import { Street } from './street.ts';

let street: Street;
beforeEach(async () => {
  street = await Street.create();
});
afterEach(() => {
  street.dispose();
});

/** Someone who crosses the road, and a driver who brakes too late. */
function hit(kmh: number, model = 'hatchback'): { health: number; limp: number; high: number; far: number; back: number } {
  const person = street.person(0.3, 0, { heading: 1.5 });
  const car = street.car(0, 2.5 + kmh / 20, kmh, { model, driver: street.world.player });
  const out = { health: 0, limp: 0, high: 0, far: 0, back: Infinity };
  let time = 0;
  street.run(9, () => {
    time += 1 / 60;
    const { damage } = street;
    if (damage.length > 0) car.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: false });
    if (ragdolls.limp(person.entity)) out.limp += 1 / 60;
    if (person.held) out.back = time;
    out.high = Math.max(out.high, street.heights(person.animator)[1]);
    const { x, z } = person.drawn.object.position;
    out.far = Math.max(out.far, Math.hypot(x - 0.3, z));
  });
  out.health = street.health(person.entity).health;
  if (person.held) out.back = Infinity;
  return out;
}

describe('a car that hits someone', () => {
  test('at 15 km/h makes them stagger out of the way', () => {
    const { health, limp, far, back } = hit(15);
    expect(limp).toBe(0);
    expect(health).toBeGreaterThan(90);
    expect(health).toBeLessThan(100);
    expect(far).toBeGreaterThan(1);
    expect(back).toBeLessThan(3);
  });

  test('at 30 km/h knocks them down, and they get up hurt', () => {
    const { health, limp, high, far, back } = hit(30);
    expect(limp).toBeGreaterThan(1);
    expect(health).toBeLessThan(85);
    expect(health).toBeGreaterThan(40);
    expect(far).toBeGreaterThan(3);
    expect(far).toBeLessThan(12);
    expect(high).toBeLessThan(2);
    expect(back).toBeLessThan(8);
  });

  test('at 60 km/h throws them over the bonnet, and they stay down', () => {
    const { health, high, far, back } = hit(60);
    expect(health).toBe(0);
    expect(high).toBeGreaterThan(2);
    expect(far).toBeGreaterThan(14);
    expect(back).toBe(Infinity);
    expect(street.deaths).toMatchObject([{ killer: street.world.player, cause: 'collision' }]);
  });

  test.each(['saloon', 'van'])('does the same as a %s', (model) => {
    expect(hit(30, model).limp).toBeGreaterThan(1);
  });
});

test('hurts more the faster it is, and hardly at walking pace', () => {
  expect(kindOf(1.5)).toBeUndefined();
  expect([15, 30, 60].map((kmh) => kindOf(kmh / 3.6))).toEqual(['stumble', 'fall', 'thrown']);
  expect(strikeDamage(60 / 3.6)).toBeGreaterThan(100);
  // The player lives through one of those.
  expect(strikeDamage(60 / 3.6)).toBeLessThan(200);
});

test('driving over someone again and again is one crime', () => {
  street.person(0, 0);
  street.car(0, 5, 40, { driver: street.world.player });
  street.run(4);
  expect(street.crimes).toEqual(['hitAndRun']);
  expect(street.damage.length).toBeGreaterThan(0);
});

test('leaves alone whoever stands beside, behind or above it', () => {
  street.box([2, 0.1, 2], [0, 4, 0]);
  const folk = [street.person(1.6, 0), street.person(0, 9), street.person(0, 0, { y: 4.1 })];
  street.car(0, 5, 50);
  street.run(2);
  expect(street.damage).toEqual([]);
  expect(folk.some((person) => person.held)).toBe(false);
});

test('the player walks into a parked car unharmed', () => {
  street.car(0, 0, 0);
  street.motor.place({ x: 0, y: 0, z: 5 }, 0);
  street.intent.z = -1;
  street.intent.sprint = true;
  street.run(2);
  expect(street.damage).toEqual([]);
});
