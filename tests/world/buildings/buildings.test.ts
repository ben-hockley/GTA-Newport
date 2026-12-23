import { type Camera, Frustum, Matrix4, Mesh, MeshStandardNodeMaterial, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { street } from '../../../src/dev/buildings/scenes.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../../src/engine/physics.ts';
import { LIBRARY } from '../../../src/render/materials/library.ts';
import { BuildingFactory, BuildingField, distanceTo } from '../../../src/world/buildings/block.ts';
import { type Level, stretch } from '../../../src/world/buildings/builder.ts';
import { addBuildings, solidsOf } from '../../../src/world/buildings/collision.ts';
import { differences, generateBuilding, triangles } from '../../../src/world/buildings/generate.ts';
import { BASE_COLOURS, DEFAULT_LOOK, standIn } from '../../../src/world/buildings/looks.ts';
import { mergeBuildings, placementOf } from '../../../src/world/buildings/merge.ts';
import { setBuildingHour, windowLight } from '../../../src/world/buildings/night.ts';
import { BUILDING_STYLES, type BuildingStyle, type Plot } from '../../../src/world/buildings/plot.ts';
import { buildingRow, LEAST_DIFFERENCES } from '../../../src/world/buildings/row.ts';
import { SIGNS } from '../../../src/world/buildings/signs.ts';
import { kit } from './kit.ts';

const LEVELS = [0, 1, 2, 3] as const;
/** Thousands of buildings take a while on a busy machine. */
const PATIENT = { timeout: 60_000 };
const row = (style: BuildingStyle, seed: number, length = 110): Plot[] => buildingRow({ style, seed, from: [0, 0], to: [length, 0] });
const total = (plots: readonly Plot[], level: Level): number => plots.reduce((sum, plot) => sum + triangles(generateBuilding(plot, level, kit).batches), 0);

test('ten streets of terraces have no two neighbours alike', PATIENT, () => {
  for (let street = 0; street < 10; street++) {
    const plots = row(street % 2 ? 'bay-terrace' : 'victorian-terrace', street);
    expect(plots.length).toBeGreaterThan(15);
    const looks = plots.map((plot) => generateBuilding(plot, 0, kit));
    for (const [i, look] of looks.entries()) {
      const next = looks[i + 1];
      if (!next) continue;
      expect(differences(look.features, next.features), `street ${String(street)}, houses ${String(i)} and ${String(i + 1)}`).toBeGreaterThanOrEqual(LEAST_DIFFERENCES);
      // Not only on paper: the meshes differ in size or colour too.
      const print = ({ batches }: typeof look): string => [...batches].map(([name, { tint }]) => `${name} ${String(tint.length)} ${tint.slice(0, 3).join()}`).join('|');
      expect(print(look)).not.toBe(print(next));
    }
  }
});

test('the same seed always gives the same building, and another seed another', () => {
  for (const style of BUILDING_STYLES) {
    const [plot] = row(style, 3, 40);
    if (!plot) throw new Error(`no plot for ${style}`);
    const [a, b, c] = [plot, plot, { ...plot, seed: plot.seed + 1 }].map((one) => generateBuilding(one, 0, kit));
    expect(b).toEqual(a);
    expect(c?.features).not.toEqual(a?.features);
  }
});

test('every style works at every size, seed and state of repair', PATIENT, () => {
  for (const style of BUILDING_STYLES) {
    for (let seed = 0; seed < 10; seed++) {
      const plot: Plot = { style, seed, x: 0, y: 0, z: 0, turn: 0, width: 4.4 + seed * 3, depth: 7 + (seed % 5) * 4, wear: (seed % 5) / 4, mirror: seed % 2 === 1, joinedLeft: seed % 3 === 0 };
      for (const level of LEVELS) {
        for (const [name, batch] of generateBuilding(plot, level, kit).batches) {
          const count = batch.position.length / 3;
          expect(batch.position.every(Number.isFinite) && batch.normal.every(Number.isFinite) && batch.uv.every(Number.isFinite), `${style} ${String(seed)} ${name}`).toBe(true);
          expect([batch.normal.length / 3, batch.uv.length / 2, batch.tint.length / 3, batch.grime.length]).toEqual([count, count, count, count]);
          expect(Math.max(...batch.index.slice(-300))).toBeLessThan(count);
        }
      }
    }
  }
});

test('each level is much lighter than the one before', () => {
  for (const style of BUILDING_STYLES) {
    const plots = row(style, 5, 100);
    const [near, middle, far, distant] = LEVELS.map((level) => total(plots, level) / plots.length);
    if (near === undefined || middle === undefined || far === undefined || distant === undefined) throw new Error('levels are missing');
    expect(near, style).toBeLessThan(60_000);
    expect(middle, style).toBeLessThan(near * 0.6);
    expect(far, style).toBeLessThan(middle * 0.6);
    expect(distant, style).toBeLessThan(200);
  }
});

test('levels agree on where the windows are, when they are lit and what is solid', () => {
  for (const style of BUILDING_STYLES) {
    const [plot] = row(style, 8, 40);
    if (!plot) throw new Error(`no plot for ${style}`);
    const [near, middle, far] = ([0, 1, 2] as const).map((level) => generateBuilding(plot, level, kit));
    const mask = near?.windows.map(({ group, threshold, width, height }) => ({ group, threshold, width, height }));
    expect(mask?.length, style).toBeGreaterThan(0);
    for (const other of [middle, far]) {
      expect(other?.windows.map(({ group, threshold, width, height }) => ({ group, threshold, width, height })), style).toEqual(mask);
      expect(other?.solids).toEqual(near?.solids);
    }
    expect(solidsOf(plot)).toEqual(near?.solids);
  }
});

test('from a distance a block is one mesh', () => {
  const buildings = row('high-street', 2).map((plot) => generateBuilding(plot, 2, kit));
  expect([...mergeBuildings(buildings, [0, 0, 0]).keys()]).toEqual(['far']);
});

/** Draw calls and triangles of all that a camera or a shadow map would draw. */
function cost(field: BuildingField, camera: Camera, shadows: boolean): { calls: number; triangles: number } {
  camera.updateMatrixWorld();
  const view = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let [calls, triangles] = [0, 0];
  field.object.updateMatrixWorld(true);
  field.object.traverseVisible((object) => {
    if (!(object instanceof Mesh) || (shadows && !object.castShadow)) return;
    const mesh = object as Mesh;
    if (!mesh.intersectsFrustum(view)) return;
    calls++;
    triangles += (mesh.geometry.index?.count ?? 0) / 3;
  });
  return { calls, triangles };
}

/** The sun's three shadow maps in docs/decisions/001-renderer.md: how far off their middles are, and how wide. */
const CASCADES = [[19, 88], [60, 193], [151, 518]] as const;
const sun = (at: Vector3, width: number): OrthographicCamera => {
  const camera = new OrthographicCamera(-width / 2, width / 2, width / 2, -width / 2, 1, 700);
  camera.position.copy(at).add(new Vector3(-0.55, 0.75, 0.6).setLength(350));
  camera.lookAt(at);
  return camera;
};

const plain = { get: () => Promise.resolve(new MeshStandardNodeMaterial()), dispose: () => undefined };

test('a street view keeps well inside the limits of a district, with its shadows', PATIENT, async () => {
  const field = new BuildingField(new BuildingFactory(kit, plain), street('district', 1, 0.45).plots);
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1500);
  const views = [[-60, 1.7, -157, 20, -166], [70, 1.7, -160, -10, -240], [-215, 1.7, -160, 0, -160], [-150, 1.7, -100, 60, -260], [0, 30, 60, 0, -90]] as const;
  for (const [x, y, z, toX, toZ] of views) {
    camera.position.set(x, y, z);
    camera.lookAt(toX, 3, toZ);
    await field.settle(camera);
    const ahead = camera.getWorldDirection(new Vector3());
    const scene = cost(field, camera, false);
    const [near, middle, far] = CASCADES.map(([distance, width]) => cost(field, sun(camera.position.clone().addScaledVector(ahead, distance), width), true));
    if (!near || !middle || !far) throw new Error('unreachable');
    // The second and third map are never drawn in the same frame.
    const worst = (of: 'calls' | 'triangles'): number => scene[of] + near[of] + Math.max(middle[of], far[of]);
    expect(near.calls).toBeGreaterThan(0);
    // A district may use 250 and 1.2 million. Its ground, roads and props need the rest.
    expect(worst('calls')).toBeLessThan(180);
    expect(worst('triangles')).toBeLessThan(1_050_000);
  }
});

