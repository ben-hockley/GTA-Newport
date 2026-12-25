import { beforeAll, expect, test } from 'vitest';
import { assemble } from '../../../src/characters/appearance/assemble.ts';
import type { KitLevel, KitName } from '../../../src/characters/appearance/kit.ts';
import { createAppearance, ROLES } from '../../../src/characters/appearance/outfits.ts';
import { VERTICES } from '../../../src/characters/people/crowd-mesh.ts';
import { Pool } from '../../../src/characters/people/pool.ts';
import { readKit } from '../appearance/kits.ts';

const kits = {} as Record<KitName, KitLevel[]>;
beforeAll(async () => {
  for (const kit of ['male', 'female', 'player'] as const) kits[kit] = await readKit(kit);
});

test.each([1, 2] as const)('keeps enough room for everyone at level %i', (level) => {
  let [vertices, triangles, people] = [0, 0, 0];
  for (const role of ROLES) {
    for (let seed = 0; seed < 60; seed++) {
      const who = createAppearance(seed, role);
      const pieces = kits[who.kit][level];
      if (!pieces) throw new Error('no such level');
      const { position, index } = assemble(pieces, who);
      vertices = Math.max(vertices, position.length / 3);
      triangles += index.length / 3;
      people++;
    }
  }
  expect(vertices).toBeLessThanOrEqual(VERTICES[level]);
  expect(triangles / people).toBeLessThan(level === 1 ? 3700 : 900);
});

test('a pool hands out each place once, and again when it is given back', () => {
  const pool = new Pool(3);
  expect([pool.take(), pool.take(), pool.take(), pool.take()]).toEqual([0, 1, 2, undefined]);
  pool.give(1);
  expect(pool.left).toBe(1);
  expect(pool.take()).toBe(1);
});
