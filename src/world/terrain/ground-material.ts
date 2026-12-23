import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardNodeMaterial,
  NoColorSpace,
  RepeatWrapping,
  RGFormat,
  SRGBColorSpace,
  type Texture,
  UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  float,
  luminance,
  mix,
  normalize,
  positionWorld,
  smoothstep,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { HIGH_WATER } from './format.ts';

const files = import.meta.glob<string>(
  '../../../assets/materials/{grass-rough,river-mud,earth,rock}/{color,normal}.ktx2',
  { query: '?url', import: 'default', eager: true },
);

/**
 * `tile` is `tileMetres` in the manifest, `target` the average colour in docs/art-direction.md, and
 * `photo` the photograph's own average, which is `mean` in src/render/materials/catalogue.json.
 */
const LAYERS = {
  grass: { id: 'grass-rough', tile: 2, target: '#625f3d', photo: [0.3238, 0.2387, 0.1086] },
  mud: { id: 'river-mud', tile: 1.87, target: '#6b6052', photo: [0.1096, 0.0928, 0.0611] },
  earth: { id: 'earth', tile: 2, target: '#61503f', photo: [0.1264, 0.0861, 0.0494] },
  rock: { id: 'rock', tile: 2, target: '#67615a', photo: [0.0987, 0.0696, 0.0441] },
} as const;

type LayerName = keyof typeof LAYERS;

interface Layer {
  color: Texture;
  normal: Texture;
}

export type GroundTextures = Readonly<Record<LayerName, Layer> & { variation: Texture }>;

/** Two patterns of soft blotches, 0 to 1, that repeat without a seam. */
function createVariation(): DataTexture {
  const size = 256;
  const pixels = new Uint8Array(size * size * 2);
  for (const channel of [0, 1]) {
    let state = 77 + channel;
    const random = (): number => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return state / 0x7fffffff;
    };
    const sum = new Float32Array(size * size);
    for (const cells of [4, 8, 16, 32, 64]) {
      const lattice = Float32Array.from({ length: cells * cells }, random);
      const at = (x: number, y: number): number => lattice[(y % cells) * cells + (x % cells)] ?? 0;
      const ease = (t: number): number => t * t * (3 - 2 * t);
      for (let y = 0, i = 0; y < size; y++) {
        for (let x = 0; x < size; x++, i++) {
          const column = Math.floor((x * cells) / size);
          const row = Math.floor((y * cells) / size);
          const u = ease((x * cells) / size - column);
          const v = ease((y * cells) / size - row);
          const north = at(column, row) * (1 - u) + at(column + 1, row) * u;
          const south = at(column, row + 1) * (1 - u) + at(column + 1, row + 1) * u;
          sum[i] = (sum[i] ?? 0) + (north * (1 - v) + south * v) * (4 / cells) ** 0.75;
        }
      }
    }
    const low = sum.reduce((a, b) => Math.min(a, b), Infinity);
    const high = sum.reduce((a, b) => Math.max(a, b), -Infinity);
    sum.forEach((value, i) => {
      pixels[i * 2 + channel] = Math.round(((value - low) / (high - low)) * 255);
    });
  }
  const map = new DataTexture(pixels, size, size, RGFormat, UnsignedByteType);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export async function loadGroundTextures(renderer: WebGPURenderer): Promise<GroundTextures> {
  const loader = new KTX2Loader().detectSupport(renderer);
  const load = async (id: string, map: string): Promise<Texture> => {
    const url = files[`../../../assets/materials/${id}/${map}.ktx2`];
    if (url === undefined) throw new Error(`There is no ${map} texture for ${id}`);
    const loaded = await loader.loadAsync(url);
    loaded.colorSpace = map === 'color' ? SRGBColorSpace : NoColorSpace;
    loaded.wrapS = RepeatWrapping;
    loaded.wrapT = RepeatWrapping;
    loaded.anisotropy = 4;
    return loaded;
  };
  const layer = async ({ id }: { id: string }): Promise<Layer> => {
    const [color, normal] = await Promise.all([load(id, 'color'), load(id, 'normal')]);
    return { color, normal };
  };
  try {
    const [grass, mud, earth, rock] = await Promise.all([
      layer(LAYERS.grass),
      layer(LAYERS.mud),
      layer(LAYERS.earth),
      layer(LAYERS.rock),
    ]);
    return { grass, mud, earth, rock, variation: createVariation() };
  } finally {
    loader.dispose();
  }
}