test('each building is drawn once, in every kind of view, wherever the camera has been', PATIENT, async () => {
  const plots = row('victorian-terrace', 60);
  const field = new BuildingField(new BuildingFactory(kit, plain), plots);
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 5000);
  const look = async (z: number): Promise<{ calls: number; triangles: number }[]> => {
    camera.position.set(130, 2, z);
    camera.lookAt(130, 2, 0);
    await field.settle(camera);
    return [cost(field, camera, false), cost(field, sun(new Vector3(130, 0, 0), 100), true), cost(field, sun(new Vector3(130, 0, 0), 600), true)];
  };
  const close = await look(-20);
  const away = await look(-250);
  const blocks = field.blocks.length;
  // From afar, one mesh for each block, and so in the wide shadow map even close by.
  expect(away[0]?.calls).toBe(blocks);
  expect(away[2]?.calls).toBe(blocks);
  expect(close[2]).toEqual(away[2]);
  expect(close[0]?.triangles).toBeGreaterThan((away[0]?.triangles ?? 0) * 2);
  expect(await look(-20)).toEqual(close);
  // One thing at a time, as in the game. Never empty, and it ends up the same.
  camera.position.z = -250;
  for (let frame = 0; frame < 400; frame++) {
    field.update(camera);
    expect(cost(field, camera, false).calls).toBeGreaterThan(0);
    await new Promise(setImmediate);
  }
  expect(cost(field, camera, false)).toEqual(away[0]);
  field.dispose();
  expect(field.object.children).toEqual([]);
});

