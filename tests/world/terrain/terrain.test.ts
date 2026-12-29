import { expect, test } from 'vitest';
import { PerspectiveCamera } from 'three/webgpu';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../../src/engine/physics.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { FAR, NEAR, pack, unpack } from '../../../src/world/terrain/format.ts';
import { open } from '../../../src/world/rail/portals.ts';
import { createPatch } from '../../../src/world/terrain/ground-mesh.ts';
import { HeightField } from '../../../src/world/terrain/heights.ts';
import { CHUNK_CELLS, ChunkSelector, LEVELS, STRIDE } from '../../../src/world/terrain/lod.ts';
import { createQuayWalls, WALL_OFFSET } from '../../../src/world/terrain/quay-wall.ts';
import { basins, ground, quays, terrain } from './data.ts';

/** The same points on every run, spread over the map. */
const places = Array.from({ length: 400 }, (_, i): [number, number] => [
  -1150 + ((i * 0.618034) % 1) * 2500,
  -800 + ((i * 0.754878) % 1) * 2350,
]);

test('heights survive being packed', () => {
  const again = unpack(pack(terrain));
  expect(again.near).toEqual(terrain.near);
  expect(again.far).toEqual(terrain.far);
  expect(again.cover.mud).toEqual(terrain.cover.mud);
  expect(() => unpack(new Uint8Array(10))).toThrow('terrain:build');
});

test('the backdrop meets the edge of the near ground', () => {
  const far = new HeightField(FAR, terrain.far);
  const { minX, minZ, step, columns, rows } = NEAR;
  for (let i = 0; i < columns; i++) {
    for (const row of [0, rows - 1]) {
      const gap = ground.sample(i, row) - far.heightAt(minX + i * step, minZ + row * step);
      expect(Math.abs(gap)).toBeLessThan(0.02);
    }
  }
});

test('physics stands on the same surface that is drawn, and on the quays', async () => {
  const world = await createPhysicsWorld();
  const walls = createQuayWalls(quays);
  addGround(world, ground, walls);
  world.step();
  const hit = new CastHit();
  const drop = (x: number, z: number): number => {
    const down = { x: 0, y: -1, z: 0 };
    expect(castRay(world, { x, y: 200, z }, down, 400, queryGroups('static'), hit)).toBe(true);
    return hit.point.y;
  };
  const byQuay = (x: number, z: number): boolean =>
    quays.some(({ points }) => points.some(([px = 0, pz = 0]) => Math.hypot(px - x, pz - z) < 8));
  // The mouths of the railway's tunnel are open, down to its own floor.
  const inTunnel = (x: number, z: number): boolean => open(Math.floor((x - NEAR.minX) / NEAR.step), Math.floor((z - NEAR.minZ) / NEAR.step));
  // Also at whole metres, which lie on the lines of the grid.
  for (const [x, z] of [...places, ...places.map(([x, z]) => [Math.round(x), Math.round(z)] as const)]) {
    if (!byQuay(x, z) && !inTunnel(x, z)) expect(drop(x, z)).toBeCloseTo(ground.heightAt(x, z), 1);
  }
  for (const { id, points, top, bank } of quays) {
    if (basins.some((basin) => basin.id === id)) continue;
    const [x = 0, z = 0] = points[Math.floor(points.length / 2)] ?? [];
    const out = bank === 'west' ? 1 : -1;
    expect(drop(x + out, z)).toBeCloseTo(top + 0.14, 1);
    // Just past the wall there is only mud, far below.
    expect(drop(x + out * (WALL_OFFSET + 1), z)).toBeLessThan(top - 5);
  }
  world.free();
});

test('a dock has a level quayside, upright walls all round and deep water', async () => {
  const world = await createPhysicsWorld();
  addGround(world, ground, createQuayWalls(quays));
  world.step();
  const hit = new CastHit();
  const drop = (x: number, z: number): number => {
    expect(castRay(world, { x, y: 200, z }, { x: 0, y: -1, z: 0 }, 400, queryGroups('static'), hit)).toBe(true);
    return hit.point.y;
  };
  // The ditches have no quays.
  const walled = basins.flatMap((basin) => quays.filter(({ id }) => id === basin.id).map(({ top }) => ({ ...basin, top })));
  expect(walled.map(({ id }) => id)).toEqual(['alexandra-docks']);
  for (const { level, outline, top } of walled) {
    expect(level).toBeLessThan(top - 1);
    outline.forEach(([ax = 0, az = 0], i) => {
      const [bx = 0, bz = 0] = outline[(i + 1) % outline.length] ?? [];
      // The gates, which meet at an angle, are a landmark.
      if (ax !== bx && az !== bz) return;
      const length = Math.hypot(bx - ax, bz - az);
      const [outX, outZ] = [(bz - az) / length, (ax - bx) / length];
      // Also right by the corners, where two walls meet.
      for (const along of [0.4, length / 3, length / 2, length - 0.4]) {
        const [x, z] = [ax + ((bx - ax) * along) / length, az + ((bz - az) * along) / length];
        // The road over the lock hides the coping.
        if (Math.abs(x + 36) > 8) expect(drop(x + outX * 0.3, z + outZ * 0.3)).toBeCloseTo(top + 0.14, 1);
        if (Math.min(along, length - along) > 1) expect(drop(x - outX * 0.3, z - outZ * 0.3)).toBeLessThan(level - 5);
      }
    });
  }
  world.free();
});

