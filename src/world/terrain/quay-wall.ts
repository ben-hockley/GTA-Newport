import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import type { Quay } from './load.ts';

/**
 * From the bank line to the wall's face. The ground falls from the quayside to the mud somewhere
 * within one square of the grid on either side of the line, and the paving covers all of that.
 */
export const WALL_OFFSET = 2.9;
const COPING_BACK = -2.9;
const COPING_OVERHANG = 0.12;
const COPING_RISE = 0.14;
const COPING_DEPTH = 0.45;
/** Below the lowest mud beside a quay. */
const WALL_FOOT = -10.5;
/** Cosine of the turn below which two sides meet in a square corner and not in a bend. */
const SQUARE = 0.5;

/** Distance out from the bank line and height above the quayside, from the land to the foot. */
function section(top: number): readonly (readonly [out: number, y: number])[] {
  const face = WALL_OFFSET;
  const lip = face + COPING_OVERHANG;
  return [
    [COPING_BACK, top - 0.3],
    [COPING_BACK, top + COPING_RISE],
    [lip, top + COPING_RISE],
    [lip, top + COPING_RISE - COPING_DEPTH],
    [face, top + COPING_RISE - COPING_DEPTH],
    [face, WALL_FOOT],
  ];
}

/**
 * A stone wall with a coping along each quay. It covers the step in the ground, which the 2 m grid
 * cannot make upright. The same shape is used for collisions. Group 0 is the coping and group 1 the
 * wall's face.
 */
export function createQuayWalls(quays: readonly Quay[]): BufferGeometry {
  const positions: number[] = [];
  // In metres, as the material library wants: u to the right as seen from the river, v up from the foot.
  const uvs: number[] = [];
  const coping: number[] = [];
  const face: number[] = [];

  for (const { points, top, bank } of quays) {
    const profile = section(top);
    // The river lies to the east of the west bank, on the left when going south.
    const side = bank === 'west' ? 1 : -1;
    const stations: { x: number; z: number; outX: number; outZ: number; along: number; lean: number }[] = [];
    let along = 0;
    points.forEach(([x = 0, z = 0], i) => {
      const [beforeX = x, beforeZ = z] = points[i - 1] ?? [];
      const [afterX = x, afterZ = z] = points[i + 1] ?? [];
      const dx = afterX - beforeX;
      const dz = afterZ - beforeZ;
      const length = Math.hypot(dx, dz) || 1;
      const [before, after] = [Math.hypot(x - beforeX, z - beforeZ), Math.hypot(afterX - x, afterZ - z)];
      along += before;
      // The corner of a dock. The offsets of both sides add up there, and each side gets its own edge to stay sharp.
      const turn = ((x - beforeX) * (afterX - x) + (z - beforeZ) * (afterZ - z)) / (before * after || 1);
      const corner = before > 0 && after > 0 && turn < SQUARE;
      const outX = corner ? (z - beforeZ) / before + (afterZ - z) / after : dz / length;
      const outZ = corner ? (x - beforeX) / before + (afterX - x) / after : dx / length;
      // How much further along its own side the mitre gets with each metre out, so that the stones stay square.
      const lean = corner ? (side * (outX * (x - beforeX) - outZ * (z - beforeZ))) / before : 0;
      stations.push({ x, z, outX: side * outX, outZ: -side * outZ, along, lean });
      if (corner) stations.push({ x, z, outX: side * outX, outZ: -side * outZ, along, lean: -lean });
    });

    const quad = (index: number[], a: number, b: number, c: number, d: number): void => {
      if (side > 0) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    };
    let up = profile.slice(1).reduce((sum, [out, y], i) => {
      const [before = 0, beforeY = 0] = profile[i] ?? [];
      return sum + Math.hypot(out - before, y - beforeY);
    }, 0);
    for (let part = 0; part + 1 < profile.length; part++) {
      const [out0, y0] = profile[part] ?? [0, 0];
      const [out1, y1] = profile[part + 1] ?? [0, 0];
      const height = Math.hypot(out1 - out0, y1 - y0);
      const first = positions.length / 3;
      // Every face has its own corners, so that the edges stay sharp.
      for (const { x, z, outX, outZ, along: u, lean } of stations) {
        positions.push(x + outX * out0, y0, z + outZ * out0, x + outX * out1, y1, z + outZ * out1);
        uvs.push(-side * (u + lean * out0), up, -side * (u + lean * out1), up - height);
      }
      up -= height;
      for (let i = 0; i + 1 < stations.length; i++) {
        const a = first + i * 2;
        // Both edges of a corner are in one place.
        if (stations[i]?.along === stations[i + 1]?.along) continue;
        quad(part + 2 < profile.length ? coping : face, a, a + 2, a + 1, a + 3);
      }
    }
    // Caps at both ends.
    for (const [station, turn] of [[stations[0], 1], [stations.at(-1), -1]] as const) {
      if (!station) continue;
      const first = positions.length / 3;
      for (const [out, y] of [[0, WALL_FOOT], [WALL_OFFSET, WALL_FOOT], [WALL_OFFSET, top], [0, top]] as const) {
        positions.push(station.x + station.outX * out, y, station.z + station.outZ * out);
        uvs.push(-turn * side * out, y - WALL_FOOT);
      }
      if (turn * side > 0) face.push(first, first + 2, first + 1, first, first + 3, first + 2);
      else face.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uvs), 2));
  geometry.setIndex([...coping, ...face]);
  geometry.addGroup(0, coping.length, 0);
  geometry.addGroup(coping.length, face.length, 1);
  geometry.computeVertexNormals();
  return geometry;
}
