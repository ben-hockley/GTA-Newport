import { PerspectiveCamera } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import atlas from '../../../src/world/props/atlas.json' with { type: 'json' };
import { PROP_LIST, PROP_NAMES, propNumber } from '../../../src/world/props/catalogue.ts';
import { type DrawList, PropField } from '../../../src/world/props/field.ts';
import { buildMeshes, DETAILS } from '../../../src/world/props/library.ts';
import { seeded } from '../../../src/world/props/random.ts';
import { dress, type Strip } from '../../../src/world/props/scatter.ts';

const meshes = buildMeshes(PROP_LIST);

const looking = (): PerspectiveCamera => {
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 1500);
  camera.position.set(-2, 1.75, 1);
  camera.lookAt(1, 1.75, -30);
  camera.updateProjectionMatrix();
  return camera;
};

/** Counts the draw calls a frame would need: one for each layer, near and far. */
function countDraws(): DrawList & { batches: Set<string>; clusters: number } {
  return {
    batches: new Set<string>(),
    clusters: 0,
    add(layer, near, _slot, _first, clusters) {
      this.batches.add(`${String(layer)} ${String(near)}`);
      this.clusters += clusters;
    },
  };
}

describe('the props', () => {
  test('there are about 60 kinds of street furniture, besides signs and plants', () => {
    const furniture = PROP_NAMES.filter((name) => !/^(sign|plate|tree|hedge|shrub|ivy|grass|weeds|shard)/.test(name));
    expect(furniture.length).toBeGreaterThanOrEqual(50);
    expect(PROP_NAMES.length).toBeGreaterThanOrEqual(60);
  });

  test('every mesh is finite, stands on the ground and stays within its budget', () => {
    PROP_NAMES.forEach((name, i) => {
      const bounds = [...meshes.bounds.subarray(i * 6, i * 6 + 6)];
      expect(bounds.every(Number.isFinite), name).toBe(true);
      const [, low = 0, , , high = 0] = bounds;
      expect(low, name).toBeGreaterThan(-1);
      expect(high, name).toBeGreaterThan(0);
      const [full = 0, middle = 0, far = 0] = meshes.triangles.subarray(i * DETAILS.length);
      expect(full, name).toBeLessThanOrEqual(name.startsWith('tree') ? 6000 : 2500);
      expect(middle, name).toBeLessThanOrEqual(full);
      expect(far, name).toBeLessThanOrEqual(middle);
      expect(far, name).toBeGreaterThan(0);
    });
  });

  test('things that break need a push that fits their weight', () => {
    for (const name of ['bin-litter', 'cone', 'sign-give-way', 'lamp-street', 'fence-timber', 'bus-shelter-glass'] as const) {
      expect(PROP_LIST[propNumber(name)]?.breaks, name).toBeDefined();
    }
    for (const { breaks, solid } of PROP_LIST) {
      if (!breaks) continue;
      expect(solid.length).toBeGreaterThan(0);
      expect(breaks.mass).toBeGreaterThan(0);
      expect(breaks.speed).toBeGreaterThan(0);
    }
  });

  test('the sign and plant pictures lie inside their sheets', () => {
    for (const [name, [x = -1, y = -1, w = 0, h = 0]] of Object.entries({ ...atlas.signs, ...atlas.plants })) {
      expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= atlas.size && y + h <= atlas.size, name).toBe(true);
    }
  });
});

describe('drawing', () => {
  test('1,000 visible props cost under 60 draw calls', () => {
    const field = new PropField(meshes, () => 0);
    const random = seeded(4);
    const names = PROP_NAMES.filter((name) => name !== 'shard');
    field.add(Array.from({ length: 1200 }, (_, i) => {
      const away = 6 + 40 * Math.sqrt(random());
      const angle = (random() - 0.5) * 1.1;
      return { prop: names[i % names.length] ?? 'cone', x: Math.sin(angle) * away, z: -Math.cos(angle) * away, turn: random() * 6 };
    }));
    const list = countDraws();
    field.collect(looking(), 1, list);
    expect(field.stats.visible).toBeGreaterThanOrEqual(1000);
    // Near ones are drawn once more for each shadow map.
    expect(list.batches.size).toBeLessThanOrEqual(6);
  });

  test('a dressed street shows at least 25 props', () => {
    const line = [[0, 0], [0, -130]] as const;
    const strips = ([1, -1] as const).map((side): Strip => ({ id: 'test', look: 'shops', line, side, offset: 3.65, width: 2.5, against: side === -1 }));
    const field = new PropField(meshes, () => 0);
    field.add(dress(strips).filter(({ prop }) => !/^(weeds|grass)/.test(prop)));
    field.collect(looking(), 1, countDraws());
    expect(field.stats.visible).toBeGreaterThanOrEqual(25);
  });

  test('removed and hidden props are not drawn, and their slots are used again', () => {
    const field = new PropField(meshes, () => 0);
    const [a = -1] = field.add([{ prop: 'cone', x: 0, z: -5, turn: 0 }]);
    const group = field.add([{ prop: 'cone', x: 1, z: -5, turn: 0 }]);
    const visible = (): number => {
      field.collect(looking(), 1, countDraws());
      return field.stats.visible;
    };
    expect(visible()).toBe(2);
    field.hide(a, true);
    expect(visible()).toBe(1);
    field.remove(group);
    expect(visible()).toBe(0);
    expect(field.add([{ prop: 'cone', x: 1, z: -5, turn: 0 }])).toEqual(group);
  });
});
