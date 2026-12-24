import {
  abs,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  fract,
  luminance,
  max,
  mix,
  normalMap,
  normalWorldGeometry,
  normalize,
  positionView,
  positionWorld,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { Color, MeshStandardNodeMaterial, type Node, type Texture, Vector3 } from 'three/webgpu';
import type { MaterialOptions } from '../../engine/materials.ts';
import { rainState, rings, trickles } from '../../engine/rain.ts';
import type { MaterialSettings } from './library.ts';

/** Shared by every material. The weather writes to it. */
export const surfaceState = {
  /** 0 is dry, 1 soaked with standing water on the flat. */
  wetness: uniform(0),
};

export interface Measured {
  tileMetres: number;
  colorSize: number;
  /** Linear average of the source. */
  mean: number[];
  roughness: number;
  metalness: number;
}

export interface SurfaceTextures {
  color: Texture;
  normal: Texture;
  orm: Texture;
  variation: Texture;
  detail: Texture;
}

/** Two numbers from 0 to 1 that look random but always follow from the same whole number. */
const scatter = (seed: Node<'float'>): Node<'vec2'> =>
  fract(sin(vec2(seed.mul(12.99), seed.mul(78.23)).add(1)).mul(4375.85));

/** Road dust, soot and algae, in linear colour. */
const DIRT = vec3(0.052, 0.047, 0.036);
/** Size of one repeat of the fine grain, in metres. */
const DETAIL_METRES = 0.31;

/**
 * The shader every library material shares. It reads 11 textures per pixel, or 13 for a `loose`
 * material, about half of them tiny. Everything that differs between materials is a uniform, except
 * the few switches read here in plain TypeScript, so most of them share one compiled program.
 */
export function createSurface(
  name: string,
  settings: MaterialSettings,
  measured: Measured,
  maps: SurfaceTextures,
  options: Readonly<MaterialOptions> = {},
): MeshStandardNodeMaterial {
  const { mapping = 'uv', groundY, wallTop, grime = 1, grimeAttribute = false } = options;
  const world = mapping === 'world';
  const loose = settings.loose === true;

  // --- Where on the surface ---------------------------------------------------------------------
  const up = normalWorldGeometry.y;
  /** 1 on the ground, 0 on walls and pitched roofs, which drain. */
  const flat = smoothstep(0.8, 0.97, up);
  const vertical = float(1).sub(smoothstep(0.3, 0.6, abs(up)));
  const isFloor = abs(up).greaterThan(0.7);
  // Along the wall, to the right as seen from in front of it.
  const along = normalize(vec3(normalWorldGeometry.z, 0, normalWorldGeometry.x.negate()).add(vec3(1e-5, 0, 0)));
  const plane = select(
    isFloor,
    vec2(positionWorld.x, positionWorld.z.negate()),
    vec2(dot(positionWorld, along), positionWorld.y),
  );
  const metres = world ? plane : uv();
  const tile = uniform(measured.tileMetres);
  // The first row of the image is its top, so v runs downwards in the texture.
  const at = metres.div(tile).mul(vec2(1, -1));
  // In metres, as it would look through a 60 degree lens, so that a zoomed view counts as close.
  const distance = positionView.z.negate().mul(1.73).div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y);
  const near = exp(distance.div(-7));
  /** Things this far away blur into one tone, so their pattern would show only as a grid. */
  const far = smoothstep(12, 55, distance);
  const kept = mix(1, settings.distant ?? 0.4, far);

  // Noise by world position, so that no two buildings weather alike. The third axis only shifts it, to
  // keep parallel walls different without slanting the pattern.
  const depth = dot(positionWorld, normalWorldGeometry);
  const place = plane.add(vec2(depth.mul(0.37), depth.mul(0.83)));
  const broad = texture(maps.variation, place.div(61));
  // Two sizes that never line up, so that no blotch comes round again. Averaging them flattens the
  // noise, and the last step restores its strength.
  const local = texture(maps.variation, vec2(place.y, place.x).div(13.7))
    .add(texture(maps.variation, place.div(22.3).add(0.31)))
    .sub(1)
    .mul(0.72)
    .add(0.5)
    .clamp(0, 1);

  // --- Colour -------------------------------------------------------------------------------------
  const mean = uniform(new Vector3().fromArray(measured.mean));
  const target = uniform(new Color(options.color ?? settings.albedo));
  // A very small mipmap holds only the slow changes across a tile. Those are what the eye picks out
  // as a repeating pattern, so divide them out; noise that never repeats replaces them.
  // The jumps below would confuse the automatic choice of mipmap, so it goes by the unbroken position.
  const across = dFdx(at);
  const down = dFdy(at);
  const evenly = (where: Node<'vec2'>, scale = 1): Node<'vec3'> => {
    const slow = texture(maps.color, where).level(float(Math.log2(measured.colorSize) - 2.8)).rgb;
    return texture(maps.color, where).grad(across.mul(scale), down.mul(scale)).rgb.mul(mean).div(slow.max(mean.mul(0.25)));
  };
  // From about 10 m on, each irregular patch a few metres across shows its own part of the tile.
  // A small mipmap keeps the outlines smooth; ragged ones show up as swirls.
  // Closer than that the courses would not meet, but from there nobody can see it.
  const patch = floor(texture(maps.variation, place.yx.div(47)).level(float(3.5)).g.mul(20));
  const [columns, rows] = settings.grid ?? [0, 0];
  const whole = (value: Node<'float'>, parts: number): Node<'float'> =>
    parts > 0 ? floor(value.mul(parts)).div(parts) : value;
  const random = scatter(patch);
  const jump = vec2(whole(random.x, columns), whole(random.y, rows));
  const swap = step(0.5, smoothstep(8, 20, distance).mul(1.02).add(broad.a.sub(0.5).mul(0.6)));
  let spot: Node<'vec2'> = at.add(jump.mul(swap));
  if (settings.courses) {
    const { count, first } = settings.courses;
    const shift = scatter(floor(spot.y.sub(first).mul(count)));
    spot = spot.add(vec2(shift.x, whole(shift.y, count)));
  }
  const level = evenly(spot);
  const relative = level.div(mean);
  const grey = luminance(level).div(luminance(mean));
  const pattern = mix(vec3(grey), relative, settings.chroma);
  let strength = mix(vec3(1), pattern, kept.mul(settings.contrast));
  if (loose) {
    const turned = vec2(at.x.mul(0.8).sub(at.y.mul(0.6)), at.x.mul(0.6).add(at.y.mul(0.8))).mul(0.37).add(0.41);
    const second = luminance(evenly(turned, 0.37)).div(luminance(mean));
    strength = strength.mul(mix(float(1), second, settings.contrast * 0.55));
  }
  const tone = broad.r.sub(0.5).mul(1.3).add(local.r.sub(0.5).mul(0.7)).mul(settings.variation * 1.6);
  const warmth = broad.g.sub(0.5).add(local.g.sub(0.5).mul(0.6)).mul(settings.variation * 0.45);
  let albedo: Node<'vec3'> = strength.mul(target).mul(tone.add(1)).mul(vec3(warmth.add(1), 1, float(1).sub(warmth)));

  // --- Dirt ---------------------------------------------------------------------------------------
  const orm = texture(maps.orm, spot).grad(across, down);
  // Under a grey sky this map alone would draw the repeat, so it fades like the others.
  const occlusion = mix(0.9, orm.r, kept);
  const cavity = float(1).sub(occlusion);
  let dirt: Node<'float'> = cavity.mul(0.5).add(smoothstep(0.45, 0.9, local.b).mul(0.3));
  const height = world ? positionWorld.y.sub(uniform(groundY ?? 0)) : metres.y;
  if (!world || groundY !== undefined) {
    // Splashes to about knee height, and rising damp in uneven patches above them.
    const splash = exp(height.max(0).div(-0.3)).mul(0.75);
    const damp = smoothstep(0, 1, float(1).sub(height.div(local.a.mul(2.2).add(0.3)))).mul(0.55);
    dirt = dirt.add(splash.add(damp).mul(vertical));
  }
  // By world position, so that neighbours with the same mesh do not match.
  const run = texture(maps.variation, vec2(place.x.div(5.3), metres.y.div(110))).b
    .add(texture(maps.variation, vec2(place.x.div(-8.6), metres.y.div(70))).a)
    .mul(0.5);
  const runs = smoothstep(0.46, 0.7, run);
  if (wallTop !== undefined) {
    const below = uniform(wallTop).sub(height).max(0);
    dirt = dirt.add(exp(below.div(-1.3)).mul(runs.mul(0.8).add(0.12)).mul(vertical));
  }
  if (grimeAttribute) dirt = dirt.add(attribute<'float'>('grime', 'float').mul(runs.mul(0.6).add(0.5)));
  const dirty = clamp(dirt.mul(uniform(grime)), 0, 0.9);
  albedo = mix(albedo, albedo.mul(0.3).add(DIRT.mul(0.45)), dirty);

  // --- Water --------------------------------------------------------------------------------------
  const wetness = surfaceState.wetness;
  // Walls get less rain than the ground, and get it unevenly.
  const film = clamp(wetness.mul(mix(local.a.mul(0.7).add(0.35), float(1), flat)), 0, 1);
  const porous = settings.porosity;
  // Water fills the pores of a rough surface, so less light comes back out, and its colour deepens.
  const soaked = albedo.mul(mix(float(1), mix(float(0.5), float(0.3), flat), porous)).mul(mix(vec3(1), albedo.div(max(luminance(albedo), 0.001)), 0.2 * porous));
  // Water stands where the ground dips, once there is enough of it.
  const pool = flat.mul(smoothstep(0.42, 0.6, broad.b.mul(0.45).add(local.a.mul(0.4)).add(cavity.mul(0.25)).add(wetness.mul(0.36)).sub(0.22))).mul(smoothstep(0.45, 0.9, wetness));
  albedo = mix(albedo, soaked, film);

  const dry = clamp(mix(measured.roughness, orm.g, kept).mul(settings.roughness / measured.roughness), 0.08, 1);
  const dusty = mix(dry, 0.95, dirty.mul(0.7));
  const wet = mix(dusty, mix(0.45, 0.36, flat), film.mul(0.85));
  // Falling drops ruffle it, also where single rings are too small to see.
  let roughness: Node<'float'> = mix(wet, rainState.rain.mul(0.06).add(0.05), pool);

  // --- Bumps --------------------------------------------------------------------------------------
  const grain = texture(maps.detail, metres.div(DETAIL_METRES));
  const bumps = texture(maps.normal, spot).grad(across, down).rgb;
  const fine = grain.xy.sub(0.5).mul(near).mul(settings.detail);
  // Standing water hides the bumps under it.
  const calm = float(1).sub(pool.mul(0.96)).mul(float(1).sub(film.mul(flat).mul(0.35)));
  const tilt = bumps.xy.sub(0.5).mul(kept).add(fine).mul(calm);
  albedo = albedo.mul(grain.z.sub(0.5).mul(near).mul(settings.detail * 0.5).add(1));

  const material = new MeshStandardNodeMaterial({ name });
  material.colorNode = vec4(clamp(albedo, 0, 0.9), 1);
  material.metalnessNode = mix(measured.metalness, orm.b, kept).mul(float(1).sub(dirty));
  material.aoNode = occlusion;
  // Raindrops ring standing water. Smooth paint carries drops and streaks; on brick they sink in.
  const ringed = rings(positionWorld).mul(flat).mul(pool.mul(0.9).add(film.mul(0.1)));
  let lean: Node<'vec3'> = vec3(ringed.x, 0, ringed.y);
  if (porous < 0.2) {
    const { slope, water } = trickles(plane);
    const upright = vertical.mul(settings.family === 'metal' ? 0.4 : 0.25);
    lean = lean.sub(along.mul(slope.x).add(vec3(0, slope.y, 0)).mul(upright));
    roughness = mix(roughness, 0.08, water.mul(vertical));
  }
  const rained = (normal: Node<'vec3'>): Node<'vec3'> => normalize(normal.sub(cameraViewMatrix.mul(vec4(lean, 0)).xyz));
  material.roughnessNode = roughness;
  if (world) {
    const right = select(isFloor, vec3(1, 0, 0), along);
    const upward = select(isFloor, vec3(0, 0, -1), vec3(0, 1, 0));
    const tangent = tilt.mul(2);
    const normal = right.mul(tangent.x).add(upward.mul(tangent.y)).add(normalWorldGeometry.mul(bumps.z.mul(2).sub(1)));
    material.normalNode = rained(normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz));
  } else {
    material.normalNode = rained(normalMap(vec3(tilt.add(0.5), bumps.z)).xyz);
  }
  return material;
}

/** The decal atlas: laid just over a surface, it darkens and shines in the rain with everything else. */
export function createDecalSurface(maps: Pick<SurfaceTextures, 'color' | 'normal' | 'orm'>): MeshStandardNodeMaterial {
  const picture = texture(maps.color, uv());
  const orm = texture(maps.orm, uv());
  const flat = smoothstep(0.55, 0.85, normalWorldGeometry.y);
  const film = surfaceState.wetness.mul(mix(0.6, 1, flat));
  const material = new MeshStandardNodeMaterial({
    name: 'decals',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.colorNode = vec4(picture.rgb.mul(mix(1, 0.6, film)), picture.a);
  material.roughnessNode = mix(orm.g, mix(0.42, 0.2, flat), film.mul(0.85));
  material.metalnessNode = orm.b;
  // The atlas is stored top row first and its UVs run downwards, so turn the green channel over.
  material.normalNode = normalMap(texture(maps.normal, uv()).rgb, vec2(1, -1)).xyz;
  return material;
}
