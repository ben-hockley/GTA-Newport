import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SOUNDS } from '../audio/sounds.ts';
import type { AssetEntry, Manifest } from './schema.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');
const MAIN = 'assets/manifest.json';
/** Each folder in here has a list of its own, so that two districts never change the same file. */
const LANDMARKS = 'assets/landmarks';
export const RAW = path.join(ROOT, 'assets/raw');
export const CACHE = path.join(ROOT, '.cache');

export const sha256 = (data: string | Uint8Array): string =>
  createHash('sha256').update(data).digest('hex');

/** The file that lists an asset: the manifest in its folder for landmarks, and the main one for everything else. */
export function manifestOf({ output }: Pick<AssetEntry, 'output'>, root = ROOT): string {
  const [, folder] = /^assets\/landmarks\/([^/]+)\//.exec(output) ?? [];
  return folder === undefined ? path.join(root, MAIN) : path.join(root, LANDMARKS, folder, 'manifest.json');
}

/** Every manifest there is. */
export function manifestFiles(root = ROOT): string[] {
  const landmarks = path.join(root, LANDMARKS);
  const folders = existsSync(landmarks) ? readdirSync(landmarks).sort() : [];
  return [path.join(root, MAIN), ...folders.map((folder) => path.join(landmarks, folder, 'manifest.json')).filter((file) => existsSync(file))];
}

/** All assets of the game, from every manifest. */
export function readManifest(root = ROOT): Manifest {
  return { assets: manifestFiles(root).flatMap((file) => {
    const { assets } = JSON.parse(readFileSync(file, 'utf8')) as Manifest;
    for (const asset of assets) {
      const own = manifestOf(asset, root);
      if (own !== file) throw new Error(`${asset.id} is in ${path.relative(root, file)}, but belongs in ${path.relative(root, own)}`);
    }
    return assets;
  }) };
}

/** Writes each asset to the manifest that it belongs in. Files that would stay the same are left alone. */
export function writeManifest(manifest: Manifest, root = ROOT): void {
  const files = new Map<string, AssetEntry[]>(manifestFiles(root).map((file) => [file, []]));
  for (const asset of manifest.assets) {
    const file = manifestOf(asset, root);
    files.set(file, [...(files.get(file) ?? []), asset]);
  }
  for (const [file, assets] of files) {
    const text = textOf(assets);
    if (!existsSync(file) || readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== text) writeFileSync(file, text);
  }
}

/** Sorted by id, so that agents adding different assets rarely touch the same lines. */
function textOf(list: readonly AssetEntry[]): string {
  const assets = list.toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const json = JSON.stringify({ assets }, null, 2)
    // Keeps lists of numbers and one-number objects on one line, so that the file stays readable.
    .replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, numbers: string) => `[${numbers.replace(/\s+/g, ' ')}]`)
    .replace(/\{\s+("\w+": [-\d.]+)\s+\}/g, '{ $1 }');
  return `${json}\n`;
}

/** Folder that holds an asset's source files. */
export const rawFolder = (asset: AssetEntry): string =>
  asset.source.type === 'raw' ? RAW : path.join(RAW, asset.id);

/** Resolves a path from the manifest and refuses to leave `base`. */
export function inside(base: string, relative: string): string {
  const full = path.resolve(base, relative);
  if (!full.startsWith(path.resolve(base) + path.sep)) {
    throw new Error(`${relative} is outside ${path.relative(ROOT, base) || 'the repository'}`);
  }
  return full;
}

/** Problems that can be found without building anything. */
export function checkEntries({ assets }: Manifest): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const outputs = new Set<string>();

  for (const asset of assets) {
    const report = (problem: string): void => {
      problems.push(`${asset.id}: ${problem}`);
    };
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(asset.id)) report('id must be lower case with hyphens');
    if (ids.has(asset.id)) report('id is used twice');
    ids.add(asset.id);
    if (outputs.has(asset.output)) report(`output ${asset.output} is used twice`);
    outputs.add(asset.output);

    if (!asset.licence) report('no licence');
    if (!asset.author) report('no author');
    if (!asset.output.startsWith('assets/') || asset.output.startsWith('assets/raw/')) {
      report('output must be in assets/, outside assets/raw/');
    }

    const { source } = asset;
    if (source.type === 'script') {
      if (asset.kind !== 'sound') report('only sounds can come from a script of the pipeline');
    } else if (source.type === 'blender') {
      if (!source.script.startsWith('tools/blender/')) report('script must be in tools/blender/');
    } else {
      if (!source.page.startsWith('https://')) report('source page must be an https address');
      if (source.files.length === 0) report('no source files');
      for (const file of source.files) {
        if (!/^[0-9a-f]{64}$/.test(file.sha256)) report(`${file.path} has no valid sha256`);
        if ('url' in file && !(file as { url: string }).url.startsWith('https://')) {
          report(`${file.path} must use an https address`);
        }
      }
    }

    if (asset.kind === 'material') {
      if (!(asset.tileMetres > 0)) report('tileMetres must be above zero');
      if (source.type === 'blender') report('materials cannot come from a Blender script yet');
      for (const [map, size] of Object.entries(asset.textures)) {
        if (!Number.isInteger(Math.log2(size)) || size < 4) report(`${map} size must be a power of two`);
      }
    } else if (asset.kind === 'animation') {
      if (!asset.output.endsWith('.bin')) report('output of an animation must end in .bin');
      if (source.type !== 'raw') report('animations must come from assets/raw/');
    } else if (asset.kind === 'sound') {
      if (!(asset.sound in SOUNDS)) report(`there is no recipe "${asset.sound}" in tools/audio/sounds.ts`);
      if (asset.output !== `assets/audio/${asset.sound}.ogg`) report(`output must be assets/audio/${asset.sound}.ogg`);
      if (source.type !== 'raw' && source.type !== 'script') report('sounds must come from assets/raw/ or a script');
    } else if (asset.kind === 'voices') {
      if (source.type !== 'download') report('voices must come from recordings that anyone can download');
    } else {
      if (!asset.output.endsWith('.glb')) report('output of a model must end in .glb');
      if (source.type !== 'blender' && !asset.entry) report('entry must name the .gltf or .glb file');
      if (asset.lods.length === 0) report('no LODs');
      if (asset.size.some((metres) => !(metres > 0))) {
        report('size must be three lengths above zero');
      }
      if (asset.lods.some(({ triangles }, i) => triangles >= (asset.lods[i - 1]?.triangles ?? Infinity))) {
        report('each LOD must have fewer triangles than the one before');
      }
    }
  }
  return problems;
}