test('distances are to the nearest wall', () => {
  const plot = { style: 'warehouse', seed: 1, x: 10, y: 0, z: 20, turn: 0, width: 12, depth: 18 } as const;
  expect(distanceTo([plot], 10, 15)).toBeCloseTo(5);
  expect(distanceTo([plot], 10, 30)).toBe(0);
  expect(distanceTo([plot], 10, 41)).toBeCloseTo(3);
  expect(distanceTo([plot], 20, 25)).toBeCloseTo(4);
  expect(distanceTo([{ ...plot, turn: Math.PI / 2 }], 31, 20)).toBeCloseTo(3);
});

test('buildings stand on their plots, facing the way they are turned', () => {
  const plot: Plot = { style: 'warehouse', seed: 1, x: 10, y: 5, z: 20, turn: 0, width: 12, depth: 18 };
  expect(placementOf(plot).out.map((v) => v + 0)).toEqual([0, -1]);
  const merged = mergeBuildings([generateBuilding(plot, 2, kit)], [0, 0, 0]).get('far');
  const z = [...(merged?.position ?? [])].filter((_, i) => i % 3 === 2);
  expect(Math.min(...z)).toBeGreaterThan(18.5);
  expect(Math.max(...z)).toBeGreaterThan(37.5);
  expect(Math.max(...z)).toBeLessThan(39.5);
});

test('rows fill their line, follow the ground and do not repeat shop names', () => {
  const plots = buildingRow({ style: 'high-street', seed: 4, from: [0, 0], to: [120, 0], ground: (x) => x * 0.05 });
  const width = plots.reduce((sum, plot) => sum + plot.width, 0);
  expect(width).toBeGreaterThan(120);
  expect(width).toBeLessThan(120.3);
  for (const { x, y, width: own, drop = 0 } of plots) {
    expect(y).toBeGreaterThanOrEqual(x * 0.05);
    expect(y - drop).toBeLessThan((x - own / 2) * 0.05);
  }
  const names = plots.map(({ sign }) => sign);
  expect(new Set(names).size).toBe(names.length);
  expect(names.every((name) => name !== undefined && SIGNS.has(name))).toBe(true);
});

test('bodies hit the front of a building, the right way round', async () => {
  const physics = await createPhysicsWorld();
  addBuildings(physics, [{ style: 'victorian-terrace', seed: 1, x: 30, y: 0, z: 0, turn: Math.PI / 2, width: 5, depth: 8 }]);
  physics.step();
  const hit = new CastHit();
  // At a quarter turn the front faces -x.
  expect(castRay(physics, { x: 0, y: 2.5, z: 0 }, { x: 1, y: 0, z: 0 }, 100, queryGroups('static'), hit)).toBe(true);
  expect(hit.distance).toBeCloseTo(30, 1);
});

test('kit slots and colours match the styles and the material library', () => {
  for (const [name, { near, far = [] }] of kit) for (const { slot } of [...near, ...far]) expect(Object.keys(DEFAULT_LOOK), name).toContain(slot);
  for (const [name, colour] of Object.entries(BASE_COLOURS)) {
    expect(Object.keys(LIBRARY)).toContain(name);
    expect(Object.keys(BASE_COLOURS)).toContain(standIn(name as keyof typeof BASE_COLOURS));
    expect(colour).toMatch(/^#[0-9a-f]{6}$/);
  }
});

test('neighbours differ in every style', () => {
  for (const style of BUILDING_STYLES) {
    const looks = row(style, 6, 150).map((plot) => generateBuilding(plot, 3, kit).features);
    const least = Math.min(...looks.slice(1).map((look, i) => differences(looks[i] ?? new Map<string, string>(), look)));
    expect(least, style).toBeGreaterThanOrEqual(LEAST_DIFFERENCES);
  }
});

test('rows do not repeat a shop name or a front door', () => {
  for (const style of ['concrete-block', 'modern-retail'] as const) {
    const signs = row(style, 1, 100).flatMap((plot) => [...generateBuilding(plot, 3, kit).signs]);
    expect(new Set(signs).size, style).toBe(signs.length);
  }
  const doors = row('victorian-terrace', 1).map((plot) => generateBuilding(plot, 3, kit).features).map((features) => `${features.get('door') ?? ''} ${features.get('door type') ?? ''}`);
  expect(doors.filter((door, i) => door === doors[i + 1])).toEqual([]);
});

test('stretching keeps the margins', () => {
  expect(stretch(0.1, 1, 3, 0.2)).toBeCloseTo(0.1);
  expect(stretch(0.9, 1, 3, 0.2)).toBeCloseTo(2.9);
  expect(stretch(0.5, 1, 3, 0.2)).toBeCloseTo(1.5);
  expect(stretch(1, 1, 0.3, 0.2)).toBeCloseTo(0.3);
});

test('homes light up in the evening and offices by day', () => {
  setBuildingHour(12);
  expect(windowLight.dark.value).toBe(0);
  const [homes, offices] = [windowLight.home.value, windowLight.office.value];
  setBuildingHour(21);
  expect(windowLight.dark.value).toBe(1);
  expect(windowLight.home.value).toBeGreaterThan(homes);
  expect(windowLight.office.value).toBeLessThan(offices);
});
