/**
 * The three materials that draw every prop. The vertex shader fetches its vertices itself: the
 * instance number gives a cluster of triangles and the prop it belongs to.
 *
 * `materials.get` is not used here, because each of its materials would be another draw call and they
 * need a mesh with ordinary attributes. These read the same textures and follow the same weather.
 */
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import {
  abs,
  atan,
  cameraPosition,
  cameraViewMatrix,
  cross,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  fract,
  instanceIndex,
  length,
  luminance,
  max,
  mix,
  normalize,
  positionView,
  positionWorld,
  select,
  sign,
  sin,
  smoothstep,
  storage,
  texture,
  time,
  uint,
  uintBitsToFloat,
  uniform,
  uniformArray,
  unpackSnorm2x16,
  unpackUnorm4x8,
  varying,
  vec2,
  vec3,
  vec4,
  vertexIndex,
} from 'three/tsl';
import {
  DoubleSide,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  NoColorSpace,
  type Node,
  RepeatWrapping,
  SRGBColorSpace,
  type StorageBufferAttribute,
  type Texture,
  Vector4,
  type WebGPURenderer,
} from 'three/webgpu';
import { trickles } from '../../engine/rain.ts';
import { Surface } from './builder.ts';
import { CLUSTER_INDICES } from './library.ts';
import barkColor from '../../../assets/props/bark/color.ktx2?url';
import planeColor from '../../../assets/props/bark-plane/color.ktx2?url';
import plantColor from '../../../assets/props/plants/color.ktx2?url';
import signColor from '../../../assets/props/signs/color.ktx2?url';
import metalColor from '../../../assets/materials/painted-metal/color.ktx2?url';
import metalNormal from '../../../assets/materials/painted-metal/normal.ktx2?url';
import stoneColor from '../../../assets/materials/concrete-cast/color.ktx2?url';
import stoneNormal from '../../../assets/materials/concrete-cast/normal.ktx2?url';
import timberColor from '../../../assets/materials/timber-weathered/color.ktx2?url';
import timberNormal from '../../../assets/materials/timber-weathered/normal.ktx2?url';

export const propState = {
  /** 0 dry, 1 soaked. */
  wetness: uniform(0),
  /** 1 when street lamps are lit. */
  night: uniform(0),
  /** 0 still air, 1 a strong breeze. */
  wind: uniform(0.45),
};

/** Views of each tree in the picture of far trees, side by side. */
export const IMPOSTOR_VIEWS = 8;

export interface PropBuffers {
  vertices: StorageBufferAttribute;
  indices: StorageBufferAttribute;
  /** Three vec4 per prop: position and scale, rotation, tint and state. */
  objects: StorageBufferAttribute;
}

const FILES = { barkColor, planeColor, plantColor, signColor, metalColor, metalNormal, stoneColor, stoneNormal, timberColor, timberNormal };
export type PropTextures = Readonly<Record<keyof typeof FILES, Texture>>;

export async function loadPropTextures(renderer: WebGPURenderer): Promise<PropTextures> {
  const loader = new KTX2Loader().detectSupport(renderer);
  try {
    const entries = await Promise.all(
      Object.entries(FILES).map(async ([name, url]) => {
        const loaded = await loader.loadAsync(url);
        loaded.colorSpace = name.endsWith('Color') ? SRGBColorSpace : NoColorSpace;
        loaded.wrapS = loaded.wrapT = RepeatWrapping;
        loaded.anisotropy = name === 'signColor' ? 8 : 4;
        return [name, loaded] as const;
      }),
    );
    return Object.fromEntries(entries) as unknown as Record<keyof typeof FILES, Texture>;
  } finally {
    loader.dispose();
  }
}

type Float = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;
type V4 = Node<'vec4'>;

/** Everything a fragment needs to know about its vertex. */
interface Fetched {
  /** World position, for `positionNode`: the meshes themselves stay at the origin. */
  position: V3;
  normal: V3;
  uv: V2;
  color: V3;
  ao: Float;
  surface: Float;
  glow: Float;
  /** Height above the prop's foot, in metres. */
  height: Float;
  /** Whole part: state. The rest: a number that differs from prop to prop. */
  state: Float;
}