export interface Surface {
  /** Unit vector in world space. */
  normal: Node<'vec3'>;
  /** 0 to 1. */
  mud: Node<'float'>;
  urban: Node<'float'>;
  /** Far hills have no trees or hedges of their own, so woods are painted on. */
  distant?: boolean;
}

/** Blends grass, soil, mud and rock by slope and by the cover map. */
export function createGroundMaterial(textures: GroundTextures, surface: Surface): MeshStandardNodeMaterial {
  const { x, y, z } = positionWorld;
  const plan = vec2(x, z);
  const { normal, mud, urban } = surface;

  const tint = (name: LayerName): Color => {
    const { target, photo } = LAYERS[name];
    const color = new Color(target);
    return color.setRGB(color.r / photo[0], color.g / photo[1], color.b / photo[2]);
  };
  const color = (name: LayerName, at: Node<'vec2'>): Node<'vec3'> =>
    texture(textures[name].color, at.div(LAYERS[name].tile)).rgb.mul(uniform(tint(name)));
  /** East and south parts of the bumps. The image's green points up, which is north. */
  const bumps = (name: LayerName): Node<'vec2'> =>
    texture(textures[name].normal, plan.div(LAYERS[name].tile)).xy.mul(2).sub(1).mul(vec2(1, -1));

  // Turned and at sizes that do not divide each other, so that no repeat shows from afar.
  const broad = texture(textures.variation, vec2(x.mul(0.94).sub(z.mul(0.34)), x.mul(0.34).add(z.mul(0.94))).div(613));
  const patches = texture(textures.variation, vec2(z, x).div(97));

  const grassNear = color('grass', plan);
  const grassFar = color('grass', vec2(x.mul(0.8).sub(z.mul(0.6)), x.mul(0.6).add(z.mul(0.8))).mul(0.31));
  const lush = vec3(0.78, 0.92, 0.76);
  const dry = vec3(1.08, 1.04, 0.9);
  const meadow = mix(grassNear, grassFar, 0.45)
    .mul(mix(lush, dry, smoothstep(0.3, 0.72, broad.x)))
    .mul(mix(0.72, 1.2, patches.x));
  const woods = surface.distant
    ? smoothstep(0.5, 0.56, broad.y.add(patches.y.mul(0.25)).add(float(1).sub(normal.y).mul(1.2)).sub(0.12))
    : float(0);
  const grass = mix(meadow, vec3(0.028, 0.042, 0.02).mul(patches.x.add(0.6)), woods);
  const earth = color('earth', plan).mul(mix(0.8, 1.2, patches.y));
  const silt = color('mud', plan);
  // Seen from the side: from above, a photograph would be stretched down a steep face.
  const side = normal.x.abs().greaterThan(normal.z.abs()).select(vec2(z, y.negate()), vec2(x, y.negate()));
  const rock = color('rock', side);

  const slope = float(1).sub(normal.y);
  // Grain decides who wins where two covers meet, so edges are ragged and not a smooth fade.
  // The added constant favours grass a little.
  const grain = luminance(grassNear).sub(luminance(earth)).mul(1.5).add(patches.y.sub(0.5).mul(0.5)).add(0.03);
  const worn = urban.mul(0.78).add(smoothstep(0.1, 0.3, slope).mul(0.55));
  const toEarth = smoothstep(0.12, 0.88, worn.sub(grain)).mul(0.85);
  const toMud = smoothstep(0.3, 0.7, mud.add(grain.mul(0.4)));
  const toRock = smoothstep(0.3, 0.42, slope.add(grain.mul(0.05))).mul(toMud.oneMinus());

  // The tide wets the mud: dark and shining low down, paler where it dries at the top.
  const wet = smoothstep(HIGH_WATER + 0.3, HIGH_WATER - 1.2, y.add(patches.x.sub(0.5).mul(1.2)));
  const mudColor = silt.mul(mix(1.2, 0.8, wet));

  const material = new MeshStandardNodeMaterial();
  material.name = 'terrain';
  material.metalness = 0;
  material.colorNode = mix(mix(mix(grass, earth, toEarth), rock, toRock), mudColor, toMud);
  material.roughnessNode = mix(mix(mix(0.95, 0.9, toEarth), 0.8, toRock), mix(0.8, 0.6, wet), toMud);
  const bump = mix(
    mix(bumps('grass').mul(0.9), bumps('earth').mul(0.8), toEarth),
    bumps('mud').mul(mix(0.9, 0.55, wet)),
    toMud,
  ).add(bumps('rock').mul(toRock).mul(0.5));
  material.normalNode = transformNormalToView(normalize(normal.add(vec3(bump.x, 0, bump.y))));
  return material;
}