test('a lake is shallow, and its bank stands above the water all round', () => {
  const lakes = basins.filter(({ id }) => !quays.some((quay) => quay.id === id) && id.endsWith('-lake'));
  expect(lakes.map(({ id }) => id)).toEqual(['tredegar-lake']);
  for (const { level, outline } of lakes) {
    const middle = [0, 1].map((axis) => outline.reduce((sum, point) => sum + (point[axis] ?? 0), 0) / outline.length);
    const depth = level - ground.heightAt(middle[0] ?? 0, middle[1] ?? 0);
    expect(depth).toBeGreaterThan(1.5);
    expect(depth).toBeLessThan(2.5);
    outline.forEach(([ax = 0, az = 0], i) => {
      const [bx = 0, bz = 0] = outline[(i + 1) % outline.length] ?? [];
      for (const t of [0, 0.25, 0.5, 0.75]) expect(ground.heightAt(ax + (bx - ax) * t, az + (bz - az) * t)).toBeGreaterThan(level);
    });
  }
});

test('the ditches of the levels hold water between banks that one can walk up', () => {
  const ditches = basins.filter(({ id }) => !quays.some((quay) => quay.id === id) && !id.endsWith('-lake'));
  expect(ditches.length).toBeGreaterThan(2);
  for (const { id, level, outline } of ditches) {
    outline.forEach(([ax = 0, az = 0], i) => {
      const [bx = 0, bz = 0] = outline[(i + 1) % outline.length] ?? [];
      const length = Math.hypot(bx - ax, bz - az);
      const [outX, outZ] = [(bz - az) / length, (ax - bx) / length];
      for (let along = 4; along < length - 4; along += 7) {
        const [x, z] = [ax + ((bx - ax) * along) / length, az + ((bz - az) * along) / length];
        const place = `${id} at ${String(x)}, ${String(z)}`;
        // The sheet ends inside the bank, and there is water at its foot.
        expect(ground.heightAt(x + outX * 0.5, z + outZ * 0.5), place).toBeGreaterThan(level + 0.3);
        expect(ground.heightAt(x - outX * 2.5, z - outZ * 2.5), place).toBeLessThan(level - 0.5);
        for (let out = -2.5; out < 2; out += 0.5) {
          const rise = ground.heightAt(x + outX * (out + 0.5), z + outZ * (out + 0.5)) - ground.heightAt(x + outX * out, z + outZ * out);
          expect(rise / 0.5, place).toBeLessThan(1.05);
        }
      }
    });
  }
});

test('skirts are deeper than any gap between neighbouring chunks', () => {
  const selector = new ChunkSelector(ground);
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 6000);
  const cracks: string[] = [];
  let pairs = 0;
  for (const [x, z] of places.filter((_, i) => i % 16 === 0)) {
    for (const height of [2, 150]) {
      camera.position.set(x, Math.max(ground.heightAt(x, z), -5) + height, z);
      camera.lookAt(0, 0, 300);
      camera.updateMatrixWorld();
      selector.select(camera);
      const drawn = new Map<string, { step: number; skirt: number; sunk: number }>();
      selector.lists.forEach(({ data, count }, level) => {
        for (let i = 0; i < count; i++) {
          const [column = 0, row = 0, skirt = 0, sunk = 0] = data.subarray(i * STRIDE, (i + 1) * STRIDE);
          drawn.set(`${String(column)},${String(row)}`, { step: level < LEVELS ? 2 ** level : 1, skirt, sunk });
        }
      });
      expect(drawn.size).toBeGreaterThan(0);
      for (const [key, chunk] of drawn) {
        const [column = 0, row = 0] = key.split(',').map(Number);
        for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
          const other = drawn.get(`${String(column + dx * CHUNK_CELLS)},${String(row + dz * CHUNK_CELLS)}`);
          if (!other || other.step === chunk.step) continue;
          pairs++;
          const edge = (along: number, step: number): number => {
            const at = (n: number): number =>
              ground.sample(column + dx * CHUNK_CELLS + dz * n, row + dz * CHUNK_CELLS + dx * n);
            const first = Math.floor(along / step) * step;
            return at(first) + ((along - first) / step) * (at(first + step) - at(first));
          };
          for (let n = 0; n < CHUNK_CELLS; n++) {
            const gap = edge(n, chunk.step) - chunk.sunk - edge(n, other.step) + other.sunk;
            // The higher side hangs its skirt over the gap.
            if (gap >= chunk.skirt || -gap >= other.skirt) cracks.push(`${key} at ${String(n)}`);
          }
        }
      }
    }
  }
  expect(cracks).toEqual([]);
  expect(pairs).toBeGreaterThan(500);
});

test('chunks far away are drawn with fewer triangles', () => {
  const selector = new ChunkSelector(ground);
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 6000);
  camera.position.set(330, 220, 620);
  camera.lookAt(0, 0, 60);
  selector.lists.forEach((list) => (list.count = 0));
  camera.updateMatrixWorld();
  selector.select(camera);
  const triangles = selector.lists.reduce((sum, { count }, level) => sum + count * 2 * (CHUNK_CELLS >> level) ** 2, 0);
  expect(triangles).toBeLessThan(600_000);
});

test.each([64, 4])('a patch of %i squares faces up and has a skirt all round', (cells) => {
  const { positions, index } = createPatch(cells);
  expect(index.length / 3).toBe(2 * cells * cells + 8 * cells);
  for (let i = 0; i < cells * cells * 6; i += 3) {
    const [a = 0, b = 0, c = 0] = index.subarray(i, i + 3);
    const at = (vertex: number, axis: number): number => positions[vertex * 3 + axis] ?? 0;
    const up = (at(b, 2) - at(a, 2)) * (at(c, 0) - at(a, 0)) - (at(b, 0) - at(a, 0)) * (at(c, 2) - at(a, 2));
    expect(up).toBeGreaterThan(0);
  }
  expect(Math.max(...index)).toBe(positions.length / 3 - 1);
});
