/** Simplifies a mesh for `mesh.py`, which cannot use meshoptimizer itself. Keeps the original vertices. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

const [folder = '', targets = '[]'] = process.argv.slice(2);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(path.join(folder, name))).buffer;
const points = new Float32Array(read('points'));
const attributes = new Float32Array(read('attributes'));
let faces: Uint32Array = new Uint32Array(read('faces'));

await MeshoptSimplifier.ready;
for (const [level, triangles] of (JSON.parse(targets) as number[]).entries()) {
  if (faces.length > triangles * 3) {
    const most = triangles * 3;
    const run = (flags: ('Prune' | 'Permissive')[], error: number): Uint32Array =>
      MeshoptSimplifier.simplifyWithAttributes(
        faces, points, 3, attributes, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, most, error, flags,
      )[0];
    // Tries the gentlest way first. Pruning drops loose parts, and with a large error it can drop them all.
    // Far levels may cross UV seams, because a smear there is smaller than a pixel.
    const ways = [
      () => run([], 1),
      () => run(['Prune'], 0.03),
      () => run(['Permissive'], 1),
      () => run(['Permissive', 'Prune'], 0.05),
      () => run(['Permissive', 'Prune'], 0.12),
      () => run(['Permissive', 'Prune'], 0.25),
      () => MeshoptSimplifier.simplifySloppy(faces, points, 3, null, most, 1)[0],
    ];
    let result = faces;
    for (const way of ways) {
      const found = way();
      if (found.length < most * 0.45) continue;
      if (found.length < result.length) result = found;
      if (result.length <= most) break;
    }
    faces = Uint32Array.from(result);
  }
  writeFileSync(path.join(folder, `lod${String(level)}`), new Uint8Array(faces.buffer, 0, faces.byteLength));
}
