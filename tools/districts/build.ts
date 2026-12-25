/**
 * `node tools/districts/build.ts <id> ...`: works out what stands in a district from `plan.json` and
 * `landmarks.json` in `data/districts/<id>/`, and writes it down, because that takes seconds. Without an id it
 * builds every district. Run it after a change to a plan, a landmark's model, the roads, the terrain or the
 * building generator. A test fails if it was forgotten. See docs/districts.md.
 */
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { buildDistrict, DISTRICTS, districtIds } from './files.ts';

const has = (id: string): boolean => ['plan.json', 'landmarks.json'].some((name) => existsSync(path.join(DISTRICTS, id, name)));
const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => !has(id));
if (unknown.length > 0) {
  console.error(`No plan.json or landmarks.json in ${unknown.map((id) => `${DISTRICTS}/${id}/`).join(', ')}`);
  process.exit(1);
}

for (const id of wanted.length > 0 ? wanted : districtIds().filter(has)) {
  const { files, binaries, dropped, misplaced, layout, spots } = await buildDistrict(id);
  const folder = path.join(DISTRICTS, id);
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(folder, name), text);
  for (const [name, bytes] of Object.entries(binaries)) writeFileSync(path.join(folder, name), deflateRawSync(bytes, { level: 9 }));
  console.log(id);
  if (dropped.length > 0) console.log(`  No room for ${String(dropped.length)} buildings:\n    ${dropped.join('\n    ')}`);
  if (layout.clashes.length > 0) console.log(`  In the way of a street or another building: ${layout.clashes.join(', ')}`);
  if (misplaced.length > 0) console.log(`  Props left out:\n    ${misplaced.join('\n    ')}`);
  console.log(`  ${Object.entries(spots).map(([name, list]) => `${String((list as unknown[]).length)} ${name}`).join(', ')}`);
}
