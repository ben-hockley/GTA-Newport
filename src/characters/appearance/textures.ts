/** The texture layers that people share. All of the crowd draws from one set, and the player from another. */
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import {
  CompressedArrayTexture,
  type CompressedTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  SRGBColorSpace,
  type WebGPURenderer,
} from 'three/webgpu';
import { LAYERS } from './kit.ts';

const files = import.meta.glob<string>('../../../assets/characters/textures/*.ktx2', { query: '?url', import: 'default', eager: true });

const MAPS = ['color', 'normal', 'data'] as const;
/**
 * `color` has opacity in alpha. `normal` holds x, y and shade. `data` holds roughness and how much
 * the first and second tint apply.
 */
export type CharacterTextures = Readonly<Record<(typeof MAPS)[number], CompressedArrayTexture>>;

/** Puts textures of one size and format on top of each other. */
function stack(layers: CompressedTexture[], srgb: boolean): CompressedArrayTexture {
  const [first] = layers;
  if (!first) throw new Error('no layers');
  const { width, height } = first.image;
  const mipmaps = first.mipmaps.map((mip, level) => {
    const { byteLength } = mip.data;
    const data = new Uint8Array(byteLength * layers.length);
    layers.forEach((layer, i) => {
      const from = layer.mipmaps[level]?.data;
      if (layer.format !== first.format || from?.byteLength !== byteLength) throw new Error('character textures differ in size');
      data.set(new Uint8Array(from.buffer, from.byteOffset, byteLength), byteLength * i);
    });
    return { data, width: mip.width, height: mip.height };
  });
  const result = new CompressedArrayTexture(mipmaps, width, height, layers.length, first.format, first.type);
  result.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  result.magFilter = LinearFilter;
  result.minFilter = LinearMipmapLinearFilter;
  result.anisotropy = 4;
  result.needsUpdate = true;
  return result;
}

export async function loadCharacterTextures(renderer: WebGPURenderer, set: keyof typeof LAYERS): Promise<CharacterTextures> {
  const loader = new KTX2Loader().detectSupport(renderer);
  try {
    const maps = await Promise.all(
      MAPS.map(async (map) => {
        const layers = await Promise.all(
          Array.from({ length: LAYERS[set] }, (_, i) => {
            const url = files[`../../../assets/characters/textures/${set}-${String(i).padStart(2, '0')}-${map}.ktx2`];
            if (url === undefined) throw new Error(`there is no ${map} texture for ${set} layer ${String(i)}`);
            return loader.loadAsync(url);
          }),
        );
        return [map, stack(layers, map === 'color')] as const;
      }),
    );
    return Object.fromEntries(maps) as unknown as Record<(typeof MAPS)[number], CompressedArrayTexture>;
  } finally {
    loader.dispose();
  }
}
