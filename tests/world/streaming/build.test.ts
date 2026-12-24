import { expect, test } from 'vitest';
import { build, buffersOf } from '../../../src/world/streaming/build.ts';
import { request } from '../../../src/world/streaming/view.ts';
import { buildingRow } from '../../../src/world/buildings/row.ts';
import { generateBuilding } from '../../../src/world/buildings/generate.ts';
import { mergeBuildings } from '../../../src/world/buildings/merge.ts';
import { kit } from '../buildings/kit.ts';

const row = (z: number, length = 30) => buildingRow({ style: 'victorian-terrace', seed: 4, from: [0, z], to: [length, z] });

test('every corner of a mesh with patches knows its patch', () => {
  const patches = [row(0), row(40), [], row(80)];
  for (const level of [2, 3] as const) {
    const { surfaces, caster } = build(request(patches, level), kit);
    expect(caster).toBeUndefined();
    expect(surfaces.map(({ name }) => name)).toEqual(['far']);
    const [far] = surfaces;
    if (!far) throw new Error('no mesh');
    const { centre } = request(patches, level);
    const seen = new Set<number>();
    for (let i = 0; i < far.position.length / 3; i++) {
      const patch = far.tint[i * 4 + 3] ?? -1;
      seen.add(patch);
      const z = (far.position[i * 3 + 2] ?? 0) + centre[2];
      const front = patch === 3 ? 80 : patch * 40;
      expect(Math.abs(z - front)).toBeLessThan(20);
    }
    expect([...seen]).toEqual([0, 1, 3]);
  }
});

test('a mesh fits in its sphere, and its index is as small as it can be', () => {
  const { surfaces, caster } = build(request([row(0)], 0), kit);
  if (!caster) throw new Error('level 0 has no caster');
  for (const { position, index, sphere: [x, y, z, radius] } of [...surfaces, caster]) {
    for (let i = 0; i < position.length; i += 3) {
      expect(Math.hypot((position[i] ?? 0) - x, (position[i + 1] ?? 0) - y, (position[i + 2] ?? 0) - z)).toBeLessThan(radius + 0.001);
    }
    const count = position.length / 3;
    expect(index instanceof Uint16Array).toBe(count <= 65_535);
    let most = 0;
    for (const corner of index) most = Math.max(most, corner);
    expect(most).toBeLessThan(count);
  }
});

test('a worker hands over every array once', () => {
  const buffers = buffersOf(build(request([row(0)], 0), kit));
  expect(new Set(buffers).size).toBe(buffers.length);
  expect(buffers.length).toBeGreaterThan(20);
});

test('only the plain levels can have patches', () => {
  expect(() => build(request([row(0), row(40)], 1), kit)).toThrow('patches');
});

test('the far ring leaves out what is too thin to see, and keeps the outline', () => {
  for (const style of ['bay-terrace', 'semi-detached', 'high-street'] as const) {
    const plots = buildingRow({ style, seed: 4, from: [0, 0], to: [90, 0] });
    const before = mergeBuildings(plots.map((plot) => generateBuilding(plot, 3, kit)), request([plots], 3).centre).get('far');
    const [after] = build(request([plots], 3), kit).surfaces;
    if (!before || !after) throw new Error('no mesh');
    expect(after.index.length / 3 / plots.length, style).toBeLessThan(75);
    expect(after.index.length).toBeLessThan(before.index.length);
    const top = (position: Float32Array): number => position.reduce((most, value, i) => (i % 3 === 1 ? Math.max(most, value) : most), -Infinity);
    expect(top(after.position)).toBeCloseTo(top(before.position), 1);
  }
});