const turned = (q: V4, p: V3): V3 => p.add(cross(q.xyz, cross(q.xyz, p).add(p.mul(q.w))).mul(2));
const is = (surface: Float, name: keyof typeof Surface): Node<'bool'> => abs(surface.sub(Surface[name])).lessThan(0.5);

/** One entry of a buffer that the shader only reads. */
function readRow(buffer: StorageBufferAttribute, type: 'uint' | 'uvec2' | 'uvec4' | 'vec4', at: unknown): unknown {
  const rows = storage(buffer, type).toReadOnly() as unknown as { element: (index: unknown) => unknown };
  return rows.element(at);
}

function fetchVertex(buffers: PropBuffers, stream: StorageBufferAttribute): Fetched {
  const entry = readRow(stream, 'uvec2', instanceIndex) as Node<'uvec2'>;
  const index = readRow(buffers.indices, 'uint', entry.y.mul(uint(CLUSTER_INDICES)).add(vertexIndex as unknown as Node<'uint'>)) as Node<'uint'>;
  const a = readRow(buffers.vertices, 'uvec4', index.mul(uint(2))) as Node<'uvec4'>;
  const b = readRow(buffers.vertices, 'uvec4', index.mul(uint(2)).add(uint(1))) as Node<'uvec4'>;
  const object = (row: number): V4 => readRow(buffers.objects, 'vec4', entry.x.mul(uint(3)).add(uint(row))) as V4;

  const real = (word: Node<'uint'>): Float => uintBitsToFloat(word) as unknown as Float;
  const local = vec3(real(a.x), real(a.y), real(a.z)) as V3;
  const folded = unpackSnorm2x16(a.w) as unknown as V2;
  const nz = float(1).sub(abs(folded.x)).sub(abs(folded.y));
  const under = max(nz.negate(), 0);
  const normal = normalize(vec3(folded.sub(sign(folded).mul(under)), nz)) as V3;
  const uv = vec2(real(b.x), real(b.y)) as V2;
  const paint = unpackUnorm4x8(b.z) as unknown as V4;
  const extra = unpackUnorm4x8(b.w) as unknown as V4;
  const surface = extra.x.mul(255);

  const place = object(0);
  const rotation = object(1);
  const tint = object(2);
  const scaled = local.mul(place.w);

  // Two slow waves cross the town, and leaves shiver on top of them.
  const wave = place.x.mul(0.05).add(place.z.mul(0.037));
  const sway = sin(time.mul(1.1).sub(wave)).add(sin(time.mul(2.3).sub(wave.mul(1.9))).mul(0.4)).add(0.5);
  const shiver = sin(time.mul(6.1).add(dot(scaled, vec3(2.1, 1.3, 2.9)))).mul(is(surface, 'leaf').select(float(0.16), float(0)));
  const push = vec3(0.86, 0, 0.5).mul(sway.add(shiver)).mul(extra.w).mul(propState.wind).mul(0.42);

  const upright = place.xyz.add(turned(rotation, scaled)).add(push);

  // A far tree is one rectangle that turns to the camera and shows the nearest of its pictures.
  const toCamera = cameraPosition.sub(place.xyz);
  const flat = normalize(vec3(toCamera.x, 0, toCamera.z).add(vec3(1e-4, 0, 0)));
  const right = vec3(flat.z, 0, flat.x.negate());
  const far = is(surface, 'impostor');
  const billboard = place.xyz.add(right.mul(scaled.x)).add(vec3(0, scaled.y, 0));
  const heading = atan(flat.x, flat.z).sub(atan(rotation.y, rotation.w).mul(2));
  const view = floor(fract(heading.div(Math.PI * 2).add(0.5 / IMPOSTOR_VIEWS)).mul(IMPOSTOR_VIEWS));

  return {
    position: select(far, billboard, upright),
    normal: varying(select(far, normalize(flat.add(right.mul(local.x).mul(0.16)).add(vec3(0, 0.55, 0))), turned(rotation, normal)) as V3),
    uv: varying(select(far, uv.add(vec2(view.div(IMPOSTOR_VIEWS), 0)), uv) as V2),
    color: varying(paint.rgb.mul(paint.rgb).mul(mix(vec3(1), tint.rgb, extra.y)) as V3),
    ao: varying(paint.a),
    surface: varying(surface),
    glow: varying(extra.z),
    height: varying(scaled.y),
    state: varying(tint.w),
  };
}

