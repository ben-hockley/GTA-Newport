/**
 * Simplifies the parts of a vehicle for `vehicle.py`, which cannot use meshoptimizer itself. Keeps the original
 * vertices. Finds the smallest error, the same for every part, that brings the total under its limit.
 *
 *     node simplify.ts <folder> '{"parts": [{"name": "body", "times": 1}], "triangles": 40000}'
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

interface Job {
  parts: { name: string; times: number }[];
  triangles: number;
  /** Lets it join pieces that only touch, for the far levels. */
  rough?: boolean;
}

const [folder = '', json = ''] = process.argv.slice(2);
const job = JSON.parse(json) as Job;
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(path.join(folder, name))).buffer;
/** Metres of error that a wrong normal, slot or lamp counts for. The last two are large, so that no triangle ever spans two of them. */
const SIZE = 5;
const WEIGHTS = job.rough ? [0.03, 0.03, 0.03, 0.5, 0.5] : [0.055, 0.055, 0.055, 1, 1];

await MeshoptSimplifier.ready;
const parts = job.parts.map(({ name, times }) => ({
  name,
  times,
  points: new Float32Array(read(`${name}.points`)),
  attributes: new Float32Array(read(`${name}.attributes`)),
  faces: new Uint32Array(read(`${name}.faces`)),
}));

const run = (error: number): Uint32Array[] =>
  parts.map(({ points, attributes, faces }) =>
    MeshoptSimplifier.simplifyWithAttributes(faces, points, 3, attributes, SIZE, WEIGHTS, null, 0, error, job.rough ? ['ErrorAbsolute', 'Prune', 'Permissive'] : ['ErrorAbsolute', 'Prune'])[0],
  );
const total = (results: Uint32Array[]): number => results.reduce((sum, faces, i) => sum + (faces.length / 3) * (parts[i]?.times ?? 1), 0);

let [low, high] = [0.00002, 0.4];
let best = run(high);
for (let i = 0; i < 12; i++) {
  const middle = Math.sqrt(low * high);
  const result = run(middle);
  if (total(result) <= job.triangles) [high, best] = [middle, result];
  else low = middle;
}
console.log(`${String(total(best))} triangles with an error of ${(high * 1000).toFixed(2)} mm`);
best.forEach((faces, i) => {
  writeFileSync(path.join(folder, `${parts[i]?.name ?? ''}.result`), new Uint8Array(Uint32Array.from(faces).buffer));
});
