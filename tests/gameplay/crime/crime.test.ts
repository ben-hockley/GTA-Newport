import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { EntityId, System, Vec3 } from '../../../src/engine/contracts.ts';
import type { CrimeType, WantedLevel } from '../../../src/engine/events.ts';
import { type Officer, police } from '../../../src/engine/police.ts';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { systems } from '../../../src/engine/registry.ts';
import { gameState } from '../../../src/engine/state.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { armoury } from '../../../src/engine/weapons.ts';
import { witnesses } from '../../../src/engine/witnesses.ts';
import '../../../src/gameplay/crime/crime.system.ts';
import { RELEASE } from '../../../src/gameplay/crime/custody.ts';
import { LEVELS } from '../../../src/gameplay/crime/rules.ts';
import { DT, Street } from '../health/street.ts';

let street: Street;
let crime: System;
let input: { moveX: number; accelerate: number; aim: boolean };
let levels: WantedLevel[];
let areas: (number | null)[];
let leave: (() => void)[];

beforeEach(async () => {
  if (gameState.current === 'boot') gameState.set('loading');
  gameState.set('playing');
  street = await Street.create();
  input = { moveX: 0, accelerate: 0, aim: false };
  Object.assign(street.world.input, {
    axis: (axis: string) => (axis === 'moveX' ? input.moveX : axis === 'accelerate' ? input.accelerate : 0),
    held: (action: string) => action === 'aim' && input.aim,
    pressed: () => false,
    released: () => false,
  });
  // The clip is only for the eye.
  vi.spyOn(street.player.animator, 'play').mockImplementation(() => undefined);
  [levels, areas, leave] = [[], [], []];
  street.world.events.on('wantedChanged', ({ level }) => levels.push(level));
  street.world.events.on('searchAreaChanged', ({ area }) => areas.push(area?.radius ?? null));
  const definition = systems.list().find(({ id }) => id === 'gameplay/crime');
  if (!definition) throw new Error('no crime');
  crime = definition.create();
  await crime.init(street.world);
});

afterEach(() => {
  for (const each of leave) each();
  crime.dispose();
  street.dispose();
  vi.restoreAllMocks();
  gameState.set('playing');
});

function run(seconds: number): void {
  street.run(seconds, () => {
    crime.fixedUpdate?.(DT);
    crime.update?.(DT, 1);
  });
}

const me = (): Readonly<Vec3> => street.motor.body.position;

function stand(x: number, z: number): void {
  street.motor.place({ x, y: 0, z }, 0);
  run(DT);
}

function officer(x: number, z: number, { sees = true, onFoot = true } = {}): Officer & { looks: boolean; position: Vec3; awake: boolean } {
  const person = street.person(x, z, { role: 'police' });
  const each = { entity: person.entity, position: { x, y: 0, z }, awake: true, onFoot, looks: sees, sees: () => each.looks };
  leave.push(police.join(each));
  return each;
}

function commit(type: CrimeType, victim: EntityId | null = null): void {
  street.world.events.emit('crime', { type, offender: street.world.player, victim, position: { ...me() } });
}

function call(type: CrimeType, position: Readonly<Vec3> = { ...me() }): void {
  witnesses.call({ caller: 99 as EntityId, crime: type, offender: street.world.player, position });
}

