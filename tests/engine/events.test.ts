import { expect, test, vi } from 'vitest';
import type { EntityId, System, World } from '../../src/engine/contracts.ts';
import { EventBus, type GameEvents } from '../../src/engine/events.ts';
import { SystemOrder, SystemRegistry } from '../../src/engine/registry.ts';

test('two systems communicate only through the event bus', async () => {
  const player = 1 as EntityId;
  const pedestrian = 2 as EntityId;

  // Neither class knows about the other. They share only the bus in `World`.
  class Offender implements System {
    #world: World | undefined;
    #stopped = false;
    readonly #subscriptions: (() => void)[] = [];
    init(world: World): void {
      this.#world = world;
      this.#subscriptions.push(
        world.events.on('wantedChanged', ({ level }) => (this.#stopped = level > 0)),
      );
    }
    fixedUpdate(): void {
      if (this.#stopped) return;
      this.#world?.events.emit('crime', {
        type: 'assault',
        offender: player,
        victim: pedestrian,
        position: { x: 5, y: 0, z: -60 },
      });
    }
    dispose(): void {
      for (const unsubscribe of this.#subscriptions) unsubscribe();
    }
  }

  class Wanted implements System {
    #unsubscribe: (() => void) | undefined;
    init({ events }: World): void {
      this.#unsubscribe = events.on('crime', () => {
        events.emit('wantedChanged', { level: 1, previous: 0 });
      });
    }
    dispose(): void {
      this.#unsubscribe?.();
    }
  }

  const registry = new SystemRegistry();
  registry.register({ id: 'test/wanted', order: SystemOrder.gameplay, create: () => new Wanted() });
  registry.register({ id: 'test/offender', order: SystemOrder.ai, create: () => new Offender() });

  const events = new EventBus();
  const crimes: GameEvents['crime'][] = [];
  const levels: number[] = [];
  events.on('crime', (crime) => crimes.push(crime));
  events.on('wantedChanged', ({ level }) => levels.push(level));

  const running = registry.list().map(({ create }) => create());
  for (const system of running) await system.init({ events, player } as World);
  for (let step = 0; step < 3; step++) for (const system of running) system.fixedUpdate?.(1 / 60);

  // The crime reached one system, and its answer stopped the other from committing a second.
  expect(crimes).toHaveLength(1);
  expect(crimes[0]).toMatchObject({ offender: player, victim: pedestrian });
  expect(levels).toEqual([1]);

  for (const system of running) system.dispose();
  events.emit('crime', { type: 'murder', offender: player, victim: null, position: { x: 0, y: 0, z: 0 } });
  expect(levels).toEqual([1]);
});

test('handlers run in the order they subscribed, and only for their event', () => {
  const events = new EventBus();
  const calls: string[] = [];
  events.on('moneyChanged', ({ balance }) => calls.push(`a ${String(balance)}`));
  events.on('moneyChanged', ({ balance }) => calls.push(`b ${String(balance)}`));
  events.on('timeChanged', () => calls.push('time'));
  events.emit('moneyChanged', { balance: 20, previous: 0 });
  expect(calls).toEqual(['a 20', 'b 20']);
});

test('handlers can subscribe and unsubscribe during an emit', () => {
  const events = new EventBus();
  const removed = vi.fn();
  const added = vi.fn();
  const last = vi.fn();
  const stopFirst = events.on('timeChanged', () => {
    stopFirst();
    stopRemoved();
    events.on('timeChanged', added);
  });
  const stopRemoved = events.on('timeChanged', removed);
  events.on('timeChanged', last);

  events.emit('timeChanged', { hours: 12, day: 0 });
  expect(removed).not.toHaveBeenCalled();
  expect(added).not.toHaveBeenCalled();
  expect(last).toHaveBeenCalledTimes(1);

  events.emit('timeChanged', { hours: 13, day: 0 });
  expect(added).toHaveBeenCalledTimes(1);
  expect(last).toHaveBeenCalledTimes(2);
});
