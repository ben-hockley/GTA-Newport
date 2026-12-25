import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { type LandmarkPlace, problemsOf } from '../../../src/world/landmarks/places.ts';
import { drawn, keyOf } from '../../../src/world/landmarks/slots.ts';
import { countTriangles } from '../../../tools/assets/model.ts';
import { DISTRICTS, districtIds } from '../../../tools/districts/files.ts';
import { modelNames } from '../../../tools/districts/models.ts';
import { readLandmark } from './site.ts';

const lists = districtIds().flatMap((id): [string, unknown][] => {
  const file = `${DISTRICTS}/${id}/landmarks.json`;
  return existsSync(file) ? [[id, JSON.parse(readFileSync(file, 'utf8'))]] : [];
});
const names = modelNames();

test.each(lists)('%s: landmarks.json is right', (_, list) => {
  expect(problemsOf(list, names)).toEqual([]);
});

test('says what is wrong with a list', () => {
  const place = { model: 'centre/castle', at: [0, 0, 0], faces: 0, surface: 'concrete' };
  expect(problemsOf([place], names)).toEqual([]);
  expect(problemsOf({}, names)).toEqual(['it is not a list']);
  expect(problemsOf([{ ...place, model: 'castle' }], names)).toEqual(['1: castle has no file in assets/landmarks/']);
  expect(problemsOf([place, { ...place, at: [0, 0], surface: 'lava' }], names)).toHaveLength(2);
  expect(problemsOf([{ ...place, lamp: { colour: 'red' } }], names)).toHaveLength(1);
  expect(problemsOf([{ ...place, face: 3 }], names)).toEqual(['1: centre/castle has a field that means nothing: face']);
});

describe.each([...new Set(lists.flatMap(([, list]) => (list as LandmarkPlace[]).map(({ model }) => model)))])('%s', (model) => {
  test('has three levels, each lighter than the last, within the budget', async () => {
    const counts = (await readLandmark(model)).levels.map(countTriangles);
    expect(counts).toHaveLength(3);
    expect(counts[0]).toBeLessThan(80_000);
    expect(counts[1]).toBeLessThan(counts[0] ?? 0);
    expect(counts[2]).toBeLessThan(counts[1] ?? 0);
  });

  test('is made only of materials that the game has', async () => {
    const [folder = ''] = model.split('/');
    for (const [level, node] of (await readLandmark(model)).levels.entries()) {
      node.traverse((child) => {
        for (const primitive of child.getMesh()?.listPrimitives() ?? []) {
          const look = drawn(primitive.getMaterial()?.getName() ?? '', level, folder);
          expect(keyOf(look)).toBeTruthy();
          if (look.kind === 'mural') expect(existsSync(`assets/landmarks/${folder}/mural.ktx2`), `${folder} has no mural.ktx2`).toBe(true);
        }
      });
    }
  });
});
