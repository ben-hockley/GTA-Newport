/**
 * `node tools/districts/slopes.ts`: writes down the ground's height on a grid, for Blender scripts whose models
 * lie on it, such as the golf course at Celtic Manor. Run it after a change to the terrain, then `npm run assets`
 * for those models. A test fails if it was forgotten.
 */
import { writeFileSync } from 'node:fs';
import { SLOPES, slopesOf } from './heights.ts';

for (const [file, grids] of Object.entries(SLOPES)) writeFileSync(file, slopesOf(grids));
