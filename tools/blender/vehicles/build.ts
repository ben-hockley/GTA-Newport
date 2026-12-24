/**
 * node tools/blender/vehicles/build.ts
 *
 * Notes the version of these scripts in the manifest, so that `npm run assets` rebuilds the vehicles. Run it after
 * changing anything in this folder.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { readManifest, sha256, writeManifest } from '../../assets/manifest.ts';

const HERE = import.meta.dirname;

/** Changes when any script here changes. `vehicle.py` has its own line in the manifest's key. */
export function version(): string {
  const names = readdirSync(HERE).filter((name) => name.endsWith('.py') || name === 'simplify.ts').toSorted();
  return sha256(names.map((name) => readFileSync(path.join(HERE, name), 'utf8').replaceAll('\r\n', '\n')).join('\0')).slice(0, 16);
}

if (import.meta.main) {
  const manifest = readManifest();
  for (const { source } of manifest.assets) {
    if (source.type === 'blender' && source.script === 'tools/blender/vehicles/vehicle.py') source.params = { ...source.params, scripts: version() };
  }
  writeManifest(manifest);
  console.log('Now run npm run assets');
}
