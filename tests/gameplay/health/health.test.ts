import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DamageHit } from '../../../src/engine/contracts.ts';
import { health } from '../../../src/engine/health.ts';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { gameState } from '../../../src/engine/state.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import { wallet } from '../../../src/engine/wallet.ts';
import { DROP, FEE, titleOf } from '../../../src/gameplay/health/respawn.ts';
import { Street } from './street.ts';

let street: Street;
beforeEach(async () => {
  street = await Street.create();
});
afterEach(() => {
  street.dispose();
});

const lost = (hit: Partial<DamageHit> & { amount: number }, who = street.person(0, 0).entity): number => {
  const before = street.health(who).health;
  street.hurt(who, hit);
  return before - street.health(who).health;
};

describe('damage', () => {
  test('counts most in the head and least in the arms', () => {
    expect((['head', 'torso', 'arm', 'leg'] as const).map((bodyPart) => lost({ amount: 20, bodyPart }))).toEqual([80, 20, 12, 14]);
    expect(lost({ amount: 20, bodyPart: 'head' }, street.world.player)).toBe(40);
    // A car hits all of someone.
    expect(lost({ amount: 20, bodyPart: 'leg', type: 'collision' })).toBe(20);
  });

  test('is stopped by a vest first, but not in the head, by a fall or by a fire', () => {
    const { entity } = street.person(0, 0, { role: 'police' });
    expect(street.health(entity).armour).toBe(50);
    expect(lost({ amount: 40 }, entity)).toBe(0);
    expect(lost({ amount: 40 }, entity)).toBe(30);
    health.protect(entity, 500);
    expect(street.health(entity).armour).toBe(100);
    expect(lost({ amount: 5, bodyPart: 'head' }, entity)).toBe(20);
    expect(lost({ amount: 10, type: 'fall' }, entity)).toBe(10);
    expect(lost({ amount: 10, type: 'fire' }, entity)).toBe(10);
    expect(street.health(entity).armour).toBe(100);
  });

  test('from a fire counts once at a time, however many parts of someone burn', () => {
    const { entity } = street.person(0, 0);
    for (let i = 0; i < 11; i++) street.hurt(entity, { amount: 5, type: 'fire' });
    expect(street.health(entity).health).toBe(95);
    street.run(0.25);
    street.hurt(entity, { amount: 5, type: 'fire' });
    expect(street.health(entity).health).toBe(90);
  });

  test('is told to everyone, and death only once', () => {
    const { entity } = street.person(0, 0);
    const { player } = street.world;
    street.hurt(entity, { amount: 60, source: player });
    street.hurt(entity, { amount: 60, source: player });
    street.hurt(entity, { amount: 60, source: player });
    expect(street.damage).toEqual([{ target: entity, type: 'bullet', lost: 60 }, { target: entity, type: 'bullet', lost: 40 }]);
    expect(street.deaths).toEqual([{ entity, killer: player, cause: 'bullet' }]);
    health.heal(entity, 50);
    expect(street.health(entity).health).toBe(0);
  });

  test('the player gets all of their health back in peace, but no armour, and being hurt again restarts the wait', () => {
    const { player } = street.world;
    const body = street.health(player);
    health.protect(player, 30);
    street.hurt(player, { amount: 180 });
    expect([body.health, body.armour]).toEqual([50, 0]);
    street.run(6);
    street.hurt(player, { amount: 10 });
    street.run(6.9);
    expect(body.health).toBe(40);
    street.run(20);
    expect(body.health).toBeGreaterThan(100);
    expect(body.health).toBeLessThan(130);
    street.run(25);
    expect([body.health, body.armour]).toEqual([200, 0]);
  });

  test('the player recovers at the wheel as well', () => {
    const { player } = street.world;
    street.car(0, 0, 0, { driver: player });
    street.hurt(player, { amount: 20 });
    street.run(13);
    expect(street.health(player).health).toBe(200);
  });

  test('nobody else recovers, and neither do the dead', () => {
    const [hurt, dead] = [street.person(0, 0), street.person(5, 0)];
    street.hurt(hurt.entity, { amount: 40 });
    street.hurt(dead.entity, { amount: 100 });
    street.run(15);
    expect([street.health(hurt.entity).health, street.health(dead.entity).health]).toEqual([60, 0]);
    const { player } = street.world;
    // Dead, but before the game brings them back.
    street.hurt(player, { amount: 500 });
    street.run(1);
    health.heal(player, 50);
    expect(street.health(player).health).toBe(0);
  });
});