/** Bends the surface by a normal map, without needing tangents in the mesh. */
function bent(normal: V3, uv: V2, bumps: V3, strength: Float | number): V3 {
  const [px, py] = [dFdx(positionView), dFdy(positionView)];
  const [ux, uy] = [dFdx(uv), dFdy(uv)];
  const [cx, cy] = [cross(py, normal), cross(normal, px)];
  const t = cx.mul(ux.x).add(cy.mul(uy.x));
  const b = cx.mul(ux.y).add(cy.mul(uy.y));
  const scale = max(max(dot(t, t), dot(b, b)), 1e-20).inverseSqrt();
  const tilt = bumps.xy.mul(2).sub(1).mul(strength);
  return normalize(t.mul(tilt.x).add(b.mul(tilt.y)).mul(scale).add(normal));
}

const inView = (normal: V3): V3 => normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);

/** Roughness, metalness, strength of the pattern, and how much rain darkens it. */
const LOOKS: Record<keyof typeof Surface, readonly [number, number, number, number]> = {
  paint: [0.42, 0, 0.5, 0.05],
  metal: [0.46, 0.55, 0.5, 0.05],
  timber: [0.82, 0, 0.9, 0.7],
  stone: [0.88, 0, 0.9, 0.8],
  plastic: [0.52, 0, 0.18, 0.05],
  rubber: [0.86, 0, 0.3, 0.2],
  sign: [0.45, 0, 0.12, 0.05],
  lamp: [0.25, 0, 0, 0],
  signal: [0.25, 0, 0, 0],
  rust: [0.85, 0.1, 1, 0.3],
  bark: [0.95, 0, 1, 0.7],
  leaf: [0.62, 0, 0, 0.1],
  impostor: [0.8, 0, 0, 0.1],
};

/** From `src/render/materials/catalogue.json`: size of a repeat in metres and average brightness. */
const METAL = { tile: 2.5, mean: 0.0457 };
const TIMBER = { tile: 2, mean: [0.1232, 0.0918, 0.0641] } as const;
const STONE = { tile: 2.7, mean: [0.2663, 0.2374, 0.1615] } as const;

