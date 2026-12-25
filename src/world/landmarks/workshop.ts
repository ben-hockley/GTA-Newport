import type { District } from './gather.ts';
import type { Answer } from './gather.worker.ts';
import { urlOf } from './load.ts';
import type { LandmarkPlace } from './places.ts';

/**
 * Reads the models of a district and puts them together in a worker of its own. On the main thread that would stop
 * the game for half a second. The worker ends with the job, because it keeps tens of megabytes.
 */
export function prepareLandmarks(places: readonly LandmarkPlace[]): Promise<District> {
  // A worker of a build has another address, so relative ones would not do.
  const urls = places.map(({ model }) => new URL(urlOf(model), window.location.href).href);
  return new Promise<District>((resolve, reject) => {
    const worker = new Worker(new URL('./gather.worker.ts', import.meta.url), { type: 'module', name: 'landmarks' });
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      worker.terminate();
      if ('error' in data) reject(new Error(data.error));
      else resolve(data.district);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'The worker for landmarks failed to start'));
    };
    worker.postMessage({ places, urls });
  });
}
