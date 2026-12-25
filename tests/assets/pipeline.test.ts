import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Document } from '@gltf-transform/core';
import { getBounds } from '@gltf-transform/functions';
import sharp from 'sharp';
import { SphereGeometry } from 'three';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { isCurrent } from '../../tools/assets/build.ts';
import { checkEntries, readManifest, ROOT } from '../../tools/assets/manifest.ts';
import { buildModel, colliderOf, countTriangles, createIo, listLods, sceneOf } from '../../tools/assets/model.ts';
import type { ModelEntry } from '../../tools/assets/schema.ts';
import { checkCommitted, checkFiles, checkModel, ktx2Size } from '../../tools/assets/validate.ts';

const folder = mkdtempSync(path.join(tmpdir(), 'pipeline-'));
afterAll(() => {
  rmSync(folder, { recursive: true });
});

/** A ball two units wide, floating off to one side, described as a 20 cm prop in centimetres. */
const ball: ModelEntry = {
  id: 'ball',
  kind: 'model',
  source: { type: 'blender', script: 'unused' },
  licence: 'original',
  author: 'test',
  scale: 0.1,
  size: [0.2, 0.2, 0.2],
  origin: 'base',
  lods: [{ triangles: 600 }, { triangles: 100 }],
  collider: 'hull',
  textures: { max: 64 },
  output: 'assets/props/ball.glb',
};
let built: Uint8Array;

beforeAll(async () => {
  const sphere = new SphereGeometry(1, 32, 24);
  const document = new Document();
  const buffer = document.createBuffer();
  const attribute = (name: string, type: 'VEC2' | 'VEC3') =>
    document.createAccessor().setType(type).setBuffer(buffer).setArray(sphere.getAttribute(name).array);
  // Not one flat colour: the pipeline turns those into a material colour and drops the texture.
  const stripes = Uint8Array.from({ length: 128 * 128 * 3 }, (_, i) => (i % 48 < 24 ? 200 : 40));
  const image = await sharp(stripes, { raw: { width: 128, height: 128, channels: 3 } }).png().toBuffer();
  const texture = document.createTexture('paint').setImage(image).setMimeType('image/png');
  const primitive = document
    .createPrimitive()
    .setAttribute('POSITION', attribute('position', 'VEC3'))
    .setAttribute('NORMAL', attribute('normal', 'VEC3'))
    .setAttribute('TEXCOORD_0', attribute('uv', 'VEC2'))
    .setIndices(
      document.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(sphere.getIndex()?.array),
    )
    .setMaterial(document.createMaterial('paint').setBaseColorTexture(texture).setMetallicFactor(0.5));
  const node = document.createNode('ball').setMesh(document.createMesh().addPrimitive(primitive)).setTranslation([5, 3, 0]);
  document.createScene().addChild(node);
  const source = path.join(folder, 'ball.glb');
  writeFileSync(source, await (await createIo()).writeBinary(document));
  built = await buildModel(ball, source);
}, 60_000);

test('a source model comes out in metres, on the ground, with LODs and a collider', async () => {
  const scene = sceneOf(await (await createIo()).readBinary(built));
  const lods = listLods(scene);
  expect(lods).toHaveLength(2);
  for (const [i, lod] of lods.entries()) {
    expect(countTriangles(lod)).toBeGreaterThan(0);
    expect(countTriangles(lod)).toBeLessThanOrEqual(ball.lods[i]?.triangles ?? 0);
    const { min, max } = getBounds(lod);
    expect(min[1]).toBeCloseTo(0, 1);
    expect(min[0] + max[0]).toBeCloseTo(0, 1);
  }
  const collider = colliderOf(scene);
  expect(collider?.getExtras()).toEqual({ shape: 'hull' });
  expect(collider?.getMesh()?.listPrimitives()[0]?.getMaterial()).toBeNull();
  expect(await checkModel(ball, built)).toEqual([]);
});

test('textures become KTX2 at no more than the size asked for', async () => {
  const [texture] = (await (await createIo()).readBinary(built)).getRoot().listTextures();
  expect(texture?.getMimeType()).toBe('image/ktx2');
  expect(ktx2Size(texture?.getImage() ?? new Uint8Array())).toEqual([64, 64]);
});

test.each<[string, Partial<ModelEntry>, RegExp]>([
  ['the wrong scale', { size: [20, 20, 20] }, /is 0\.\d+ x .* expected 20\.000/],
  ['a missing LOD', { lods: [{ triangles: 600 }, { triangles: 100 }, { triangles: 10 }] }, /has 2 LODs, expected 3/],
  ['too many triangles', { lods: [{ triangles: 50 }, { triangles: 20 }] }, /over its budget of 50/],
  ['a texture over its limit', { textures: { max: 32 } }, /64x64, over its limit of 32/],
])('the validator fails on %s', async (_, change, problem) => {
  expect((await checkModel({ ...ball, ...change }, built)).join('\n')).toMatch(problem);
});

test('the validator fails on textures over 2K without an exemption, and on files over 25 MB', async () => {
  const header = (size: number, bytes = 64): Uint8Array => {
    const data = new Uint8Array(bytes);
    data.set([0xab, ...new TextEncoder().encode('KTX 20')]);
    new DataView(data.buffer).setUint32(20, size, true);
    new DataView(data.buffer).setUint32(24, size, true);
    return data;
  };
  const material = readManifest().assets.find((asset) => asset.kind === 'material');
  if (!material) throw new Error('the manifest has no material');
  const asset = { ...material, textures: { color: 4096, normal: 1024, orm: 1024 } };
  const files = new Map([
    ['color.ktx2', header(4096)],
    ['normal.ktx2', header(1024)],
    ['orm.ktx2', header(1024, 26 * 1024 * 1024)],
  ]);
  const problems = await checkFiles(asset, files);
  expect(problems).toHaveLength(2);
  expect(problems.join('\n')).toMatch(/orm.ktx2 is 26.0 MB[^]*4096x4096. Over 2048 needs/);
  expect(await checkFiles({ ...asset, textureExemption: 'hero' }, files)).toHaveLength(1);
});

// This is how CI checks every asset, so it must keep reading the real manifest.
test('every committed asset is up to date and follows the rules', async () => {
  const manifest = readManifest();
  expect(checkEntries(manifest)).toEqual([]);
  expect(await checkCommitted(manifest)).toEqual([]);
  for (const asset of manifest.assets) {
    expect(isCurrent(asset), `${asset.id} needs npm run assets`).toBe(true);
  }
}, 60_000);

test('git never changes the bytes of a committed asset', () => {
  const attributes = readFileSync(path.join(ROOT, '.gitattributes'), 'utf8');
  const kinds = new Set(readManifest().assets.flatMap(({ built }) => (built?.files ?? []).map((file) => path.extname(file.path))));
  // JSON is text, which is safe as long as git leaves its line endings alone on Windows.
  expect(attributes).toContain('* text=auto eol=lf');
  kinds.delete('.json');
  for (const kind of kinds) expect(attributes).toContain(`*${kind} binary`);
});
