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
  cameraPosition,
  dFdx,
  dFdy,
  float,
  Fn,
  If,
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
  vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { waterState } from '../water/state.ts';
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

/** Grass brighter than this, about the brightness of bare earth, spreads where the two meet. */
const GRASS_WINS = 0.066;
/** Metres from the camera at which the bumps have faded out. They are too small to see beyond. */
const BUMPS_END = 90;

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
  const { normal, mud, urban } = surface;

  const tint = (name: LayerName): Color => {
    const { target, photo } = LAYERS[name];
    const color = new Color(target);
    return color.setRGB(color.r / photo[0], color.g / photo[1], color.b / photo[2]);
  };
  // Textures inside a branch need their gradients from outside it.
  const across = dFdx(positionWorld).toVar();
  const down = dFdy(positionWorld).toVar();
  type Flatten = (v: Node<'vec3'>) => Node<'vec2'>;
  const sample = (map: Texture, tile: number, flatten: Flatten): Node<'vec3'> =>
    texture(map, flatten(positionWorld).div(tile)).grad(flatten(across).div(tile), flatten(down).div(tile)).rgb;
  const above: Flatten = (v) => vec2(v.x, v.z);
  // Seen from the side: from above, a photograph would be stretched down a steep face.
  const facesEast = normal.x.abs().greaterThan(normal.z.abs());
  const aside: Flatten = (v) => facesEast.select(vec2(v.z, v.y.negate()), vec2(v.x, v.y.negate()));
  const turned: Flatten = (v) => vec2(v.x.mul(0.8).sub(v.z.mul(0.6)), v.x.mul(0.6).add(v.z.mul(0.8))).mul(0.31);

  const color = (name: LayerName, flatten: Flatten): Node<'vec3'> =>
    sample(textures[name].color, LAYERS[name].tile, flatten).mul(uniform(tint(name)));
  /** East and south parts of the bumps. The image's green points up, which is north. */
  const bumps = (name: LayerName): Node<'vec2'> =>
    sample(textures[name].normal, LAYERS[name].tile, above).xy.mul(2).sub(1).mul(vec2(1, -1));

  // Turned and at sizes that do not divide each other, so that no repeat shows from afar.
  const broad = texture(textures.variation, vec2(x.mul(0.94).sub(z.mul(0.34)), x.mul(0.34).add(z.mul(0.94))).div(613));
  const patches = texture(textures.variation, vec2(z, x).div(97)).toVar();
  const grassNear = color('grass', above).toVar();

  const slope = float(1).sub(normal.y);
  // Grain decides who wins where two covers meet, so edges are ragged and not a smooth fade.
  const grain = luminance(grassNear).sub(GRASS_WINS).mul(1.5).add(patches.y.sub(0.5).mul(0.5));
  const worn = urban.mul(0.78).add(smoothstep(0.1, 0.3, slope).mul(0.55));
  const toEarth = smoothstep(0.12, 0.88, worn.sub(grain)).mul(0.85).toVar();
  const toMud = smoothstep(0.3, 0.7, mud.add(grain.mul(0.4))).toVar();
  const toRock = smoothstep(0.3, 0.42, slope.add(grain.mul(0.05))).mul(toMud.oneMinus()).toVar();
  // The tide wets the mud: dark and shining low down, paler where it dries at the top.
  const wet = smoothstep(HIGH_WATER + 0.3, HIGH_WATER - 1.2, y.add(patches.x.sub(0.5).mul(1.2))).toVar();
  // The last metre or two that the water left is still running with it.
  const fresh = smoothstep(2.6, 0.2, y.sub(waterState.level).add(patches.y.sub(0.5).mul(2.4))).mul(toMud).toVar();

  const material = new MeshStandardNodeMaterial();
  material.name = 'terrain';
  material.metalness = 0;
  // Most of the ground shows one or two covers, so the others are not read.
  material.colorNode = Fn(() => {
    const lush = vec3(0.78, 0.92, 0.76);
    const dry = vec3(1.08, 1.04, 0.9);
    const meadow = mix(grassNear, color('grass', turned), 0.45)
      .mul(mix(lush, dry, smoothstep(0.3, 0.72, broad.x)))
      .mul(mix(0.72, 1.2, patches.x));
    const woods = surface.distant
      ? smoothstep(0.5, 0.56, broad.y.add(patches.y.mul(0.25)).add(slope.mul(1.2)).sub(0.12))
      : float(0);
    const ground = mix(meadow, vec3(0.028, 0.042, 0.02).mul(patches.x.add(0.6)), woods).toVar();
    // Everything the branches share has to exist before the first of them.
    const weights = vec4(toEarth, toMud, toRock, wet).toVar();
    const shine = fresh.toVar();
    If(weights.x.greaterThan(0), () => {
      ground.assign(mix(ground, color('earth', above).mul(mix(0.8, 1.2, patches.y)), weights.x));
    });
    If(weights.z.greaterThan(0), () => {
      ground.assign(mix(ground, color('rock', aside), weights.z));
    });
    If(weights.y.greaterThan(0), () => {
      ground.assign(mix(ground, color('mud', above).mul(mix(1.2, 0.8, weights.w)).mul(mix(1, 0.72, shine)), weights.y));
    });
    return ground;
  })();
  material.roughnessNode = mix(mix(mix(0.95, 0.9, toEarth), 0.8, toRock), mix(mix(0.8, 0.6, wet), 0.26, fresh), toMud);
  const bend = Fn(() => {
    const bump = vec2(0).toVar();
    const weights = vec4(toEarth, toMud, toRock, wet).toVar();
    const detail = smoothstep(BUMPS_END, BUMPS_END * 0.6, positionWorld.distance(cameraPosition)).toVar();
    If(detail.greaterThan(0), () => {
      bump.assign(bumps('grass').mul(0.9));
      If(weights.x.greaterThan(0), () => {
        bump.assign(mix(bump, bumps('earth').mul(0.8), weights.x));
      });
      If(weights.y.greaterThan(0), () => {
        bump.assign(mix(bump, bumps('mud').mul(mix(0.9, 0.55, weights.w)).mul(mix(1, 0.6, fresh)), weights.y));
      });
      If(weights.z.greaterThan(0), () => {
        bump.addAssign(bumps('rock').mul(weights.z).mul(0.5));
      });
      bump.mulAssign(detail);
    });
    return bump;
  })();
  material.normalNode = transformNormalToView(normalize(normal.add(vec3(bend.x, 0, bend.y))));
  return material;
}
