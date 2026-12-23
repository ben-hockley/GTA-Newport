/**
 * node tools/blender/characters/build.ts
 *
 * Rebuilds what `npm run assets` does not: the texture layers, `kit.json` and `CREDITS.md` in
 * assets/characters/. It also puts the version of these scripts in the manifest, so that `npm run assets`
 * then rebuilds the kits. Takes about ten minutes from nothing, and one when only the packing changed.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CACHE, readManifest, ROOT, sha256, writeManifest } from '../../assets/manifest.ts';
import { encode, type TextureUse } from '../../assets/textures.ts';

const HERE = import.meta.dirname;
const OUT = path.join(ROOT, 'assets/characters');
const LAYERS = path.join(CACHE, 'characters/layers');
const ENCODED = path.join(CACHE, 'characters/encoded');
const PYTHON = path.join(CACHE, 'blender-5.3.1', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const USES: Record<string, TextureUse> = { color: 'fineColor', normal: 'normal', data: 'orm' };

/** Changes when any script here changes. `kit.py` has its own line in the manifest's key. */
export function version(): string {
  const names = readdirSync(HERE).filter((name) => /\.(py|json)$|^simplify\.ts$/.test(name)).toSorted();
  return sha256(names.map((name) => readFileSync(path.join(HERE, name), 'utf8').replaceAll('\r\n', '\n')).join('\0')).slice(0, 16);
}

async function encodeLayer(file: string): Promise<void> {
  const data = new Uint8Array(readFileSync(path.join(LAYERS, file)));
  const use = USES[/-(\w+)\.raw$/.exec(file)?.[1] ?? ''];
  if (!use) throw new Error(`what is ${file}?`);
  const size = Math.sqrt(data.length / 4);
  const cached = path.join(ENCODED, `${sha256(data)}-${use}.ktx2`);
  if (!existsSync(cached)) writeFileSync(cached, await encode({ data, width: size, height: size, use }));
  writeFileSync(path.join(OUT, 'textures', file.replace('.raw', '.ktx2')), readFileSync(cached));
}

if (import.meta.main) {
  if (!existsSync(PYTHON)) throw new Error('run "npm run assets" first, which installs Blender');
  rmSync(LAYERS, { recursive: true, force: true });
  rmSync(path.join(OUT, 'textures'), { recursive: true, force: true });
  for (const folder of [LAYERS, ENCODED, path.join(OUT, 'textures')]) mkdirSync(folder, { recursive: true });
  const { status } = spawnSync(PYTHON, [path.join(HERE, 'pack.py'), LAYERS, OUT], { stdio: 'inherit' });
  if (status !== 0) throw new Error('packing failed');
  const files = readdirSync(LAYERS);
  await Promise.all(files.map(encodeLayer));
  console.log(`${String(files.length)} textures`);

  const manifest = readManifest();
  for (const asset of manifest.assets) {
    if (asset.source.type === 'blender' && asset.source.script === 'tools/blender/characters/kit.py') {
      asset.source.params = { ...asset.source.params, scripts: version() };
    }
  }
  writeManifest(manifest);
}
