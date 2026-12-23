import { expect, test } from 'vitest';
import type { World } from '../../src/engine/contracts.ts';
import { EventBus } from '../../src/engine/events.ts';
import { GameWorld } from '../../src/engine/world.ts';
import { clock, distance, duration, money } from '../../src/ui/format.ts';
import { controlName } from '../../src/ui/pause/controls.ts';
import { Stats } from '../../src/ui/pause/stats.ts';

test('formats for British players', () => {
  expect(clock(17.5)).toBe('17:30');
  expect(clock(17 + 20 / 60)).toBe('17:20');
  expect(clock(0)).toBe('00:00');
  expect(money(1250)).toBe('£1,250');
  expect(distance(95)).toBe('100 yd');
  expect(distance(1609.344)).toBe('1.0 mi');
  expect(duration(3_720)).toBe('1 h 2 min');
});

test('names keys and buttons as they are printed', () => {
  expect(['KeyM', 'ShiftLeft', 'Pad9', 'Space'].map(controlName)).toEqual([
    'M',
    'Left Shift',
    'Menu',
    'Space',
  ]);
});

test('counts only what the player does', () => {
  const world: World = new GameWorld({} as ConstructorParameters<typeof GameWorld>[0]);
  expect(world.events).toBeInstanceOf(EventBus);
  const stats = new Stats(world);
  const position = { x: 0, y: 0, z: 0 };
  world.attach(world.player, 'transform', { position, rotation: { x: 0, y: 0, z: 0, w: 1 } });
  const car = world.createEntity();
  const other = world.createEntity();

  const move = (x: number): void => {
    position.x = x;
    stats.fixedUpdate(1 / 60);
  };
  move(100);
  move(102);
  world.events.emit('vehicleEntered', { vehicle: car, occupant: other, seat: 0 });
  move(103);
  world.events.emit('vehicleEntered', { vehicle: car, occupant: world.player, seat: 0 });
  move(107);
  move(900); // A teleport.
  expect(stats.onFoot).toBe(3);
  expect(stats.driven).toBe(4);
  expect(stats.vehicles).toBe(1);

  world.events.emit('moneyChanged', { balance: 500, previous: 500 });
  world.events.emit('moneyChanged', { balance: 300, previous: 500 });
  expect([stats.earned, stats.spent]).toEqual([0, 200]);

  for (const killer of [world.player, other, null]) {
    world.events.emit('death', { entity: world.createEntity(), killer, cause: 'bullet', position });
  }
  expect(stats.killed).toBe(1);

  stats.dispose();
  world.events.emit('wantedChanged', { level: 3, previous: 0 });
  expect(stats.highestWanted).toBe(0);
});
