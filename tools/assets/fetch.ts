import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { inside, rawFolder, sha256 } from './manifest.ts';
import type { AssetEntry, DownloadedFile } from './schema.ts';

function save(file: string, data: Uint8Array): void {
  mkdirSync(path.dirname(file), { recursive: true });
  // Renaming last means an interrupted run never leaves half a file behind.
  writeFileSync(`${file}.part`, data);
  renameSync(`${file}.part`, file);
}

async function download({ url }: DownloadedFile): Promise<Uint8Array> {
  const { host } = new URL(url);
  let response: Response;
  try {
    response = await fetch(url, { headers: { 'user-agent': 'asset-pipeline/1.0' } });
  } catch (error) {
    throw new Error(`cannot reach ${host}. The network may block it.`, { cause: error });
  }
  if (!response.ok) throw new Error(`${host} answered ${String(response.status)} for ${url}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Makes sure every source file is on disk and is the one the manifest describes. */
export async function fetchSource(asset: AssetEntry): Promise<void> {
  const { source } = asset;
  if (source.type === 'blender' || source.type === 'script') return;
  const folder = rawFolder(asset);

  await Promise.all(
    source.files.map(async (file) => {
      const target = inside(folder, file.path);
      let data: Uint8Array | undefined = existsSync(target) ? readFileSync(target) : undefined;

      if (source.type === 'raw') {
        if (!data) {
          throw new Error(`assets/raw/${file.path} is missing. Get it from ${source.page} and put it there.`);
        }
        if (sha256(data) !== file.sha256) {
          throw new Error(`assets/raw/${file.path} is not the file the manifest describes.`);
        }
        return;
      }

      const remote = file as DownloadedFile;
      if (!data || sha256(data) !== file.sha256) {
        data = await download(remote);
        const actual = sha256(data);
        if (actual !== file.sha256) {
          throw new Error(`${remote.url} has changed: expected sha256 ${file.sha256}, got ${actual}`);
        }
        save(target, data);
      }
      if (remote.unzip) {
        for (const [name, content] of Object.entries(unzipSync(data))) {
          if (!name.endsWith('/')) save(inside(folder, name), content);
        }
      }
    }),
  );
}
