import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { afterAll, expect, test } from 'vitest';
import { sha256 } from '../../tools/assets/manifest.ts';
import {
  isOpen,
  itemLink,
  readWishlist,
  register,
  type Wishlist,
  WISHLIST,
  writeWishlist,
} from '../../tools/assets/wishlist.ts';

const raw = mkdtempSync(path.join(tmpdir(), 'raw-'));
afterAll(() => {
  rmSync(raw, { recursive: true });
});

test('the committed list has unique folders, and rewriting it changes nothing', () => {
  const wishlist = readWishlist();
  const folders = wishlist.items.map(({ source, id }) => `${source}/${id}`);
  expect(new Set(folders).size).toBe(folders.length);
  for (const item of wishlist.items) {
    expect(item.id).toMatch(/^[a-z0-9-]+$/);
    expect(() => new URL(itemLink(item))).not.toThrow();
  }
  const copy = path.join(raw, 'copy.json');
  writeWishlist(wishlist, copy);
  expect(readFileSync(copy, 'utf8')).toBe(readFileSync(WISHLIST, 'utf8'));
});

test('files dropped in the folders are registered, with their page or licence', () => {
  const wishlist: Wishlist = {
    items: [
      { id: 'gulls', source: 'bigsoundbank', search: 'gulls', page: 'https://bigsoundbank.com/s2573.html' },
      { id: 'van', source: 'sketchfab', search: 'van', unavailable: 'not found' },
      { id: 'walk', source: 'mixamo', search: 'walking' },
    ],
  };
  register(wishlist, raw); // makes the folders
  expect(wishlist.items.filter(isOpen).map(({ id }) => id)).toEqual(['gulls', 'walk']);

  writeFileSync(path.join(raw, 'bigsoundbank/gulls/gulls.wav'), 'sound');
  writeFileSync(path.join(raw, 'bigsoundbank/gulls/.DS_Store'), '');
  writeFileSync(path.join(raw, 'sketchfab/van/van.zip'), zipSync({ 'license.txt': strToU8('CC-BY-4.0, by A. Maker\n') }));
  register(wishlist, raw);

  const [gulls, van, walk] = wishlist.items;
  expect(gulls?.files).toEqual([
    {
      path: 'bigsoundbank/gulls/gulls.wav',
      sha256: sha256('sound'),
      page: 'https://bigsoundbank.com/s2573.html',
    },
  ]);
  expect(van?.files?.[0]?.licence).toBe('CC-BY-4.0, by A. Maker');
  expect(van?.unavailable).toBeUndefined();
  expect(walk && isOpen(walk)).toBe(true);
});

test('a registered item stays registered on a computer without the raw files', () => {
  const files = [{ path: 'mixamo/run/run.fbx', sha256: 'a'.repeat(64) }];
  const wishlist: Wishlist = { items: [{ id: 'run', source: 'mixamo', search: 'running', files }] };
  register(wishlist, raw);
  expect(wishlist.items[0]?.files).toEqual(files);
});
