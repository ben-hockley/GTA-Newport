/**
 * /dev/nav: works out where people can walk, for `npm run crowd:build`. See `tools/crowd/README.md`.
 *
 * It starts everything in the world that is solid, without drawing it, and moves a player who is not there from
 * square to square. Whatever a district makes solid is therefore in the data without a word about it here.
 */
import { init } from 'recast-navigation';
import { Quaternion, Vector3, WebGPURenderer } from 'three/webgpu';
import { SolidReader } from '../../../tools/crowd/solids.ts';
import { buildTile, type CrossingShape, MARGIN } from '../../../tools/crowd/tile.ts';
import type { MapData } from '../../../tools/map/types.ts';
import type { WalkFile } from '../../../tools/roads/types.ts';
import { Area, ORIGIN, TILE } from '../../ai/crowd/grid.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { loadSystems, systems } from '../../engine/registry.ts';
import { loadDistricts, override } from '../../world/props/districts.ts';
import { dressStreets } from '../../world/props/streets.ts';
import type { Profiles } from '../../world/roads/layout.ts';
import { loadRoads } from '../../world/roads/load.ts';
import { Surface } from '../../world/roads/surface.ts';
import { allChunks, CHUNK_SIZE } from '../../world/streaming/grid.ts';
import { loadTerrain } from '../../world/terrain/load.ts';
import districts from '../../../data/map/districts.json';
import landmarks from '../../../data/map/landmarks.json';
import rail from '../../../data/map/rail.json';
import river from '../../../data/map/river.json';
import roads from '../../../data/map/roads.json';
import walkFile from '../../../data/generated/nav/walk.json';

/** Tiles along the side of a square that is done in one go. Props are solid within 70 m of the player. */
const SQUARE = 2;
/** Milliseconds between two frames, for six steps each. */
const FRAME = 100;
/** Frames after the chunks are there. Props get their bodies a few at a time. */
const SETTLE = 14;
/** Metres that the outline of a crossing reaches over the kerbs. */
const OVERLAP = 0.5;

export interface NavBuilder {
  /** The tiles of the square with this first tile, as base64. */
  build(x: number, z: number): Promise<{ x: number; z: number; data: string }[]>;
  /** Where bus shelters stand. `turn` is their front, as for props. */
  shelters(): Promise<{ x: number; z: number; turn: number }[]>;
}

declare global {
  interface Window {
    __nav?: Promise<NavBuilder>;
  }
}

function outline({ ends: [a, b], depth }: WalkFile['crossings'][number]): CrossingShape {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const length = Math.hypot(dx, dz) || 1;
  const [ux, uz] = [dx / length, dz / length];
  const half = depth / 2;
  const corner = (end: readonly number[], along: number, side: number): [number, number] => [(end[0] ?? 0) + ux * along - uz * side, (end[2] ?? 0) + uz * along + ux * side];
  return {
    corners: [corner(a, -OVERLAP, -half), corner(b, OVERLAP, -half), corner(b, OVERLAP, half), corner(a, -OVERLAP, half)],
    low: Math.min(a[1], b[1]) - 0.6,
    high: Math.max(a[1], b[1]) + 0.8,
  };
}

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