describe('who notices', () => {
  test('nobody: a crime that nobody sees changes nothing, whatever it is', () => {
    const blind = officer(70, 60, { sees: false });
    for (const type of ['assault', 'murder', 'shooting', 'explosion', 'vehicleTheft', 'hitAndRun', 'propertyDamage', 'robbery'] as const) {
      commit(type);
      run(0.5);
    }
    street.hurt(street.person(65, 60).entity, { amount: 500, source: street.world.player });
    run(1);
    // Someone who looks round later has not seen it either.
    blind.looks = true;
    run(3);
    expect(police.level).toBe(0);
    expect(levels).toEqual([0]);
    expect(areas).toEqual([null]);
  });

  test('an officer who sees it, at once', () => {
    officer(80, 60);
    commit('vehicleTheft');
    run(DT);
    expect(police.level).toBe(1);
    expect(police.seen).toBe(true);
    expect(areas.at(-1)).toBe(LEVELS[1].radius);
  });

  test('a witness, once their call is through, and only once for each crime', () => {
    commit('shooting');
    run(8);
    expect(police.level).toBe(0);
    call('shooting');
    run(DT);
    expect(police.level).toBe(1);
    expect(police.seen).toBe(false);
    for (let i = 0; i < 5; i++) call('shooting');
    run(DT);
    expect(police.level).toBe(1);
  });

  test('someone who is killed by a car is a murder, though only a hit and run was told', () => {
    officer(80, 60);
    street.hurt(street.person(65, 60).entity, { amount: 500, source: street.world.player, type: 'collision' });
    run(DT);
    expect(police.level).toBe(2);
  });

  test('an officer who is hit, though nobody looks', () => {
    const { entity } = officer(62, 60, { sees: false });
    commit('assault', entity);
    run(DT);
    expect(police.level).toBe(2);
  });

  test('others are not the player', () => {
    officer(80, 60);
    street.world.events.emit('crime', { type: 'murder', offender: 50 as EntityId, victim: null, position: me() });
    run(DT);
    expect(police.level).toBe(0);
  });

  test('a guard reports a trespasser: one star, and no more for staying', () => {
    for (let i = 0; i < 20; i++) {
      police.report('trespass', me());
      run(0.5);
    }
    expect(police.level).toBe(1);
  });
});

test('all six levels can be reached by what the player does, and escaped', () => {
  officer(80, 60).looks = true;
  const reached = new Set<number>();
  for (let i = 0; i < 40 && police.level < 6; i++) {
    commit(i === 0 ? 'vehicleTheft' : 'murder', (1000 + i) as EntityId);
    run(DT);
    reached.add(police.level);
  }
  expect([...reached]).toEqual([1, 2, 3, 4, 5, 6]);
  leave.splice(0).forEach((each) => { each(); });
  for (const level of [6, 5, 4, 3, 2, 1] as const) {
    police.raise(level);
    expect(police.level).toBe(level);
    stand(me().x > 0 ? me().x - LEVELS[level].radius - 5 : me().x + LEVELS[level].radius + 5, 60);
    run(LEVELS[level].escape + 1.5);
    expect(police.level, `${String(level)} stars`).toBe(0);
  }
  expect(areas.at(-1)).toBeNull();
}, 60_000);

describe('changing car', () => {
  const sit = (vehicle: EntityId): void => { street.world.events.emit('vehicleEntered', { vehicle, occupant: street.world.player, seat: 0 }); };

  test('unseen, officers know the player only from close by', () => {
    const car = street.car(60, 60, 0);
    const guard = officer(90, 60, { sees: false });
    police.raise(2);
    sit(car.entity);
    run(1);
    guard.looks = true;
    run(1);
    expect(police.vehicle).toBeUndefined();
    expect(police.seen).toBe(false);
    guard.position.x = 70;
    run(1);
    expect(police.seen).toBe(true);
    expect(police.vehicle).toBe(car.entity);
    // Now they look for this one.
    guard.position.x = 90;
    run(1);
    expect(police.seen).toBe(true);
  });

  test('in front of an officer, it does not help', () => {
    const car = street.car(60, 60, 0);
    officer(90, 60);
    police.raise(2);
    run(1);
    sit(car.entity);
    run(2);
    expect(police.vehicle).toBe(car.entity);
    expect(police.seen).toBe(true);
  });

  test('the police look for a car whose theft was seen', () => {
    const car = street.car(60, 60, 0);
    commit('vehicleTheft');
    sit(car.entity);
    call('vehicleTheft');
    expect(police.vehicle).toBe(car.entity);
  });

  test('a respray ends it, if nobody was watching', () => {
    const guard = officer(80, 60);
    police.raise(3);
    run(1);
    expect(police.respray()).toBe(false);
    guard.looks = false;
    run(4);
    expect(police.respray()).toBe(false);
    run(1.5);
    expect(police.respray()).toBe(true);
    run(DT);
    expect(levels.at(-1)).toBe(0);
  });
});

