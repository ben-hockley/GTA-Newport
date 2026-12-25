/**
 * npm run assets                 build what changed, then check everything
 * npm run assets -- <id> …       the same, for some assets only
 * npm run assets -- --force <id> build even if nothing changed
 * npm run assets -- --check      only check the committed files
 */
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { build, isCurrent } from './build.ts';
import { checkEntries, readManifest, writeManifest } from './manifest.ts';
import type { AssetEntry } from './schema.ts';
import { checkCommitted, committedBytes } from './validate.ts';

const megabytes = (bytes: number): string => `${(bytes / 2 ** 20).toFixed(1)} MB`;
const message = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);
  return error.cause ? `${error.message} (${message(error.cause)})` : error.message;
};

function describe({ kind, built }: AssetEntry): string {
  const bytes = built?.files.reduce((sum, file) => sum + file.bytes, 0) ?? 0;
  const triangles = built?.triangles ? `, ${built.triangles.join(' / ')} triangles` : '';
  return `${kind}, ${megabytes(bytes)}${triangles}`;
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { check: { type: 'boolean' }, force: { type: 'boolean' } },
  });

  const manifest = readManifest();
  const invalid = checkEntries(manifest);
  if (invalid.length > 0) {
    console.error(invalid.join('\n'));
    return 1;
  }
  const unknown = positionals.filter((id) => !manifest.assets.some((asset) => asset.id === id));
  if (unknown.length > 0) {
    console.error(`Not in assets/manifest.json or assets/landmarks/<folder>/manifest.json: ${unknown.join(', ')}`);
    return 1;
  }

  let failed = 0;
  if (!values.check) {
    const chosen = manifest.assets.filter(({ id }) => positionals.length === 0 || positionals.includes(id));
    const buildIfNeeded = async (asset: AssetEntry): Promise<void> => {
      if (!values.force && isCurrent(asset)) return;
      const start = performance.now();
      try {
        asset.built = await build(asset);
        // Saved after each asset, so that an interrupted run keeps what it finished.
        writeManifest(manifest);
        const seconds = ((performance.now() - start) / 1000).toFixed(1);
        console.log(`built  ${asset.id}: ${describe(asset)}, ${seconds} s`);
      } catch (error) {
        failed++;
        console.error(`FAILED ${asset.id}: ${message(error)}`);
      }
    };
    // Several at a time, so that one asset's downloads or Blender run overlap another's encoding.
    const queue = [...chosen];
    const work = async (): Promise<void> => {
      for (let asset = queue.shift(); asset; asset = queue.shift()) await buildIfNeeded(asset);
    };
    await Promise.all([work(), work(), work()]);
  }

  const problems = await checkCommitted(manifest);
  if (problems.length > 0) console.error(problems.join('\n'));
  console.log(
    `${String(manifest.assets.length)} assets, ${megabytes(committedBytes())} committed, ` +
      `${String(problems.length + failed)} problems`,
  );
  return problems.length + failed > 0 ? 1 : 0;
}

// Node's fetch ignores HTTPS_PROXY unless this is set before it starts. Cloud containers need it.
const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
if (proxy && !process.env.NODE_USE_ENV_PROXY) {
  const { status } = spawnSync(process.execPath, ['--disable-warning=UNDICI-EHPA', ...process.argv.slice(1)], {
    env: { ...process.env, NODE_USE_ENV_PROXY: '1' },
    stdio: 'inherit',
  });
  process.exitCode = status ?? 1;
} else {
  process.exitCode = await main();
}
