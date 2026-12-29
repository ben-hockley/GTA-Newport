/** Whether the built game in `dist/` still matches its source, so that `npm start` builds only when it has to. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Everything that a build can read. */
const SOURCES = ['src', 'assets', 'data', 'public', 'tools', 'index.html', 'package-lock.json', 'vite.config.ts'];
/** The owner's downloads and generated folders. Nothing of them is in the game. */
const SKIPPED = new Set([path.join('assets', 'raw'), 'node_modules']);
const STAMP = path.join('dist', '.built-from');

/** Changes when any source file is added, removed or written. Reads no contents, because there are hundreds of megabytes. */
export function fingerprint(root: string): string {
  const hash = createHash('sha256');
  const visit = (name: string): void => {
    const file = path.join(root, name);
    if (SKIPPED.has(name) || !existsSync(file)) return;
    const about = statSync(file);
    if (about.isDirectory()) {
      for (const each of readdirSync(file).sort()) visit(path.join(name, each));
    } else hash.update(`${name}\0${String(about.size)}\0${String(about.mtimeMs)}\n`);
  };
  for (const name of SOURCES) visit(name);
  return hash.digest('hex');
}

export function isBuilt(root: string, print: string): boolean {
  const stamp = path.join(root, STAMP);
  return existsSync(path.join(root, 'dist', 'index.html')) && existsSync(stamp) && readFileSync(stamp, 'utf8') === print;
}

/** Call it after a build that worked. The build empties `dist/`, so one that failed leaves no stamp. */
export function markBuilt(root: string, print: string): void {
  writeFileSync(path.join(root, STAMP), print);
}
