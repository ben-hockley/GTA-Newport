import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { getBounds } from '@gltf-transform/functions';
import { ROOT, sha256 } from './manifest.ts';
import { colliderOf, countTriangles, createIo, listLods, sceneOf } from './model.ts';
import { LIMITS, type AssetEntry, type Manifest, type MaterialEntry, type ModelEntry } from './schema.ts';

const round = (value: number): string => value.toFixed(3);

/** Reads the size from a KTX2 header. */
export function ktx2Size(data: Uint8Array): [width: number, height: number] | undefined {
  if (data.length < 28 || String.fromCharCode(...data.subarray(1, 7)) !== 'KTX 20') return undefined;
  const header = new DataView(data.buffer, data.byteOffset);
  return [header.getUint32(20, true), header.getUint32(24, true)];
}

function checkTexture(name: string, data: Uint8Array, limit: number, asset: AssetEntry): string[] {
  const size = ktx2Size(data);
  if (!size) return [`${name} is not a KTX2 texture`];
  const [width, height] = size;
  const problems: string[] = [];
  const pixels = `${String(width)}x${String(height)}`;
  if (Math.max(width, height) > limit) problems.push(`${name} is ${pixels}, over its limit of ${String(limit)}`);
  if (Math.max(width, height) > LIMITS.texture && !asset.textureExemption) {
    problems.push(`${name} is ${pixels}. Over ${String(LIMITS.texture)} needs a textureExemption`);
  }
  return problems;
}

export async function checkModel(asset: ModelEntry, data: Uint8Array): Promise<string[]> {
  const problems: string[] = [];
  const document = await (await createIo()).readBinary(data);
  const scene = sceneOf(document);
  const lods = listLods(scene);

  if (lods.length !== asset.lods.length) {
    problems.push(`has ${String(lods.length)} LODs, expected ${String(asset.lods.length)}`);
  }
  lods.forEach((lod, level) => {
    const triangles = countTriangles(lod);
    const budget = asset.lods[level]?.triangles;
    if (triangles === 0) problems.push(`LOD${String(level)} is empty`);
    if (budget !== undefined && triangles > budget) {
      problems.push(
        `LOD${String(level)} has ${String(triangles)} triangles, over its budget of ${String(budget)}. ` +
          'Raise the budget, or raise "error" for that LOD to simplify further',
      );
    }
  });

  const [first] = lods;
  if (first) {
    const { min, max } = getBounds(first);
    const actual = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    // One centimetre of slack, so that thin parts do not fail on rounding.
    const wrong = asset.size.some(
      (expected, axis) =>
        Math.abs((actual[axis] ?? 0) - expected) > Math.max(expected * LIMITS.sizeTolerance, 0.01),
    );
    if (wrong) {
      problems.push(`is ${actual.map(round).join(' x ')} m, expected ${asset.size.map(round).join(' x ')} m`);
    }
    if (asset.origin === 'base' && Math.abs(min[1]) > 0.01) {
      problems.push(`its lowest point is at y ${round(min[1])}, not on the ground`);
    }
  }

  if (asset.collider !== 'none' && !colliderOf(scene)) problems.push('has no collider');
  for (const [i, texture] of document.getRoot().listTextures().entries()) {
    const name = `texture ${texture.getName() || String(i)}`;
    problems.push(...checkTexture(name, texture.getImage() ?? new Uint8Array(), asset.textures.max, asset));
  }
  return problems;
}

export function checkMaterial(asset: MaterialEntry, files: Map<string, Uint8Array>): string[] {
  return (['color', 'normal', 'orm'] as const).flatMap((map) => {
    const data = files.get(`${map}.ktx2`);
    return data ? checkTexture(map, data, asset.textures[map], asset) : [`has no ${map} map`];
  });
}

/** Checks one asset's files against its manifest entry. */
export async function checkFiles(asset: AssetEntry, files: Map<string, Uint8Array>): Promise<string[]> {
  const problems: string[] = [];
  for (const [name, { length }] of files) {
    if (length > LIMITS.fileBytes) problems.push(`${name} is ${(length / 2 ** 20).toFixed(1)} MB, over 25 MB`);
  }
  if (asset.kind === 'material') problems.push(...checkMaterial(asset, files));
  else if (asset.kind === 'model') {
    const data = files.get(path.posix.basename(asset.output));
    problems.push(...(data ? await checkModel(asset, data) : ['has no .glb']));
  }
  return problems.map((problem) => `${asset.id}: ${problem}`);
}

/** Size of everything in `assets/` that is committed. */
export function committedBytes(folder = path.join(ROOT, 'assets')): number {
  return readdirSync(folder, { withFileTypes: true })
    .filter((item) => item.name !== 'raw')
    .reduce((sum, item) => {
      const full = path.join(folder, item.name);
      return sum + (item.isDirectory() ? committedBytes(full) : statSync(full).size);
    }, 0);
}

/** Checks the committed files of every asset. Needs no downloads and no Blender. */
export async function checkCommitted({ assets }: Manifest): Promise<string[]> {
  const problems: string[] = [];
  for (const asset of assets) {
    if (!asset.built) {
      problems.push(`${asset.id}: not built. Run npm run assets`);
      continue;
    }
    const files = new Map<string, Uint8Array>();
    let intact = true;
    for (const { path: file, sha256: expected } of asset.built.files) {
      const full = path.join(ROOT, file);
      if (!existsSync(full)) {
        problems.push(`${asset.id}: ${file} is missing`);
        intact = false;
        continue;
      }
      const data = new Uint8Array(readFileSync(full));
      if (sha256(data) !== expected) {
        problems.push(`${asset.id}: ${file} is not what the pipeline wrote`);
        intact = false;
      }
      files.set(path.basename(file), data);
    }
    if (intact) problems.push(...(await checkFiles(asset, files)));
  }
  const total = committedBytes();
  if (total > LIMITS.totalBytes) problems.push(`assets/ is ${(total / 2 ** 20).toFixed(0)} MB, over 1 GB`);
  return problems;
}
