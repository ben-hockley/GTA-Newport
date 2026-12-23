import { expect, test } from 'vitest';
import type { System } from '../../src/engine/contracts.ts';
import { loadSystems, SystemOrder, SystemRegistry } from '../../src/engine/registry.ts';

const create = (): System => ({ init: () => undefined, dispose: () => undefined });

test('systems run by order, then id, whatever order they were registered in', () => {
  const registry = new SystemRegistry();
  registry.register({ id: 'ui/hud', order: SystemOrder.ui, create });
  registry.register({ id: 'ai/traffic', order: SystemOrder.ai, create });
  registry.register({ id: 'ai/police', order: SystemOrder.ai + 10, create });
  registry.register({ id: 'ai/crowd', order: SystemOrder.ai, create });
  expect(registry.list().map(({ id }) => id)).toEqual([
    'ai/crowd',
    'ai/traffic',
    'ai/police',
    'ui/hud',
  ]);
});

test('mistakes in a registration are reported', () => {
  const registry = new SystemRegistry();
  registry.register({ id: 'ui/hud', order: 0, create });
  expect(() => { registry.register({ id: 'ui/hud', order: 1, create }); }).toThrow('already registered');
  expect(() => { registry.register({ id: 'ui/map', order: NaN, create }); }).toThrow('finite order');
});

test('every *.system.ts file in the game loads', async () => {
  await expect(loadSystems()).resolves.toBeUndefined();
});
