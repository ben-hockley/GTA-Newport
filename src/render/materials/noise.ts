import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three/webgpu';

/** Mulberry32: small, fast and the same everywhere. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * Smooth noise that repeats at the edges, from 0 to 1 with an average near 0.5. `first` is how many
 * bumps fit across the picture; each further layer doubles that and is `falloff` times as strong.
 */
export function tilingNoise(size: number, first: number, layers: number, falloff: number, seed: number): Float32Array {
  const random = seeded(seed);
  const result = new Float32Array(size * size);
  let strength = 1;
  let total = 0;
  for (let layer = 0, cells = first; layer < layers; layer++, cells *= 2) {
    const dots = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number): number => dots[(y % cells) * cells + (x % cells)] ?? 0;
    for (let y = 0; y < size; y++) {
      const v = (y / size) * cells;
      const y0 = Math.floor(v);
      const fy = (v - y0) ** 2 * (3 - 2 * (v - y0));
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells;
        const x0 = Math.floor(u);
        const fx = (u - x0) ** 2 * (3 - 2 * (u - x0));
        const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
        const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
        const i = y * size + x;
        result[i] = (result[i] ?? 0) + (top * (1 - fy) + bottom * fy) * strength;
      }
    }
    total += strength;
    strength *= falloff;
  }
  // Layers average out, so stretch the result back over the whole range.
  let low = Infinity;
  let high = -Infinity;
  for (const value of result) {
    low = Math.min(low, value / total);
    high = Math.max(high, value / total);
  }
  return result.map((value) => (value / total - low) / (high - low));
}

function texture(size: number, pixel: (i: number) => [number, number, number, number]): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) data.set(pixel(i).map((value) => Math.round(value * 255)), i * 4);
  const result = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  result.colorSpace = NoColorSpace;
  result.wrapS = result.wrapT = RepeatWrapping;
  result.magFilter = LinearFilter;
  result.minFilter = LinearMipmapLinearFilter;
  result.generateMipmaps = true;
  result.anisotropy = 4;
  result.needsUpdate = true;
  return result;
}

/** Four unrelated soft noises, for tint, dirt and water. */
export function createVariationTexture(): DataTexture {
  const size = 256;
  const layers = [11, 23, 37, 53].map((seed) => tilingNoise(size, 4, 5, 0.6, seed));
  const at = (channel: number, i: number): number => layers[channel]?.[i] ?? 0;
  return texture(size, (i) => [at(0, i), at(1, i), at(2, i), at(3, i)]);
}

/** Fine grain: a normal map in red and green, and its height in blue. */
export function createDetailTexture(): DataTexture {
  const size = 256;
  const height = tilingNoise(size, 32, 3, 0.8, 71);
  const at = (x: number, y: number): number => height[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  return texture(size, (i) => {
    const x = i % size;
    const y = Math.floor(i / size);
    const slope = (difference: number): number => Math.min(1, Math.max(0, 0.5 - difference * 1.6));
    return [slope(at(x + 1, y) - at(x - 1, y)), slope(at(x, y + 1) - at(x, y - 1)), at(x, y), 1];
  });
}
