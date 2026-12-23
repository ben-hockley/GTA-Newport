import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { afterEach, expect, test, vi } from 'vitest';
import type { System, World } from '../../src/engine/contracts.ts';
import { Game } from '../../src/engine/game.ts';
import { SystemOrder } from '../../src/engine/registry.ts';
import { GameStateMachine } from '../../src/engine/state.ts';

let game: Game | undefined;

afterEach(() => {
  game?.dispose();
  game = undefined;
});

async function startWith(system: System, order: number = SystemOrder.vehicles): Promise<Game> {
  game = new Game({
    systems: [{ id: 'test', order, create: () => system }],
    state: new GameStateMachine(),
  });
  await game.start();
  game.frame(0);
  return game;
}

/** Boxes that are pushed around, fall and hit each other, with every position written down. */
class Tumble implements System {
  readonly path: number[] = [];
  #bodies: RigidBody[] = [];
  #steps = 0;

  init({ physics }: World): void {
    physics.createCollider(RAPIER.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0));
    this.#bodies = Array.from({ length: 12 }, (_, i) => {
      const body = physics.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation((i % 3) * 0.7, 1 + i * 1.1, (i % 2) * 0.4)
          .setRotation({ x: 0.1 * i, y: 0, z: 0, w: 1 }),
      );
      physics.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5), body);
      return body;
    });
  }

  fixedUpdate(dt: number): void {
    const push = Math.sin(this.#steps++ * dt) * 4 * dt;
    for (const body of this.#bodies) {
      body.applyImpulse({ x: push, y: 0, z: 0 }, true);
      const { x, y, z } = body.translation();
      this.path.push(x, y, z);
    }
  }

  dispose(): void {
    this.#bodies = [];
  }
}

async function tumble(frameTimes: (frame: number) => number, seconds: number): Promise<number[]> {
  const system = new Tumble();
  const current = await startWith(system);
  let time = 0;
  for (let frame = 0; time < seconds * 1000 - 1e-6; frame++) {
    time += frameTimes(frame) * 1000;
    current.frame(time);
  }
  current.dispose();
  return system.path;
}

test('physics gives the same result at 30 and 144 fps, and at an uneven rate', async () => {
  const slow = await tumble(() => 1 / 30, 10);
  const fast = await tumble(() => 1 / 144, 10);
  const uneven = await tumble((frame) => [0.007, 0.021, 0.05][frame % 3] ?? 0, 10);

  expect(slow).toHaveLength(600 * 12 * 3);
  // Not just close: every position in every step is the same number.
  expect(fast).toEqual(slow);
  const shared = Math.min(uneven.length, slow.length);
  expect(shared).toBeGreaterThan(590 * 12 * 3);
  expect(uneven.slice(0, shared)).toEqual(slow.slice(0, shared));
});

test('nothing moves while paused, however long, and play carries on from there', async () => {
  const system = { init: vi.fn(), fixedUpdate: vi.fn(), update: vi.fn(), dispose: vi.fn() };
  const current = await startWith(system);
  current.frame(20);
  expect(system.fixedUpdate).toHaveBeenCalledTimes(1);

  current.state.set('paused');
  current.frame(40);
  current.frame(60);
  expect(system.fixedUpdate).toHaveBeenCalledTimes(1);
  expect(system.update).toHaveBeenLastCalledWith(0, expect.any(Number));

  current.state.set('playing');
  current.frame(80);
  expect(system.fixedUpdate).toHaveBeenCalledTimes(2);
});

test('an hour in another tab costs at most a tenth of a second of simulation', async () => {
  const system = { init: vi.fn(), fixedUpdate: vi.fn(), update: vi.fn(), dispose: vi.fn() };
  const current = await startWith(system);
  current.frame(3_600_000);
  expect(system.fixedUpdate).toHaveBeenCalledTimes(6);
  expect(system.fixedUpdate).toHaveBeenLastCalledWith(1 / 60);
  expect(system.update).toHaveBeenLastCalledWith(0.1, expect.any(Number));
});

test('a step that pauses the game is the last one', async () => {
  const fixedUpdate = vi.fn(() => {
    game?.state.set('paused');
  });
  const current = await startWith({ init: vi.fn(), fixedUpdate, dispose: vi.fn() });
  current.frame(100);
  expect(fixedUpdate).toHaveBeenCalledOnce();
});

test('controls are dead while the player is dead, but the world goes on', async () => {
  let world: World | undefined;
  const fixedUpdate = vi.fn();
  const current = await startWith({
    init: (given) => {
      world = given;
    },
    fixedUpdate,
    dispose: vi.fn(),
  });
  current.input.set('KeyW', 1);
  expect(world?.input.axis('moveY')).toBe(1);
  current.state.set('dead');
  expect(world?.input.axis('moveY')).toBe(0);
  current.frame(20);
  expect(fixedUpdate).toHaveBeenCalledOnce();
  current.state.set('playing');
  expect(world?.input.axis('moveY')).toBe(1);
});

test('systems run in order around the physics step, and stop in reverse', async () => {
  const log: string[] = [];
  const logging = (id: string, order: number) => ({
    id,
    order,
    create: (): System => ({
      init: () => {
        log.push(`init ${id}`);
      },
      fixedUpdate: () => {
        log.push(id);
      },
      dispose: () => {
        log.push(`dispose ${id}`);
      },
    }),
  });
  game = new Game({
    systems: [logging('late', SystemOrder.gameplay), logging('early', SystemOrder.ai)],
    state: new GameStateMachine(),
  });
  await game.start();
  expect(game.timings.systems.map(({ id }) => id)).toEqual([
    'early',
    'engine/physics',
    'late',
    'engine/camera',
  ]);
  game.frame(0);
  game.frame(17);
  game.dispose();
  expect(log).toEqual(['init early', 'init late', 'early', 'late', 'dispose late', 'dispose early']);
});

test('if a system cannot start, those before it are undone', async () => {
  const dispose = vi.fn();
  game = new Game({
    systems: [
      { id: 'a', order: 0, create: () => ({ init: vi.fn(), dispose }) },
      { id: 'b', order: 1, create: () => ({ init: () => Promise.reject(new Error('no')), dispose }) },
    ],
    state: new GameStateMachine(),
  });
  await expect(game.start()).rejects.toThrow('no');
  expect(dispose).toHaveBeenCalledOnce();
});
