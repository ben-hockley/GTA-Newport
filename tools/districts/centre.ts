/**
 * `node tools/districts/centre.ts`: works out the buildings of the city centre from
 * `data/districts/centre/plan.json` and writes them down, because that takes over a second. Run it after a change
 * to the plan, the roads, the terrain or the building generator. A test fails if it was forgotten.
 */
import { writeFileSync } from 'node:fs';
import { buildCentre } from './centre-files.ts';

const { files, dropped, misplaced, layout, spots } = buildCentre();
for (const [name, text] of Object.entries(files)) writeFileSync(`data/districts/centre/${name}`, text);
if (dropped.length > 0) console.log(`No room for ${String(dropped.length)} buildings:\n  ${dropped.join('\n  ')}`);
if (layout.clashes.length > 0) console.log(`In the way of a street or another building: ${layout.clashes.join(', ')}`);
if (misplaced.length > 0) console.log(`Props left out:\n  ${misplaced.join('\n  ')}`);
console.log(Object.entries(spots).map(([name, list]) => `${String((list as unknown[]).length)} ${name}`).join(', '));
