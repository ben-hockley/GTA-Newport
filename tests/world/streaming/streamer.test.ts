import { BufferGeometry, MeshStandardNodeMaterial } from 'three/webgpu';
import { expect, test } from 'vitest';
import { city, ringRoad } from '../../../src/dev/streaming/city.ts';
import { EventBus } from '../../../src/engine/events.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { settings } from '../../../src/engine/settings.ts';
import { distanceTo } from '../../../src/world/buildings/block.ts';
import type { Plot } from '../../../src/world/buildings/plot.ts';
import { buildingRow } from '../../../src/world/buildings/row.ts';
import type { BuildRequest, BuildResult } from '../../../src/world/streaming/build.ts';
import { Focus } from '../../../src/world/streaming/focus.ts';
import { allChunks, CHUNK_SIZE, chunkIndex } from '../../../src/world/streaming/grid.ts';
import { casterGeometry, PatchMesh, StreamMesh } from '../../../src/world/streaming/mesh.ts';
import { Pieces } from '../../../src/world/streaming/pieces.ts';
import { type ChunkSource, Solids } from '../../../src/world/streaming/solids.ts';
import { Streamer } from '../../../src/world/streaming/streamer.ts';
import { FRAME_BYTES, FRAME_MESHES, Uploads } from '../../../src/world/streaming/uploads.ts';
import { fineReach, Footprints } from '../../../src/world/streaming/view.ts';
import { solidGroups, type SolidGroup } from '../../../src/world/streaming/shapes.ts';
import { type Builder, BuildQueue } from '../../../src/world/streaming/workers.ts';
import { map, profiles } from '../props/data.ts';

const PATIENT = { timeout: 60_000 };
const plots = city(map, () => 0, 0);

/** Lets everything that is waiting for a promise move on. */
const breathe = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Takes a set number of frames for each build, and makes one triangle. */
class SlowBuilder implements Builder {
  static waiting: { frames: number; finish: () => void }[] = [];
  readonly #frames: number;

  constructor(frames: number) {
    this.#frames = frames;
  }

  static frame(): void {
    for (const job of SlowBuilder.waiting) if (--job.frames <= 0) job.finish();
    SlowBuilder.waiting = SlowBuilder.waiting.filter(({ frames }) => frames > 0);
  }

  build({ level }: BuildRequest): Promise<BuildResult> {
    const shape = { position: new Float32Array(9), index: new Uint16Array(3), sphere: [0, 0, 0, 1] as const };
    const result: BuildResult = {
      surfaces: [{ ...shape, name: level < 2 ? 'red-brick' : 'far', normal: new Int8Array(12), uv: new Float32Array(6), tint: new Uint8Array(12), grime: new Float32Array(3) }],
      ...(level === 0 ? { caster: { ...shape, position: new Float32Array(9), index: new Uint16Array(3) } } : {}),
    };
    return this.#after(result);
  }

  solids(plots: readonly Plot[]): Promise<SolidGroup[]> {
    return this.#after(solidGroups(plots));
  }