async function start(): Promise<NavBuilder> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  if (!canvas) throw new Error('the page has no canvas');
  const renderer = new WebGPURenderer({ canvas });
  await Promise.all([renderer.init(), init(), loadSystems()]);
  graphics.renderer = renderer;
  graphics.setDraw(() => undefined);
  const game = new Game({ systems: systems.list().filter(({ id }) => id === 'render/materials' || (/^world\/(?!terrain$)/.test(id) && !id.endsWith('-view'))) });
  game.camera.camera.position.set(0, 7, 17);
  await game.start();

  const { world } = game;
  const [{ mesh }, { near }] = await Promise.all([loadRoads(), loadTerrain()]);
  const driven = new Surface(mesh, ['asphalt', 'asphalt-worn']);
  const solids = new SolidReader({
    areaOf(x, y, z, surface) {
      const road = surface === 'asphalt' ? driven.heightAt(x, z, y + 0.1) : undefined;
      if (road !== undefined && y - road < 0.1) return Area.road;
      if (surface === 'water') return 0;
      return surface === 'grass' ? Area.open : Area.paved;
    },
    heightAt: (x, z) => near.heightAt(x, z),
  });
  const crossings = (walkFile as unknown as WalkFile).crossings.map(outline);

  const position = new Vector3();
  world.attach(world.player, 'transform', { position, rotation: new Quaternion() });
  const known = new Set(allChunks().map(({ id }) => id));
  const loaded = new Set<string>();
  // The first chunks are there before anyone can listen.
  world.events.on('chunkLoaded', ({ chunk }) => loaded.add(chunk.id));
  world.events.on('chunkUnloaded', ({ chunk }) => loaded.delete(chunk.id));
  let time = 0;
  const run = async (frames: number): Promise<void> => {
    for (let i = 0; i < frames; i++) {
      game.frame((time += FRAME));
      // Workers and sources answer in between.
      await new Promise((resolve) => setTimeout(resolve));
    }
  };
  // Far from everything, so that every chunk comes in again and is heard.
  position.set(0, 0, 1e5);
  await run(60);

  return {
    async shelters() {
      const { default: profiles } = await import('../../../data/terrain/profiles.json');
      const map = { districts, landmarks: landmarks.landmarks, rail, river, roads } as unknown as MapData;
      return override(dressStreets(map, profiles as unknown as Profiles).placements, await loadDistricts()).filter(({ prop }) => prop === 'bus-shelter').map(({ x, z, turn }) => ({ x, z, turn }));
    },
    async build(x, z) {
      const side = SQUARE * TILE;
      const [minX, minZ] = [ORIGIN.x + x * TILE, ORIGIN.z + z * TILE];
      const limits = [minX - MARGIN, minZ - MARGIN, minX + side + MARGIN, minZ + side + MARGIN] as const;
      position.set(minX + side / 2, near.heightAt(minX + side / 2, minZ + side / 2), minZ + side / 2);
      const wanted: string[] = [];
      for (let column = Math.floor(limits[0] / CHUNK_SIZE); column <= Math.floor(limits[2] / CHUNK_SIZE); column++) {
        for (let row = Math.floor(limits[1] / CHUNK_SIZE); row <= Math.floor(limits[3] / CHUNK_SIZE); row++) wanted.push(`${String(column)},${String(row)}`);
      }
      for (let i = 0; i < 300 && !wanted.every((id) => loaded.has(id) || !known.has(id)); i++) await run(1);
      const missing = wanted.filter((id) => !loaded.has(id) && known.has(id));
      if (missing.length > 0) console.warn(`chunks ${missing.join(' and ')} did not load`);
      await run(SETTLE);
      solids.read(world.physics, limits);
      const tiles = [];
      for (let i = 0; i < SQUARE; i++) {
        for (let k = 0; k < SQUARE; k++) {
          const [x0, z0] = [minX + i * TILE, minZ + k * TILE];
          const data = buildTile(x + i, z + k, solids.within([x0 - MARGIN, z0 - MARGIN, x0 + TILE + MARGIN, z0 + TILE + MARGIN]), crossings.filter(({ corners }) =>
            corners.some(([cx]) => cx > x0 - MARGIN) && corners.some(([cx]) => cx < x0 + TILE + MARGIN) && corners.some(([, cz]) => cz > z0 - MARGIN) && corners.some(([, cz]) => cz < z0 + TILE + MARGIN)));
          if (data) tiles.push({ x: x + i, z: z + k, data: base64(data) });
        }
      }
      return tiles;
    },
  };
}

window.__nav = start();
window.__nav.then(
  () => { document.title = 'Ready'; },
  (error: unknown) => {
    console.error(error);
    document.title = 'Failed';
  },
);