describe('a body', () => {
  const push = (x: number): { impulse: { x: number; y: number; z: number } } => ({ impulse: { x, y: 0, z: 0 } });

  test('flinches at a fist, and falls from a bat', () => {
    const [a, b] = [street.person(0, 0), street.person(5, 0)];
    street.hurt(a.entity, { amount: 14, type: 'melee', bodyPart: 'head', ...push(60) });
    street.hurt(b.entity, { amount: 46, type: 'melee', ...push(260) });
    expect([a.held, a.animator.isPlaying('hit-head')]).toEqual([false, true]);
    expect(ragdolls.limp(b.entity)).toBe(true);
    street.run(7);
    expect(b.held).toBe(false);
    expect(b.ready).toBe(false);
  });

  test('falls from a shotgun close by, and not from as many bullets one after another', () => {
    const [a, b] = [street.person(0, 0, { role: 'armedPolice' }), street.person(5, 0, { role: 'armedPolice' })];
    for (let i = 0; i < 9; i++) street.hurt(a.entity, { amount: 9, ...push(16) });
    for (let i = 0; i < 9; i++) {
      street.hurt(b.entity, { amount: 9, ...push(16) });
      street.run(0.2);
    }
    expect(ragdolls.limp(a.entity)).toBe(true);
    expect(ragdolls.limp(b.entity)).toBe(false);
  });

  test('stays down when dead, and can still be pushed', () => {
    const person = street.person(0, 0);
    street.hurt(person.entity, { amount: 100, ...push(7) });
    street.run(8);
    expect([person.held, ragdolls.limp(person.entity)]).toEqual([true, true]);
    expect(street.heights(person.animator)[1]).toBeLessThan(0.6);
  });

  test('drowns in the river, unless it is the player, who swims', () => {
    street.box([20, 2, 20], [200, 3, 0], { layer: 'water' });
    const person = street.person(200, 0, { y: 6 });
    ragdolls.drop(person.entity, {});
    street.run(4);
    expect(ragdolls.wet(person.entity)).toBe(true);
    street.run(4);
    expect(street.deaths).toMatchObject([{ entity: person.entity, cause: 'drowning' }]);
  });

  test('is hurt when it lands from high up', () => {
    const [low, high] = [street.person(0, 0, { y: 1 }), street.person(5, 0, { y: 15 })];
    for (const { entity } of [low, high]) ragdolls.drop(entity, {});
    street.run(4);
    expect(street.health(low.entity).health).toBe(100);
    expect(street.health(high.entity).health).toBe(0);
    expect(street.deaths).toMatchObject([{ entity: high.entity, cause: 'fall' }]);
  });

  test('is forgotten when its owner takes it away', () => {
    const person = street.person(0, 0);
    street.hurt(person.entity, { amount: 100 });
    street.run(0.5);
    street.folk.length = 0;
    person.dispose();
    street.run(0.1);
    expect(ragdolls.limp(person.entity)).toBe(false);
    expect(street.world.physics.impulseJoints.len()).toBe(0);
  });
});

describe('the death of the player', () => {
  beforeEach(() => {
    if (gameState.current === 'boot') {
      gameState.set('loading');
      gameState.set('playing');
    }
  });

  test('ends in under 6 seconds, outside the station, with a fee', () => {
    // The street of this test has no hill.
    street.box([20, 0.5, 20], [DROP.x, -0.5, DROP.z]);
    const { player } = street.world;
    const eject = vi.spyOn(vehicles, 'eject');
    street.step();
    const before = wallet.balance;
    expect(street.money).toEqual([before]);
    street.hurt(player, { amount: 500, impulse: { x: 5, y: 0, z: 0 } });
    expect(gameState.current).toBe('dead');
    expect(ragdolls.limp(player)).toBe(true);
    let seconds = 0;
    while (gameState.current !== 'playing' && seconds < 20) {
      street.step();
      seconds += 1 / 60;
    }
    expect(seconds).toBeLessThan(6);
    expect(street.health(player).health).toBe(200);
    expect(street.player.held).toBe(false);
    const { x, z } = street.motor.body.position;
    expect(Math.hypot(x - DROP.x, z - DROP.z)).toBeLessThan(1);
    expect(wallet.balance).toBe(before - FEE);
    expect(street.money).toEqual([before, before - FEE]);
    expect(eject).toHaveBeenCalledOnce();
    // And it can happen again.
    street.hurt(player, { amount: 500 });
    expect(gameState.current).toBe('dead');
    street.run(6);
    expect(gameState.current).toBe('playing');
  });

  test('costs no more than the player has', () => {
    wallet.charge(10_000);
    expect(wallet.balance).toBe(0);
    expect(wallet.charge(FEE)).toBe(0);
    expect(wallet.spend(1)).toBe(false);
    wallet.earn(200);
    expect(wallet.spend(150)).toBe(true);
    expect(wallet.balance).toBe(50);
  });

  test('has words for how it came about', () => {
    expect(new Set((['bullet', 'collision', 'drowning', 'fall', 'fire'] as const).map(titleOf)).size).toBe(5);
  });
});