  #after<T>(result: T): Promise<T> {
    if (this.#frames === 0) return Promise.resolve(result);
    return new Promise((resolve) => {
      SlowBuilder.waiting.push({ frames: this.#frames, finish: () => { resolve(result); } });
    });
  }

  dispose(): void {
    SlowBuilder.waiting = [];
  }
}

async function start(frames: number, own = plots, sources: ChunkSource[] = []): Promise<{ streamer: Streamer; events: EventBus }> {
  const events = new EventBus();
  const physics = await createPhysicsWorld();
  const streamer = new Streamer({
    world: { events, physics, settings },
    builders: [new SlowBuilder(frames), new SlowBuilder(frames), new SlowBuilder(frames)],
    materials: { get: () => Promise.resolve(new MeshStandardNodeMaterial()) },
    plots: own,
    sources,
    onError: (error) => { throw error; },
  });
  return { streamer, events };
}

const shownMeshes = ({ object }: Streamer): StreamMesh[] => object.children.filter((child): child is StreamMesh => child instanceof StreamMesh && child.shown);

test('the grid covers the map, and a place belongs to the chunk around it', () => {
  const chunks = allChunks();
  expect(new Set(chunks.map(({ id }) => id)).size).toBe(chunks.length);
  for (const [x, z] of [[0, 0], [-0.1, -0.1], [-1150, -800], [1349, 1549], [300, -450]] as const) {
    const chunk = chunks[chunkIndex(x, z)];
    if (!chunk) throw new Error('no chunk');
    expect(x >= chunk.minX && x < chunk.minX + CHUNK_SIZE && z >= chunk.minZ && z < chunk.minZ + CHUNK_SIZE).toBe(true);
  }
});

test('what lies ahead is nearer and more urgent than what lies behind', () => {
  const focus = new Focus();
  for (let i = 0; i <= 120; i++) focus.move((i * 50) / 60, 0, 1 / 60);
  expect(focus.speed).toBeCloseTo(50, 0);
  const area = (x: number) => ({ minX: x - 10, maxX: x + 10, minZ: -10, maxZ: 10 });
  expect(focus.nearest(area(focus.x + 160))).toBeLessThan(5);
  expect(focus.nearest(area(focus.x - 160))).toBeCloseTo(150, 0);
  expect(focus.urgency(area(focus.x + 160))).toBeLessThan(focus.urgency(area(focus.x - 160)));
  expect(focus.move(500, 500, 1 / 60)).toBe(true);
  expect(focus.speed).toBe(0);
  expect(fineReach(0)).toBeGreaterThan(fineReach(50));
});

test('a frame sends a limited amount, and a batch is ready only after it was drawn', () => {
  const uploads = new Uploads();
  const mesh = (bytes: number): StreamMesh => {
    const own = Object.create(StreamMesh.prototype, { bytes: { value: bytes }, parent: { value: null } }) as StreamMesh;
    return own;
  };
  let ready = 0;
  const batch = (meshes: StreamMesh[]): void => { uploads.add({ meshes, ready: () => { ready++; } }); };
  batch(Array.from({ length: FRAME_MESHES + 1 }, () => mesh(1)));
  batch([mesh(FRAME_BYTES * 2)]);
  batch([mesh(1)]);
  uploads.update();
  expect([ready, uploads.size]).toEqual([0, FRAME_MESHES + 3]);
  uploads.update();
  // The last small one is on its way. The big one waits, because the two do not fit in one frame.
  expect(ready).toBe(0);
  uploads.update();
  expect(ready).toBe(1);
  uploads.update();
  uploads.update();
  expect([ready, uploads.size]).toEqual([3, 0]);
});

test('after arriving, everything near is there and nothing is drawn twice', PATIENT, async () => {
  const { streamer } = await start(0);
  await streamer.arrive(-70, 110);
  expect(streamer.stats).toMatchObject({ building: 0, uploading: 0 });
  expect(streamer.shows(-70, 110)).toBe(true);
  const levels = new Set(shownMeshes(streamer).map(({ name }) => name));
  expect(levels).toEqual(new Set(['far', 'red-brick', 'shadow']));
  // Nothing is still fading.
  for (const mesh of shownMeshes(streamer)) {
    expect(mesh.fade).toBe(1);
    if (mesh instanceof PatchMesh) for (const patch of mesh.patches) expect([0, 1]).toContain(patch);
  }
  streamer.dispose();
  expect(streamer.object.children).toHaveLength(0);
});

test('a lap of the ring at 180 km/h never reaches a chunk that is not loaded', PATIENT, async () => {
  const ring = ringRoad(map, profiles);
  const first = ring[0] ?? [0, 0, 0];
  // Far slower than real workers: 0.2 s for every mesh.
  const { streamer } = await start(12);
  const arrival = streamer.arrive(first[0], first[2]);
  // Enough frames for all that the first place needs.
  while (streamer.stats.building > 0) {
    SlowBuilder.frame();
    await breathe();
  }
  await arrival;
  streamer.solids.finish(streamer.body);
  const dt = 1 / 60;
  let [x, z, leg, frames, missing] = [first[0], first[2], 1, 0, 0];
  for (let i = 0; i < 4; i++) streamer.step(x, z, dt);
  while (leg < ring.length) {
    // One frame's travel along the line.
    let left = 50 * dt;
    while (left > 0 && leg < ring.length) {
      const [tx, , tz] = ring[leg] ?? first;
      const away = Math.hypot(tx - x, tz - z);
      const share = Math.min(left / (away || 1), 1);
      [x, z] = [x + (tx - x) * share, z + (tz - z) * share];
      left -= away;
      if (left >= 0) leg++;
    }
    SlowBuilder.frame();
    await breathe();
    streamer.step(x, z, dt);
    streamer.update(x, z, dt);
    if (!streamer.solids.has(x, z) || !streamer.shows(x, z)) missing++;
    frames++;
  }
  expect(frames).toBeGreaterThan(6000);
  expect(missing).toBe(0);
  streamer.dispose();
});

test('chunks are announced once they are solid, and again before they go', PATIENT, async () => {
  const events = new EventBus();
  const physics = await createPhysicsWorld();
  const chunks = allChunks();
  const street = buildingRow({ style: 'victorian-terrace', seed: 1, from: [10, 60], to: [60, 60] });
  const sources = { loaded: 0, unloaded: 0 };
  const source: ChunkSource = {
    load: async () => {
      await breathe();
      sources.loaded++;
      return () => { sources.unloaded++; };
    },
  };
  const queue = new BuildQueue([new SlowBuilder(0)], (error) => { throw error; });
  const solids = new Solids({ events, physics }, queue, chunks, chunks.map((_, i) => (i === chunkIndex(10, 60) ? street : [])), [source], (error) => { throw error; });
  const loaded = new Set<string>();
  let colliders = 0;
  let announced = 0;
  events.on('chunkLoaded', ({ chunk }) => {
    expect(loaded.has(chunk.id)).toBe(false);
    loaded.add(chunk.id);
    announced++;
    if (chunk.id === '0,0') colliders = physics.colliders.len();
  });
  events.on('chunkUnloaded', ({ chunk }) => {
    expect(loaded.delete(chunk.id)).toBe(true);
    if (chunk.id === '0,0') expect(physics.colliders.len()).toBeGreaterThan(0);
  });
  const focus = new Focus();
  const steps = async (count: number, speed: number): Promise<void> => {
    for (let i = 0; i < count; i++) {
      focus.move(focus.x + speed / 60, 60, 1 / 60);
      announced = 0;
      solids.update(focus);
      expect(announced).toBeLessThanOrEqual(1);
      queue.pump();
      physics.step();
      await breathe();
    }
  };
  focus.move(30, 60, 0);
  await steps(30, 0);
  expect(solids.has(30, 60)).toBe(true);
  expect(colliders).toBe(1);
  expect(loaded.size).toBe(solids.count);
  await steps(900, 50);
  expect(solids.has(30, 60)).toBe(false);
  expect(solids.has(focus.x, 60)).toBe(true);
  expect(physics.colliders.len()).toBe(0);
  expect(sources.loaded - sources.unloaded).toBe(solids.count);
  solids.dispose();
  expect(sources.unloaded).toBe(sources.loaded);
});

test('a dropped mesh is used again, and its geometry is freed twice in case three.js was still compiling it', () => {
  const pieces = new Pieces(new BuildQueue([], () => undefined), {} as never, new Uploads());
  const look = { solid: new MeshStandardNodeMaterial(), fading: new MeshStandardNodeMaterial() };
  const [first, second] = [new BufferGeometry(), new BufferGeometry()];
  let freed = 0;
  first.addEventListener('dispose', () => { freed++; });
  pieces.trim(1, 10);
  const mesh = pieces.mesh(first, look, true);
  if (!(mesh instanceof PatchMesh)) throw new Error('not a mesh with patches');
  pieces.group.add(mesh);
  mesh.show(true);
  mesh.setPatch(3, 0.5);
  mesh.shaded[2] = 1;
  mesh.views.near = false;
  pieces.forget([mesh]);
  expect([freed, mesh.parent]).toEqual([1, null]);
  expect(pieces.mesh(second, look, true)).toBe(mesh);
  expect(mesh).toMatchObject({ geometry: second, material: look.solid, fade: 1, shown: false, visible: false, views: { scene: true, near: true, wide: true } });
  expect([mesh.patches[3], mesh.shaded[2]]).toEqual([1, 0]);
  expect(pieces.mesh(new BufferGeometry(), look, true)).not.toBe(mesh);
  pieces.trim(1, 1000);
  expect(freed).toBe(1);
  pieces.trim(1, 1210);
  pieces.trim(1, 3000);
  expect(freed).toBe(2);
});

test('a mesh gives its memory back at once, and still says what kind of numbers it had', () => {
  const [position, index] = [new Float32Array(9), new Uint16Array(3)];
  const look = { solid: new MeshStandardNodeMaterial(), fading: new MeshStandardNodeMaterial() };
  const mesh = new StreamMesh(casterGeometry({ position, index, sphere: [0, 0, 0, 1] }), look);
  for (let i = 0; i < 2; i++) mesh.release();
  expect([position.buffer.byteLength, index.buffer.byteLength]).toEqual([0, 0]);
  expect(mesh.geometry.getAttribute('position').array).toEqual(new Float32Array());
  expect(mesh.geometry.index?.array).toEqual(new Uint16Array());
});

test('the quick distance to buildings is the same as in the buildings folder', () => {
  const some = plots.slice(0, 40);
  const ground = new Footprints(some);
  for (let i = 0; i < 200; i++) {
    const [x, z] = [(some[0]?.x ?? 0) + 80 * Math.sin(i * 1.7), (some[0]?.z ?? 0) + 80 * Math.cos(i * 2.3)];
    expect(ground.distanceTo(x, z)).toBeCloseTo(distanceTo(some, x, z), 6);
  }
});
