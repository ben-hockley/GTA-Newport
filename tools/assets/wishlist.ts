import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { RAW, sha256 } from './manifest.ts';

/** Sites that need a free account or do not allow automatic downloads, so the owner uses them by hand. */
export type SourceId = 'mixamo' | 'sketchfab' | 'quaternius' | 'bigsoundbank';

export interface RegisteredFile {
  /** Relative to `assets/raw/`, as a `raw` source in the manifest expects. */
  path: string;
  sha256: string;
  /** Page the file came from, where the list names one. */
  page?: string;
  /** Licence and credit text packed with the file. */
  licence?: string;
}

export interface WishlistItem {
  /** Name of the item's folder in `assets/raw/<source>/`. */
  id: string;
  source: SourceId;
  /** What to type in the site's search box. */
  search: string;
  /** The exact page to download from, where one has been picked. */
  page?: string;
  note?: string;
  /** Why the item cannot be had. Whoever needs it uses a fallback. */
  unavailable?: string;
  files?: RegisteredFile[];
}

export interface Wishlist {
  items: WishlistItem[];
}

export const WISHLIST = path.join(import.meta.dirname, 'wishlist.json');

export const readWishlist = (file = WISHLIST): Wishlist => JSON.parse(readFileSync(file, 'utf8')) as Wishlist;

/** One item a line, so that changes are easy to read. */
export function writeWishlist({ items }: Wishlist, file = WISHLIST): void {
  const lines = items.map((item) => `    ${JSON.stringify(item)}`).join(',\n');
  writeFileSync(file, `{\n  "items": [\n${lines}\n  ]\n}\n`);
}

/** The picked page, or else a search. */
export function itemLink({ source, search, page }: WishlistItem): string {
  if (page) return page;
  const words = encodeURIComponent(search);
  switch (source) {
    case 'mixamo':
      return `https://www.mixamo.com/#/?type=Motion&query=${words}`;
    case 'sketchfab':
      return `https://sketchfab.com/search?type=models&features=downloadable&q=${words}`;
    case 'quaternius':
      return 'https://quaternius.com/';
    case 'bigsoundbank':
      return `https://bigsoundbank.com/search?q=${words}`;
  }
}

function details({ source, page }: WishlistItem, name: string, data: Uint8Array): Pick<RegisteredFile, 'page' | 'licence'> {
  if (page) return { page };
  if (source === 'sketchfab' && name.endsWith('.zip')) {
    const text = unzipSync(data, { filter: (file) => /(^|\/)license\.txt$/i.test(file.name) });
    const [licence] = Object.values(text);
    if (licence) return { licence: new TextDecoder().decode(licence).trim() };
  }
  return {};
}

/**
 * Makes a folder for every item and records the files found in them. Items whose files are not on
 * this computer keep their record, because `assets/raw/` is not committed.
 */
export function register(wishlist: Wishlist, raw = RAW): void {
  for (const item of wishlist.items) {
    const folder = path.join(raw, item.source, item.id);
    mkdirSync(folder, { recursive: true });
    const names = readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.') && !/\.(crdownload|part|tmp)$/.test(entry.name))
      .map((entry) => entry.name)
      .toSorted();
    if (names.length === 0) continue;
    delete item.unavailable;
    item.files = names.map((name) => {
      const data = new Uint8Array(readFileSync(path.join(folder, name)));
      return {
        path: `${item.source}/${item.id}/${name}`,
        sha256: sha256(data),
        ...details(item, name, data),
      };
    });
  }
}

export const isOpen = (item: WishlistItem): boolean => !item.files && !item.unavailable;
