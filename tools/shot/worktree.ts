/** Checks out another commit in a temporary folder, so that it can be shot next to this one. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, symlinkSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface Checkout {
  root: string;
  /** Short commit id. */
  commit: string;
  remove(): void;
}

export function git(root: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** Prefers GitHub's copy of a branch, because the local `main` is often out of date. */
function findCommit(root: string, ref: string): string {
  const names = ref.startsWith('HEAD') ? [ref] : [`refs/remotes/origin/${ref}`, ref];
  for (const name of names) {
    try {
      return git(root, 'rev-parse', '--verify', '--quiet', `${name}^{commit}`);
    } catch {
      // Try the next name.
    }
  }
  throw new Error(`Git has no branch or commit "${ref}". Try: git fetch origin ${ref}`);
}

export function checkOut(repo: string, ref: string): Checkout {
  const commit = findCommit(repo, ref);
  const root = path.join(realpathSync(mkdtempSync(path.join(os.tmpdir(), 'newport-shot-'))), 'tree');
  const modules = path.join(root, 'node_modules');
  let linked = false;

  const remove = (): void => {
    // The link goes first, so that nothing can follow it and delete the real packages.
    if (linked) unlinkSync(modules);
    linked = false;
    git(repo, 'worktree', 'remove', '--force', root);
  };

  git(repo, 'worktree', 'add', '--detach', root, commit);
  try {
    const lock = (folder: string): string =>
      readFileSync(path.join(folder, 'package-lock.json'), 'utf8').replaceAll('\r\n', '\n');
    if (lock(root) === lock(repo)) {
      symlinkSync(path.join(repo, 'node_modules'), modules, 'junction');
      linked = true;
    } else {
      console.log(`Installing the packages of ${ref}, which differ from this branch…`);
      execFileSync('npm ci --no-audit --no-fund', { cwd: root, shell: true, stdio: 'ignore' });
    }
  } catch (error) {
    remove();
    throw error;
  }
  return { root, commit: commit.slice(0, 7), remove };
}
