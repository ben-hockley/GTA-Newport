import type { World } from '../../engine/contracts.ts';
import { BuildingFactory } from '../buildings/block.ts';
import { decalCells } from '../buildings/decals.ts';
import type { Plot } from '../buildings/plot.ts';
import type { ChunkSource } from './solids.ts';
import { Streamer } from './streamer.ts';
import { startWorkers } from './workers.ts';

const NOTHING = { get: () => Promise.reject(new Error('There are no buildings')) };

/** Loads the parts and materials of buildings, if there are any buildings, and starts the workers. */
export async function startStreamer(world: World, { plots, sources }: { plots: readonly Plot[]; sources: readonly ChunkSource[] }): Promise<{ streamer: Streamer; dispose: () => void }> {
  const factory = plots.length > 0 ? await BuildingFactory.load() : undefined;
  const builders = factory ? startWorkers({ kit: factory.kit, decals: decalCells }) : [];
  const streamer = new Streamer({ world, builders, materials: factory?.materials ?? NOTHING, plots, sources });
  if (factory) await streamer.prepare();
  return {
    streamer,
    dispose: () => {
      streamer.dispose();
      factory?.dispose();
    },
  };
}
