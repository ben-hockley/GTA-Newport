import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { BufferGeometry } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { type ModelName, MODELS } from '../../../src/vehicles/visual/catalogue.ts';
import { type Level, LEVELS, readModel } from '../../../src/vehicles/visual/model.ts';

const root = new URL('../../../', import.meta.url);
/** Metres between the places that are looked at. */
const STEP = 0.06;
const [WIDE, HIGH] = [220, 80];
const VIEWS = { left: [0, -1], right: [0, 1], front: [2, -1], back: [2, 1] } as const;

async function load(model: ModelName): Promise<readonly Level[]> {
  const data = new Uint8Array(readFileSync(new URL(`assets/vehicles/${model}.glb`, root)));
  return readModel((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')).scene, model);
}

/** Looks straight at a car: 0 where there is nothing, 1 where a surface faces the viewer, 2 where it is seen from behind. */
function look(level: Level, [axis, sign]: readonly [number, number]): Uint8Array {
  const [seen, depth] = [new Uint8Array(WIDE * HIGH), new Float32Array(WIDE * HIGH).fill(-Infinity)];
  const whole = level.get('whole');
  for (const geometry of [whole?.solid, whole?.glass]) if (geometry) draw(geometry);
  return seen;

  function draw(geometry: BufferGeometry): void {
    const [place, index] = [geometry.getAttribute('position').array, geometry.getIndex()?.array ?? []];
    const at = (corner: number): [number, number, number] => {
      const k = (index[corner] ?? 0) * 3;
      return [(place[k + 2 - axis] ?? 0) / STEP + WIDE / 2, (place[k + 1] ?? 0) / STEP, (place[k + axis] ?? 0) * sign];
    };
    for (let i = 0; i < index.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [at(i), at(i + 1), at(i + 2)];
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 1e-9) continue;
      const facing = area * sign * (axis === 0 ? -1 : 1) > 0 ? 1 : 2;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(HIGH - 1, Math.max(ay, by, cy)); y++) {
        for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(WIDE - 1, Math.max(ax, bx, cx)); x++) {
          const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
          const w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
          if (v < 0 || w < 0 || v + w > 1) continue;
          const [z, cell] = [az + (bz - az) * v + (cz - az) * w, y * WIDE + x];
          if (z <= (depth[cell] ?? 0)) continue;
          depth[cell] = z;
          seen[cell] = facing;
        }
      }
    }
  }
}

describe.each(MODELS)('%s', (model) => {
  it('has no holes at any level of detail', async () => {
    const levels = await load(model);
    expect(levels).toHaveLength(LEVELS);
    // A side without its lower half lets the inside of the other one be seen. The buggy and the motorbike are open anyway.
    if (model === 'golf-buggy' || model === 'motorbike') return;
    for (const [name, view] of Object.entries(VIEWS)) {
      const near = look(levels[0] ?? new Map(), view);
      const covered = near.filter((what) => what === 1).length;
      expect(covered).toBeGreaterThan(400);
      for (const [i, level] of levels.entries()) {
        const far = look(level, view);
        const holes = near.filter((what, cell) => what === 1 && far[cell] !== 1).length;
        expect.soft(holes / covered, `${name}, level ${String(i)}`).toBeLessThan(0.25);
      }
    }
  });
});
