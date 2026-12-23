/** Turns one RGBA image into KTX2 with mipmaps. Runs in a worker because each takes seconds. */
import { parentPort, workerData } from 'node:worker_threads';
import { encodeToKTX2 } from 'ktx2-encoder';
import type { EncodeJob } from './textures.ts';

const { data, width, height, use } = workerData as EncodeJob;
const color = use === 'color' || use === 'fineColor';

const result = await encodeToKTX2(data, {
  imageDecoder: () => Promise.resolve({ data, width, height }),
  isKTX2File: true,
  generateMipmap: true,
  // Also makes the encoder average colour mipmaps in linear light.
  isPerceptual: color,
  isSetKTX2SRGBTransferFunc: color,
  isNormalMap: use === 'normal',
  // ETC1S is six times smaller, but it ties the channels together. Roughness and occlusion come out
  // badly (25 dB against 35), so only colour uses it. For UASTC, level 2 gains 0.1 dB and takes three
  // times as long, and RDO makes files only 2% smaller.
  ...(use === 'color'
    ? { isUASTC: false, qualityLevel: 230, compressionLevel: 2 }
    : { isUASTC: true, uastcLDRQualityLevel: 1, needSupercompression: true }),
});
parentPort?.postMessage(result, [result.buffer as ArrayBuffer]);
