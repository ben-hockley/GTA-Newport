/**
 * npm run assets:register                                make the folders, record new files, list what is left
 * npm run assets:register -- --unavailable <source>/<id> mark an item that cannot be found
 */
import { parseArgs } from 'node:util';
import { isOpen, itemLink, readWishlist, register, writeWishlist } from './wishlist.ts';

const { values } = parseArgs({ options: { unavailable: { type: 'string', multiple: true } } });
const wishlist = readWishlist();
let failed = false;

for (const name of values.unavailable ?? []) {
  const item = wishlist.items.find(({ source, id }) => `${source}/${id}` === name);
  if (item) item.unavailable = 'not found by the owner';
  else {
    console.error(`There is no "${name}" on the list. Use <source>/<id>, such as mixamo/walk.`);
    failed = true;
  }
}
register(wishlist);
writeWishlist(wishlist);

const open = wishlist.items.filter(isOpen);
let source = '';
for (const item of open) {
  if (item.source !== source) console.log(`\n${(source = item.source)}`);
  console.log(`  assets/raw/${item.source}/${item.id}/`);
  console.log(`    ${item.page ? 'get' : 'search'} "${item.search}"${item.note ? ` (${item.note})` : ''}: ${itemLink(item)}`);
}
for (const { files = [] } of wishlist.items) {
  for (const file of files) {
    if (file.path.startsWith('sketchfab/') && !file.licence) {
      console.warn(`\n${file.path} has no licence file inside. Note its page and licence on the issue.`);
    }
  }
}
const count = (list: unknown[]): string => String(list.length);
console.log(
  `\n${count(wishlist.items.filter(({ files }) => files))} registered, ` +
    `${count(wishlist.items.filter(({ unavailable }) => unavailable))} unavailable, ${count(open)} left. ` +
    'Save each download in its folder, then run this again.',
);
process.exitCode = failed ? 1 : 0;
