import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { fingerprint, isBuilt, markBuilt } from '../../tools/start/fresh.ts';

let root = '';
const write = (name: string, text: string): void => {
  mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
  writeFileSync(path.join(root, name), text);
};

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'start-'));
  write('src/main.ts', '1');
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

test('builds at first and after a change, and not otherwise', () => {
  const print = fingerprint(root);
  expect(isBuilt(root, print)).toBe(false);
  write('dist/index.html', '');
  expect(isBuilt(root, print)).toBe(false);
  markBuilt(root, print);
  expect(isBuilt(root, fingerprint(root))).toBe(true);
  write('assets/raw/download.zip', 'not in the game');
  expect(isBuilt(root, fingerprint(root))).toBe(true);
  write('src/main.ts', '12');
  expect(isBuilt(root, fingerprint(root))).toBe(false);
});
