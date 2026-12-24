import { MeshStandardNodeMaterial } from 'three/webgpu';
import { expect, test } from 'vitest';
import { generateBuilding } from '../../../src/world/buildings/generate.ts';
import { buildingRow } from '../../../src/world/buildings/row.ts';
import { Looks } from '../../../src/world/streaming/looks.ts';
import { Samples } from '../../../src/world/streaming/samples.ts';
import { kit } from '../buildings/kit.ts';

test('every material that a building can have is drawn before play, and then stays unseen', async () => {
  const asked = new Set<string>();
  const looks = new Looks({
    get: (name) => {
      asked.add(name);
      return Promise.resolve(new MeshStandardNodeMaterial());
    },
  });
  const samples = new Samples();
  await samples.load(looks);
  for (const style of ['victorian-terrace', 'high-street', 'warehouse', 'civic-stone', 'industrial-shed'] as const) {
    const plots = buildingRow({ style, seed: 4, from: [0, 0], to: [60, 0] });
    for (const plot of plots) for (const name of generateBuilding(plot, 0, kit).batches.keys()) expect(asked).toContain(name);
  }
  expect(samples.group.children.every(({ visible }) => visible)).toBe(true);
  for (let i = 0; i < 5; i++) samples.update();
  expect(samples.group.visible).toBe(true);
  samples.update();
  expect(samples.group.visible).toBe(false);
  expect(samples.group.children.length).toBeGreaterThan(asked.size);
});
