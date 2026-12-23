import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import sharp from 'sharp';

export type TextureUse = 'color' | 'fineColor' | 'normal' | 'orm';

export interface EncodeJob {
  data: Uint8Array;
  width: number;
  height: number;
  use: TextureUse;
}

const LIMIT = Math.max(1, availableParallelism() - 1);
let running = 0;
const waiting: (() => void)[] = [];

/** Encodes to KTX2, a few images at a time. */
export async function encode(job: EncodeJob): Promise<Uint8Array> {
  if (running >= LIMIT) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      const worker = new Worker(new URL('./encode-worker.ts', import.meta.url), {
        workerData: job,
        stdout: true, // Swallows the encoder's progress report.
      });
      worker.once('message', resolve);
      worker.once('error', reject);
      worker.once('exit', (code) => {
        reject(new Error(`texture encoder stopped with code ${String(code)}`));
      });
    });
  } finally {
    running--;
    waiting.shift()?.();
  }
}

type Image = string | Uint8Array;

async function pixels(image: Image, width: number, height: number): Promise<Buffer> {
  return sharp(image).resize(width, height, { fit: 'fill' }).toColourspace('srgb').ensureAlpha().raw().toBuffer();
}

/** Resizes an image to exactly `width` x `height` and encodes it. */
export async function encodeImage(
  image: Image,
  width: number,
  height: number,
  use: TextureUse,
): Promise<Uint8Array> {
  return encode({ data: new Uint8Array(await pixels(image, width, height)), width, height, use });
}

/** Packs separate grey maps into red, green and blue. A missing map gets a constant value. */
export async function encodeOrm(
  maps: { occlusion?: Image; roughness: Image; metalness?: Image },
  size: number,
): Promise<Uint8Array> {
  const [occlusion, roughness, metalness] = await Promise.all(
    [maps.occlusion, maps.roughness, maps.metalness].map(async (map) =>
      map === undefined ? undefined : pixels(map, size, size),
    ),
  );
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = occlusion?.[i] ?? 255;
    data[i + 1] = roughness?.[i] ?? 255;
    data[i + 2] = metalness?.[i] ?? 0;
    data[i + 3] = 255;
  }
  return encode({ data, width: size, height: size, use: 'orm' });
}

/** Rounds down to a power of two, at most `max`. GPUs need this for tiling compressed mipmaps. */
export function outputSize(pixels: number, max: number): number {
  return Math.max(4, 2 ** Math.floor(Math.log2(Math.min(pixels, max))));
}