export function createSolidMaterial(buffers: PropBuffers, stream: StorageBufferAttribute, maps: PropTextures): MeshStandardNodeMaterial {
  const { position, normal, uv, color, ao, surface, glow, height, state } = fetchVertex(buffers, stream);
  const looks = uniformArray(Object.values(LOOKS).map((look) => new Vector4(...look)), 'vec4');
  const look = varying(looks.element(uint(surface.add(0.5))) as unknown as V4);
  // Pictures run down, and lengths in metres run up.
  const at = (tile: number): V2 => uv.div(tile).mul(vec2(1, -1));

  const timber = is(surface, 'timber');
  const stone = is(surface, 'stone');
  const picture = is(surface, 'sign');
  const seed = fract(state).mul(7);
  const metalTone = luminance(texture(maps.metalColor, at(METAL.tile).add(seed)).rgb).div(METAL.mean);
  const timberTone = texture(maps.timberColor, at(TIMBER.tile).add(seed)).rgb.div(vec3(...TIMBER.mean));
  const stoneTone = texture(maps.stoneColor, at(STONE.tile).add(seed)).rgb.div(vec3(...STONE.mean));
  const pattern = select(timber, timberTone, select(stone, stoneTone, vec3(metalTone)));
  const patches = luminance(texture(maps.stoneColor, positionWorld.xz.add(positionWorld.y).mul(0.61)).rgb).div(0.2372);

  const drawn = texture(maps.signColor, uv).rgb;
  let albedo = select(picture, drawn, color).mul(mix(vec3(1), pattern, look.z));

  // Rust breaks through old paint in spots, and more of them low down.
  const low = exp(height.max(0).div(-0.35));
  const spots = smoothstep(1.24, 1.38, metalTone.add(low.mul(0.12)).add(patches.sub(1).mul(0.5)));
  const rusts = is(surface, 'paint').select(float(0.75), is(surface, 'rust').select(float(0.5), float(0)));
  albedo = mix(albedo, vec3(0.105, 0.045, 0.02), spots.mul(rusts));
  // Road dirt splashes up the lowest part, and everything carries a little.
  const dirt = low.mul(0.62).mul(smoothstep(0.5, 1.4, patches)).add(smoothstep(1, 1.35, patches).mul(0.22)).clamp(0, 0.8);
  const clean = is(surface, 'lamp').or(is(surface, 'signal'));
  albedo = mix(albedo, vec3(0.06, 0.053, 0.042), select(clean, float(0), dirt));

  // The glass of an unlit traffic light is nearly black.
  albedo = select(is(surface, 'signal'), albedo.mul(0.1), albedo);

  const { wetness, night } = propState;
  const soaked = albedo.mul(mix(float(1), float(0.5), look.w));
  const top = smoothstep(0.3, 0.9, normal.y);
  const rough = mix(look.x, 0.9, dirt.mul(0.7).add(spots.mul(rusts).mul(0.6)).min(1));
  const material = new MeshStandardNodeMaterial({ name: 'props-solid', side: DoubleSide });
  material.positionNode = position;
  material.colorNode = vec4(mix(albedo, soaked, wetness).clamp(0, 0.9), 1);
  material.roughnessNode = mix(rough, mix(0.32, 0.16, top), wetness.mul(0.8));
  material.metalnessNode = look.y.mul(float(1).sub(dirt));
  material.aoNode = ao;
  // Seen from both sides, because a bin that lies on the road shows its hollow foot.
  // Only the closest fragments show bumps: a post is a few pixels wide beyond that.
  const near = exp(positionView.z.div(9));
  const bumps = select(timber, texture(maps.timberNormal, at(TIMBER.tile).add(seed)).rgb, select(stone, texture(maps.stoneNormal, at(STONE.tile).add(seed)).rgb, texture(maps.metalNormal, at(METAL.tile).add(seed)).rgb));
  const facing = inView(normalize(normal));
  material.normalNode = bent(facing, at(1), bumps, select(picture, float(0), look.z.mul(near)));

  // Lamps burn at night. A traffic light burns by its state: 0 red, 1 red and amber, 2 green, 3 amber.
  const phase = floor(state);
  const lens = floor(glow.mul(4).add(0.5));
  const red = lens.equal(1).and(phase.lessThan(1.5));
  const amber = lens.equal(2).and(phase.equal(1).or(phase.equal(3)));
  const green = lens.equal(3).and(phase.equal(2));
  const flash = lens.equal(4).and(fract(time.mul(0.75)).lessThan(0.5));
  const burning = red.or(amber).or(green).or(flash).select(float(3.2), float(0.02));
  const shine = is(surface, 'lamp').select(glow.mul(night).mul(9).mul(phase.lessThan(0.5).select(float(1), float(0))), is(surface, 'signal').select(burning, float(0)));
  material.emissiveNode = color.mul(shine).add(drawn.mul(select(picture, glow.mul(night).mul(0.9), float(0))));
  return material;
}

export function createGlassMaterial(buffers: PropBuffers, stream: StorageBufferAttribute, maps: PropTextures): MeshStandardNodeMaterial {
  const { position, normal, uv, color, height } = fetchVertex(buffers, stream);
  const smears = luminance(texture(maps.stoneColor, uv.mul(0.9)).rgb).div(0.2372);
  const { slope, water } = trickles(vec2(uv.x, height));
  const facing = inView(normalize(normal.add(vec3(slope.x, slope.y, slope.x).mul(0.5))));
  const edge = float(1).sub(abs(dot(facing, normalize(positionView)))).pow(4);
  const material = new MeshStandardNodeMaterial({ name: 'props-glass', transparent: true, depthWrite: false, side: DoubleSide });
  material.positionNode = position;
  material.normalNode = facing;
  material.colorNode = vec4(color, smoothstep(0.85, 1.3, smears).mul(0.16).add(0.14).add(edge.mul(0.45)).add(water.mul(0.2)));
  material.roughnessNode = float(0.06);
  material.metalnessNode = float(0);
  return material;
}

