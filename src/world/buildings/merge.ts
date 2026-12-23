import type { Building } from './generate.ts';
import type { SurfaceName } from './looks.ts';
import type { Plot } from './plot.ts';

/** One material's share of many buildings, packed for the graphics card. */
export interface Merged {
  position: Float32Array;
  /** Signed bytes, four per vertex. */
  normal: Int8Array;
  uv: Float32Array;
  /** Square root of half the colour, in bytes, so that dark paint keeps its hue. */
  tint: Uint8Array;
  grime: Float32Array;
  room?: Float32Array;
  pane?: Float32Array;
  index: Uint32Array;
}

/** Turns x, y and z of a building into world metres. */
export interface Placement {
  right: readonly [x: number, z: number];
  out: readonly [x: number, z: number];
  /** Where the building's own zero lies. */
  origin: readonly [x: number, y: number, z: number];
}

export function placementOf({ x, y, z, turn, width }: Plot): Placement {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const right = [-c, s] as const;
  return { right, out: [-s, -c], origin: [x - (right[0] * width) / 2, y, z - (right[1] * width) / 2] };
}

export const TINT_RANGE = 2;

/** Joins buildings of the same level by material. Positions are relative to `centre`. */
export function mergeBuildings(buildings: readonly Building[], centre: readonly [number, number, number]): Map<SurfaceName, Merged> {
  const names = new Set(buildings.flatMap(({ batches }) => [...batches.keys()]));
  const merged = new Map<SurfaceName, Merged>();
  for (const name of names) {
    let [vertices, indices] = [0, 0];
    for (const { batches } of buildings) {
      const batch = batches.get(name);
      if (!batch) continue;
      vertices += batch.position.length / 3;
      indices += batch.index.length;
    }
    const out: Merged = {
      position: new Float32Array(vertices * 3),
      normal: new Int8Array(vertices * 4),
      uv: new Float32Array(vertices * 2),
      tint: new Uint8Array(vertices * 4),
      grime: new Float32Array(vertices),
      index: new Uint32Array(indices),
      ...(name === 'glass' ? { room: new Float32Array(vertices * 4), pane: new Float32Array(vertices * 4) } : {}),
    };
    let [v, k] = [0, 0];
    for (const { plot, batches } of buildings) {
      const batch = batches.get(name);
      if (!batch) continue;
      const { right, out: forward, origin } = placementOf(plot);
      const [ox, oy, oz] = [origin[0] - centre[0], origin[1] - centre[1], origin[2] - centre[2]];
      const count = batch.position.length / 3;
      for (let i = 0; i < count; i++) {
        const [a, b] = [i * 3, (v + i) * 3];
        const c = (v + i) * 4;
        const [px = 0, py = 0, pz = 0] = [batch.position[a], batch.position[a + 1], batch.position[a + 2]];
        out.position[b] = ox + right[0] * px + forward[0] * pz;
        out.position[b + 1] = oy + py;
        out.position[b + 2] = oz + right[1] * px + forward[1] * pz;
        const [nx = 0, ny = 0, nz = 0] = [batch.normal[a], batch.normal[a + 1], batch.normal[a + 2]];
        out.normal[c] = Math.round((right[0] * nx + forward[0] * nz) * 127);
        out.normal[c + 1] = Math.round(ny * 127);
        out.normal[c + 2] = Math.round((right[1] * nx + forward[1] * nz) * 127);
        for (let j = 0; j < 3; j++) {
          out.tint[c + j] = Math.round(Math.sqrt(Math.min((batch.tint[a + j] ?? 0) / TINT_RANGE, 1)) * 255);
        }
        out.tint[c + 3] = 255;
      }
      out.uv.set(batch.uv, v * 2);
      out.grime.set(batch.grime, v);
      out.room?.set(batch.room, v * 4);
      out.pane?.set(batch.pane, v * 4);
      for (let i = 0; i < batch.index.length; i++) out.index[k + i] = (batch.index[i] ?? 0) + v;
      v += count;
      k += batch.index.length;
    }
    merged.set(name, out);
  }
  return merged;
}
