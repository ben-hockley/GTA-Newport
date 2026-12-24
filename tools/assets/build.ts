import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildAnimation } from '../animation/build.ts';
import { buildSound } from '../audio/build.ts';
import { SOUNDS } from '../audio/sounds.ts';
import { runBlender } from './blender.ts';
import { fetchSource } from './fetch.ts';
import { inside, rawFolder, ROOT, sha256 } from './manifest.ts';
import { buildMaterial } from './material.ts';
import { buildModel, countTriangles, createIo, listLods, sceneOf } from './model.ts';
import type { AssetEntry, Built } from './schema.ts';
import { checkFiles } from './validate.ts';

/** Raise this when a change to the pipeline changes its output. Every asset is then rebuilt. */
const PIPELINE_VERSION = 2;

/** Git may check text out with Windows line endings, which must not cause a rebuild. */
const text = (file: string): string => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

/** The Python files beside a script that it imports, and what those import in turn. */
function siblings(script: string, known = new Set<string>()): string[] {
  for (const [, name = ''] of text(script).matchAll(/^from (\w+) import/gm)) {
    const file = path.join(path.dirname(script), `${name}.py`);
    if (known.has(file) || !existsSync(file)) continue;
    known.add(file);
    siblings(file, known);
  }
  return [...known].toSorted();
}

/** Changes when anything that affects the result changes. */
export function keyOf(asset: AssetEntry): string {
  const parts: unknown[] = [PIPELINE_VERSION, { ...asset, built: undefined }];
  if (asset.source.type === 'blender') {
    const lib = path.join(ROOT, 'tools/blender/lib');
    const modules = readdirSync(lib).filter((name) => name.endsWith('.py')).toSorted();
    const files = [
      inside(ROOT, asset.source.script),
      path.join(ROOT, 'tools/blender/run.py'),
      ...modules.map((name) => path.join(lib, name)),
      ...siblings(inside(ROOT, asset.source.script)),
    ];
    parts.push(...files.map(text));
  }
  if (asset.kind === 'animation') {
    const folder = path.join(ROOT, 'tools/animation');
    parts.push(...readdirSync(folder).filter((name) => name.endsWith('.ts')).toSorted().map((name) => text(path.join(folder, name))));
  }
  if (asset.kind === 'sound') {
    // Only its own recipe, so that a change to one sound leaves the others alone.
    parts.push(SOUNDS[asset.sound], ...['build.ts', 'signal.ts'].map((name) => text(path.join(ROOT, 'tools/audio', name))));
  }
  return sha256(JSON.stringify(parts));
}

export function isCurrent(asset: AssetEntry): boolean {
  const { built } = asset;
  if (built?.key !== keyOf(asset)) return false;
  return built.files.every(({ path: file, sha256: expected }) => {
    const full = path.join(ROOT, file);
    return existsSync(full) && sha256(readFileSync(full)) === expected;
  });
}

async function produce(asset: AssetEntry): Promise<Map<string, Uint8Array>> {
  if (asset.kind === 'material') return buildMaterial(asset);
  if (asset.kind === 'animation') return buildAnimation(asset);
  if (asset.kind === 'sound') return buildSound(asset);
  const source =
    asset.source.type === 'blender'
      ? await runBlender(asset.id, asset.source.script, asset.source.params ?? {})
      : inside(rawFolder(asset), asset.entry ?? '');
  return new Map([[path.posix.basename(asset.output), await buildModel(asset, source)]]);
}

async function trianglesIn(data: Uint8Array): Promise<number[]> {
  const document = await (await createIo()).readBinary(data);
  return listLods(sceneOf(document)).map(countTriangles);
}

/** Builds one asset. Writes nothing if the result breaks a rule. */
export async function build(asset: AssetEntry): Promise<Built> {
  const key = keyOf(asset);
  await fetchSource(asset);
  const files = await produce(asset);
  const problems = await checkFiles(asset, files);
  if (problems.length > 0) throw new Error(problems.join('\n'));

  const folder = asset.kind === 'material' ? asset.output : path.posix.dirname(asset.output);
  const written = [...files].map(([name, data]) => {
    const file = `${folder}/${name}`;
    const full = inside(ROOT, file);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, data);
    return { path: file, bytes: data.length, sha256: sha256(data) };
  });
  // Files from an earlier build that this one no longer makes, such as after a change of output path.
  for (const old of asset.built?.files ?? []) {
    if (!written.some((file) => file.path === old.path)) rmSync(inside(ROOT, old.path), { force: true });
  }

  const [model] = files.values();
  return {
    key,
    ...(asset.kind === 'model' && model ? { triangles: await trianglesIn(model) } : {}),
    files: written,
  };
}