/** The colour and outline that trees, hedges and their far pictures share. */
function plantColour({ uv, color, surface, glow, height, state }: Fetched, maps: PropTextures, pictures?: Texture): { rgb: V3; opaque: Node<'bool'> } {
  const leaf = texture(maps.plantColor, uv);
  const down = uv.mul(vec2(1, -1)) as V2;
  const furrows = texture(maps.barkColor, down).rgb.div(vec3(0.3, 0.3, 0.25));
  const flakes = texture(maps.planeColor, down.mul(0.6)).rgb.div(vec3(0.5, 0.48, 0.32));
  // Birch: white bark, with black scars across it that thicken towards the foot.
  const scars = texture(maps.barkColor, vec2(down.x.mul(0.35), down.y.mul(2.6))).g;
  const birch = mix(vec3(0.05), vec3(0.38, 0.366, 0.33), smoothstep(0.2, 0.32, scars.sub(exp(height.mul(-0.9)).mul(0.13))));
  const bark = select(glow.greaterThan(0.75), birch, color.mul(select(glow.greaterThan(0.25), flakes, furrows)));
  // Each tree is a slightly different green.
  const seed = fract(state);
  const vary = vec3(seed.mul(0.3).add(0.88), seed.mul(0.12).add(0.95), 0.9);
  // Smaller mipmaps thin the leaves out, so that a tree would go bald with distance.
  const footprint = max(length(dFdx(uv)), length(dFdy(uv))).mul(2048);
  // A card seen from its edge would show as a streak, so it melts away as it turns.
  const facing = abs(dot(normalize(cross(dFdx(positionView), dFdy(positionView))), normalize(positionView)));
  const least = mix(float(1.6), float(0.45), smoothstep(0.1, 0.36, facing));
  const solid = leaf.a.mul(footprint.max(1).log2().mul(0.22).add(1)).greaterThan(least);

  let rgb = select(is(surface, 'leaf'), leaf.rgb.mul(color).mul(vary), bark) as V3;
  let opaque = is(surface, 'leaf').not().or(solid);
  if (pictures) {
    const far = texture(pictures, uv);
    rgb = select(is(surface, 'impostor'), far.rgb.div(far.a.max(0.05)).mul(vary).mul(0.7), rgb);
    opaque = is(surface, 'impostor').select(far.a.greaterThan(0.4), opaque);
  }
  return { rgb, opaque };
}

export function createPlantMaterial(buffers: PropBuffers, stream: StorageBufferAttribute, maps: PropTextures, pictures: Texture): MeshStandardNodeMaterial {
  const fetched = fetchVertex(buffers, stream);
  const { position, normal, ao, surface } = fetched;
  const { rgb, opaque } = plantColour(fetched, maps, pictures);
  const material = new MeshStandardNodeMaterial({ name: 'props-plants', side: DoubleSide });
  material.positionNode = position;
  material.colorNode = vec4(rgb.mul(mix(float(1), float(0.72), propState.wetness)), 1);
  material.maskNode = opaque;
  material.aoNode = ao;
  material.roughnessNode = mix(is(surface, 'bark').select(float(0.95), float(0.78)), 0.42, propState.wetness.mul(0.7));
  material.metalnessNode = float(0);
  // The same on both sides of a leaf: the normals follow the crown, not the card. Those that point
  // away are turned towards the viewer, or they would mirror the sky like water seen at a low angle.
  const outward = inView(normalize(normal));
  const viewer = normalize(positionView.negate());
  material.normalNode = normalize(outward.add(viewer.mul(float(0.45).sub(dot(outward, viewer)).max(0))));
  return material;
}

/** Bare colours, for taking the pictures of far trees. */
export function createPortraitMaterial(buffers: PropBuffers, stream: StorageBufferAttribute, maps: PropTextures): MeshBasicNodeMaterial {
  const fetched = fetchVertex(buffers, stream);
  const { rgb, opaque } = plantColour({ ...fetched, state: float(0.4) }, maps);
  const material = new MeshBasicNodeMaterial({ name: 'props-portrait', side: DoubleSide, toneMapped: false, fog: false });
  material.positionNode = fetched.position;
  material.colorNode = vec4(rgb.mul(mix(float(0.45), float(1), fetched.ao)), 1);
  material.maskNode = opaque;
  return material;
}
