import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type BufferGeometry, Matrix4, Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { BUMPERS, choosePaint, LOOKS, LOOSE, type ModelName, MODELS, OPENING } from '../../../src/vehicles/visual/catalogue.ts';
import { BLOCK, createShade, FIRST_WHEEL } from '../../../src/vehicles/visual/material.ts';
import { type Level, LEVELS, readModel, SLOTS } from '../../../src/vehicles/visual/model.ts';
import { canDraw, plateOf, PLATES, registration, SIGNS } from '../../../src/vehicles/visual/plates.ts';
import { jointMatrix } from '../../../src/vehicles/visual/joints.ts';
import { chooseLevel, DISTANCES } from '../../../src/vehicles/visual/renderer.ts';
import { HANDLING } from '../../../src/vehicles/physics/handling.ts';
import { readManifest } from '../../../tools/assets/manifest.ts';
import { version } from '../../../tools/blender/vehicles/build.ts';

const root = new URL('../../../', import.meta.url);
const models = {} as Record<ModelName, Level[]>;
beforeAll(async () => {
  for (const model of MODELS) {
    const data = Uint8Array.from(readFileSync(new URL(`assets/vehicles/${model}.glb`, root)));
    models[model] = readModel((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')).scene, model);
  }
});

const triangles = (geometry: BufferGeometry | undefined): number => (geometry?.getIndex()?.count ?? 0) / 3;
const solid = (model: ModelName, level: number, part: string): BufferGeometry => {
  const found = models[model][level]?.get(part)?.solid;
  if (!found) throw new Error(`${model} has no ${part} at level ${String(level)}`);
  return found;
};

describe.each(MODELS)('%s', (model) => {
  it('stays within its triangles at every level of detail', () => {
    const limits = [40_000, 12_000, 3000, 500];
    expect(models[model]).toHaveLength(LEVELS);
    models[model].forEach((level, i) => {
      const whole = level.get('whole');
      const wheel = level.get('wheel');
      const steer = level.get('steer');
      expect(triangles(whole?.solid) + triangles(whole?.glass) + triangles(steer?.solid) + 4 * triangles(wheel?.solid)).toBeLessThanOrEqual(limits[i] ?? 0);
    });
  });

  it('has a joint for each part that opens, and the other way round', () => {
    const parts = [...(models[model][0]?.keys() ?? [])].filter((name) => !['body', 'whole', 'steer', 'wheel', ...BUMPERS].includes(name));
    expect(parts.toSorted()).toEqual(Object.keys(LOOKS[model].joints).toSorted());
  });

  it('has the size and the wheels that the physics expects', () => {
    const handling = HANDLING.get(model);
    if (!handling) throw new Error('no handling');
    const [body, wheel] = [solid(model, 0, 'whole'), solid(model, 0, 'wheel')];
    body.computeBoundingBox();
    wheel.computeBoundingBox();
    // The wheels of a motorbike stick out at both ends.
    const overWheels = handling.wheelbase + 2 * handling.wheelRadius;
    const size = body.boundingBox?.getSize(new Vector3());
    expect(Math.abs(Math.max(size?.z ?? 0, overWheels) - handling.size.length)).toBeLessThan(0.06);
    expect(wheel.boundingBox?.max.y).toBeCloseTo(handling.wheelRadius, 2);
  });

  it('only uses materials that the shader knows', () => {
    const data = solid(model, 0, 'whole').getAttribute('data');
    for (let i = 0; i < data.count; i++) expect(data.array[i * 4]).toBeLessThan(SLOTS.indexOf('glass'));
  });

  it('swings its doors outwards and its lids upwards', () => {
    const { joints } = LOOKS[model];
    for (const part of OPENING) {
      const joint = joints[part];
      if (!joint) continue;
      const geometry = solid(model, 0, part);
      geometry.computeBoundingBox();
      const middle = geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
      const moved = middle.clone().applyMatrix4(jointMatrix(joint, 1, part.endsWith('right'), new Matrix4()));
      if (part === 'bonnet' || part === 'boot') expect(moved.y).toBeGreaterThan(middle.y + 0.1);
      else expect(Math.abs(moved.x)).toBeGreaterThan(Math.abs(middle.x) + 0.05);
      expect(middle.applyMatrix4(jointMatrix(joint, 0, false, new Matrix4())).distanceTo(geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3())).toBeLessThan(1e-6);
    }
  });
});

describe('levels of detail', () => {
  it('get simpler with distance, and do not flicker at a border', () => {
    expect([0, 20, 50, 500].map((distance) => chooseLevel(distance, -1))).toEqual([0, 1, 2, 3]);
    const border = DISTANCES[0] ?? 0;
    expect(chooseLevel(border + 0.1, 0)).toBe(0);
    expect(chooseLevel(border - 0.1, 1)).toBe(1);
    expect(chooseLevel(border * 1.1, 0)).toBe(1);
    expect(chooseLevel(border * 0.9, 1)).toBe(0);
  });

  it('leave room for every part of a car', () => {
    expect(1 + LOOSE.length).toBeLessThan(FIRST_WHEEL);
    expect(FIRST_WHEEL + 4).toBe(BLOCK);
  });
});

it('the shade under a car leaves the road as it is for the upscaler, which would drag it along otherwise', () => {
  const material = createShade() as ReturnType<typeof createShade> & { movedNode?: unknown };
  expect(material.depthWrite).toBe(false);
  // Without it, `sceneVelocity` takes the sheet to move with the car.
  expect(material.movedNode).toBeDefined();
  expect(material.mrtNode?.has('normal')).toBe(true);
});

describe('number plates', () => {
  const all = Array.from({ length: PLATES }, (_, i) => registration(i));

  it('are all different, and look British', () => {
    expect(new Set(all).size).toBe(PLATES);
    all.forEach((text, i) => {
      expect(text).toMatch(i % 2 === 0 ? /^C[A-Z](0[2-5]|5[1-4]) [A-Z]{3}$/ : /^[J-R]\d{3} [A-Z]{3}$/);
      expect(text).not.toMatch(/[AEIOQUZ]/);
      expect(canDraw(text)).toBe(true);
    });
  });

  it('fit the age of the car', () => {
    expect(registration(plateOf(5, 'prefix'))).toMatch(/^[J-R]\d/);
    expect(registration(plateOf(5, 'current'))).toMatch(/^C/);
    expect(new Set(Array.from({ length: 32 }, (_, car) => plateOf(car, 'prefix'))).size).toBe(32);
  });
});

it('the words on vehicles are in the same order in the scripts and in the game', () => {
  const parts = readFileSync(new URL('tools/blender/vehicles/parts.py', root), 'utf8');
  const listed = /^SIGNS = \[([^\]]*)\]/m.exec(parts)?.[1] ?? '';
  expect([...listed.matchAll(/"([^"]+)"/g)].map(([, name]) => name)).toEqual(SIGNS.map(({ name }) => name));
});

describe('colours', () => {
  it('are the same for a seed, and vary', () => {
    for (const model of MODELS) {
      const chosen = Array.from({ length: 200 }, (_, seed) => choosePaint(LOOKS[model], seed).name);
      expect(chosen).toEqual(Array.from({ length: 200 }, (_, seed) => choosePaint(LOOKS[model], seed).name));
      expect(new Set(chosen).size).toBe(LOOKS[model].colours.length);
    }
  });
});

it('the manifest was updated after the last change to the scripts', () => {
  const vehicles = readManifest().assets.filter(({ source }) => source.type === 'blender' && source.script === 'tools/blender/vehicles/vehicle.py');
  expect(vehicles).toHaveLength(MODELS.length);
  for (const { source } of vehicles) expect(source.type === 'blender' && source.params?.scripts).toBe(version());
});