describe('arrest', () => {
  test('standing still near an officer puts the hands up, and moving takes them down again', () => {
    officer(67, 60);
    police.raise(1);
    run(2);
    expect(police.surrendering).toBe(true);
    input.aim = true;
    run(DT);
    expect(police.surrendering).toBe(false);
    run(5);
    expect(police.surrendering).toBe(false);
    expect(gameState.current).toBe('playing');
  });

  test('hands up next to an officer: fined and let go outside without their weapons', () => {
    street.box([20, 0.5, 20], [RELEASE.x, -0.5, RELEASE.z]);
    wallet.earn(1000);
    const before = wallet.balance;
    const take = vi.spyOn(armoury, 'take');
    officer(61.5, 60);
    police.raise(2);
    let seconds = 0;
    while (gameState.current === 'playing' && seconds < 10) {
      run(DT);
      seconds += DT;
    }
    expect(gameState.current).toBe('arrested');
    expect(seconds).toBeLessThan(3.5);
    // Crimes count no more, such as a fire that still burns.
    commit('murder', 1234 as EntityId);
    run(6);
    expect(gameState.current).toBe('playing');
    expect(wallet.balance).toBe(before - 100);
    expect(take).toHaveBeenCalledExactlyOnceWith();
    expect(Math.hypot(me().x - RELEASE.x, me().z - RELEASE.z)).toBeLessThan(1);
    expect(levels.at(-1)).toBe(0);
    // Someone who saw it and calls only now is too late.
    call('murder', { x: 60, y: 0, z: 60 });
    expect(police.level).toBe(0);
  });

  test('knocked down next to an officer', () => {
    officer(62, 60);
    police.raise(1);
    input.moveX = 1;
    run(3);
    expect(gameState.current).toBe('playing');
    ragdolls.drop(street.world.player, {});
    run(1.2);
    expect(gameState.current).toBe('arrested');
    run(8);
  });

  test('in a car that has stopped beside an officer on foot', () => {
    const car = street.car(60, 60, 0);
    expect(vehicles.of(car.entity)).toBe(car);
    const guard = officer(62, 60, { onFoot: false });
    police.raise(1);
    street.world.events.emit('vehicleEntered', { vehicle: car.entity, occupant: street.world.player, seat: 0 });
    run(4);
    expect(gameState.current).toBe('playing');
    Object.assign(guard, { onFoot: true });
    input.accelerate = 1;
    run(4);
    expect(gameState.current).toBe('playing');
    input.accelerate = 0;
    run(3);
    expect(gameState.current).toBe('arrested');
    run(8);
  });

  test('not by officers who are down, far away or not looking for anyone', () => {
    officer(62, 60).awake = false;
    officer(90, 60);
    run(4);
    expect(police.surrendering).toBe(false);
    police.raise(1);
    run(4);
    expect(gameState.current).toBe('playing');
  });
});

describe('a deputy', () => {
  let resign: () => void;
  beforeEach(() => { resign = police.deputise(); });
  afterEach(() => { resign(); });

  test('is not wanted, whatever they do and whoever sees or reports it', () => {
    const { entity } = officer(80, 60);
    for (const type of ['assault', 'murder', 'shooting', 'explosion', 'vehicleTheft', 'hitAndRun', 'propertyDamage', 'robbery'] as const) {
      commit(type);
      commit(type, entity);
      call(type);
      run(0.5);
    }
    street.hurt(street.person(65, 60).entity, { amount: 500, source: street.world.player });
    police.report('robbery', me());
    police.raise(3);
    run(1);
    expect(police.level).toBe(0);
    expect(levels).toEqual([0]);
  });

  test('is forgiven what they did before', () => {
    resign();
    officer(80, 60);
    commit('shooting');
    police.raise(3);
    run(DT);
    expect(police.level).toBe(3);
    resign = police.deputise();
    run(1);
    expect(levels.at(-1)).toBe(0);
    expect(areas.at(-1)).toBeNull();
  });

  test('is not called to account afterwards, except for what they do then', () => {
    commit('shooting');
    // Nobody but the caller knows of this one.
    call('assault');
    police.report('trespass', me());
    run(1);
    resign();
    officer(80, 60);
    call('shooting');
    call('assault');
    police.report('trespass', me());
    run(1);
    expect(police.level).toBe(0);
    commit('murder', 1234 as EntityId);
    run(DT);
    expect(police.level).toBeGreaterThan(0);
  });
});

test('death ends the search', () => {
  police.raise(4);
  run(DT);
  street.hurt(street.world.player, { amount: 900 });
  expect(gameState.current).toBe('dead');
  gameState.set('playing');
  run(DT);
  expect(levels).toEqual([4, 0]);
});
