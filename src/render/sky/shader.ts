/**
 * What the sky looks like in every direction, and the haze that everything fades into. The numbers come from
 * `sky.ts`, which sets `skyUniforms` every frame.
 */
import type { SkyNode } from 'three/addons/objects/SkyMesh.js';
import {
  abs,
  cameraPosition,
  clamp,
  cross,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  If,
  length,
  log2,
  Loop,
  max,
  min,
  mix,
  normalize,
  positionWorld,
  pow,
  smoothstep,
  sqrt,
  step,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { Color, type DataTexture, Matrix3, type Node, type TextureNode, Vector2, Vector3 } from 'three/webgpu';
import { NOISE_SIZE } from './noise.ts';

type Float = Node<'float'>;
type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;

export const skyUniforms = {
  gain: uniform(1),
  zenith: uniform(new Color()),
  horizon: uniform(new Color()),
  glow: uniform(new Color()),
  sun: uniform(new Vector3(0, 1, 0)),
  /** On the ground plane, unit length. */
  sunAcross: uniform(new Vector2(1, 0)),
  /** Colour of the sun's disc. */
  sunDisc: uniform(new Color()),
  moon: uniform(new Vector3(0, 1, 0)),
  /** Radiance of the moon's lit face. */
  moonDisc: uniform(new Color()),
  /** Whichever of the two lights the clouds, and its light. */
  cloudLight: uniform(new Vector3(0, 1, 0)),
  cloudColour: uniform(new Color()),
  /** Light on the clouds from the city below. */
  cityGlow: uniform(new Color()),
  stars: uniform(0),
  starTurn: uniform(new Matrix3()),
  heaps: uniform(0.5),
  layer: uniform(0),
  layerColour: uniform(new Color()),
  streaks: uniform(0.4),
  /** How far the wind has carried the low clouds, in metres, when the map being drawn was begun. */
  drift: uniform(new Vector2()),
  /** How far it has carried them since the map on show was begun. */
  since: uniform(new Vector2()),
  /** Haze at the horizon opposite the sun, beside it and towards it. */
  hazeAway: uniform(new Color()),
  hazeSide: uniform(new Color()),
  hazeSun: uniform(new Color()),
  haze: uniform(0.0005),
  /** Light thrown back by the ground, for the lower half of the environment map. */
  ground: uniform(new Color()),
};

const u = skyUniforms;

/** Bright skies near the sun go far beyond what a picture can show. This bends them back. */
export const BEND = 1.6;

/** Colour of thick haze in a direction. */
function hazeColour(direction: Vec3): Vec3 {
  // Fades by itself when looking up or down, away from the glow.
  const across = dot(direction.xz, u.sunAcross).toVar();
  const base = mix(u.hazeAway, u.hazeSide, clamp(across.add(1), 0, 1));
  // Must follow the shape of the glow in `sky.ts`.
  return mix(base, u.hazeSun, pow(clamp(across, 0, 1), float(7)));
}

/** For `scene.fogNode`: colour and share of the haze between the camera and what is drawn. */
export function sceneHaze(): { colour: Vec3; share: Float } {
  const away = positionWorld.sub(cameraPosition);
  const distance = length(away);
  // Squared, so that the street stays clear and the hills still go.
  const depth = distance.mul(u.haze);
  return { colour: hazeColour(away.div(max(distance, 0.001))), share: exp(depth.mul(depth).negate()).oneMinus() };
}

const hash3 = (cell: Vec3): Vec3 => {
  const p = fract(cell.mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  p.addAssign(dot(p, p.yxz.add(33.33)));
  return fract(p.xxy.add(p.yxx).mul(p.zyx));
};

const STAR_CELLS = 46;

function stars(direction: Vec3): Vec3 {
  const at = u.starTurn.mul(direction).mul(STAR_CELLS).toVar();
  const cell = floor(at).toVar();
  const random = hash3(cell).toVar();
  const place = cell.add(random.mul(0.5).add(0.25)).toVar();
  // Only cells that the sphere passes through the middle of have a star, or half stars would show.
  const onSphere = step(abs(length(place).sub(STAR_CELLS)), 0.3);
  const gap = length(normalize(place).sub(at.div(STAR_CELLS)));
  const rank = hash3(cell.add(17)).toVar();
  const size = pow(rank.x, float(16));
  const spread = smoothstep(mix(float(0.0015), float(0.0027), size), float(0), gap).toVar();
  // Squared, for a soft edge around a bright middle.
  const point = spread.mul(spread);
  const tint = mix(vec3(1, 0.82, 0.66), vec3(0.72, 0.84, 1), rank.y);
  // City air hides the faint ones and everything low.
  const clear = smoothstep(0.06, 0.5, direction.y);
  return tint.mul(point.mul(onSphere).mul(size.mul(0.42).add(pow(rank.x, float(4)).mul(0.05)).add(0.01)).mul(clear).mul(u.stars));
}

const MOON_RADIUS = 0.0095;
const SUN_RADIUS = 0.0075;

function moon(direction: Vec3, noise: DataTexture): Vec3 {
  const facing = dot(direction, u.moon).toVar();
  const off = direction.sub(u.moon.mul(facing)).div(MOON_RADIUS).toVar();
  const radius = length(off).toVar();
  const colour = vec3(0).toVar();
  If(facing.greaterThan(0.9), () => {
    // The face that we see bulges towards us, and the real sun lights it, which gives the phase.
    const normal = off.sub(u.moon.mul(sqrt(max(radius.mul(radius).oneMinus(), 0))));
    const lit = smoothstep(-0.03, 0.22, dot(normal, u.sun));
    const side = normalize(cross(vec3(0, 1, 0), u.moon));
    const up = cross(u.moon, side);
    const spot = vec2(dot(off, side), dot(off, up));
    const seas = texture(noise, spot.mul(0.07).add(vec2(0.31, 0.62))).level(float(1)).a;
    const face = mix(float(0.62), float(1.05), smoothstep(0.25, 0.7, seas));
    const disc = smoothstep(1.06, 0.94, radius);
    const halo = exp(radius.mul(-0.22)).mul(0.035).add(exp(radius.mul(-0.05)).mul(0.008));
    colour.assign(u.moonDisc.mul(disc.mul(lit).mul(face).add(halo)));
  });
  return colour;
}

/** Forward scattering makes cloud edges shine around the light. */
function phase(cosine: Float): Float {
  const lobe = (g: number): Float => pow(float(1 + g * g).sub(cosine.mul(2 * g)), float(-1.5)).mul(1 - g * g);
  return min(mix(lobe(-0.15), lobe(0.62), 0.45), 3);
}

const EARTH = 700_000;
/** Heights and sizes in metres. The wind grows with height, so that all layers cross the view equally fast. */
const HEAPS = { base: 1000, depth: 900, size: 9500, billow: 2300 };
const STREAKS = { base: 7000, size: 30_000 };
const LAYER = { base: 700, size: 5200 };
const STEPS = 8;

/** Distance along a ray to a height, over a ball that is small enough to bring the horizon near. */
function reach(up: Float, height: number): Float {
  const fall = up.mul(EARTH);
  return sqrt(fall.mul(fall).add(height * 2 * EARTH + height * height)).sub(fall);
}

/** Pixels along each side of the sky map. */
export const MAP_SIZE = 1536;
/** Radians that one of its pixels covers, on average. */
const MAP_PIXEL = Math.sqrt(2 * Math.PI) / MAP_SIZE;

/** The upper half of all directions, folded flat onto a square. The horizon runs along its edge. */
function toMap(direction: Vec3): Vec2 {
  const flat = direction.xz.div(abs(direction.x).add(abs(direction.y)).add(abs(direction.z)));
  return vec2(flat.x.add(flat.y), flat.x.sub(flat.y)).mul(0.5).add(0.5);
}

/** The direction that a place on the map stands for. */
export function fromMap(place: Vec2): Vec3 {
  const at = place.mul(2).sub(1);
  const flat = vec2(at.x.add(at.y), at.x.sub(at.y)).mul(0.5);
  return normalize(vec3(flat.x, max(abs(flat.x).add(abs(flat.y)).oneMinus(), 0), flat.y));
}

/** Reads the map. Its clouds move on with the wind until the next map is ready. */
function readMap(map: TextureNode, direction: Vec3): Node<'vec4'> {
  const up = max(direction.y, 0).toVar();
  const moved = direction.xz.add(u.since.div(reach(up, HEAPS.base)));
  return map.sample(toMap(vec3(moved.x, up, moved.y))).level(float(0));
}

/** What the camera sees: the map, with the sharp things behind its clouds. */
export function skyDome(direction: Vec3, map: TextureNode, noise: DataTexture): Node<'vec4'> {
  return Fn(() => {
    const ray = direction.toVar();
    const seen = readMap(map, ray).toVar();
    const colour = seen.rgb.toVar();
    If(seen.a.greaterThan(0.002), () => {
      const beyond = float(1).sub(clamp(dot(ray, u.sun), -1, 1)).toVar();
      const behind = vec3(0).toVar();
      // Further out the glow is too weak to see.
      If(beyond.lessThan(0.16), () => {
        const disc = smoothstep(1.1, 0.9, sqrt(beyond.mul(2)).div(SUN_RADIUS));
        const corona = exp(beyond.mul(-900)).mul(0.05).add(exp(beyond.mul(-60)).mul(0.008));
        behind.addAssign(u.sunDisc.mul(disc.add(corona)));
      });
      If(u.stars.greaterThan(0.001), () => {
        behind.addAssign(stars(ray));
      });
      behind.addAssign(moon(ray, noise));
      colour.addAssign(behind.mul(seen.a));
    });
    return vec4(colour, 1);
  })();
}

/** The light that reaches the ground: the map, with ground below the horizon. */
export function skyLight(direction: Vec3, map: TextureNode): Node<'vec4'> {
  return vec4(mix(u.ground, readMap(map, direction).rgb, smoothstep(-0.05, 0.01, direction.y)), 1);
}

/**
 * Air and clouds in a direction, and in alpha how much of what lies behind them shows through. This is the
 * costly part, so it is drawn into a map a piece at a time: see `map.ts`. `air` is three's sky for the same
 * direction, without its own clouds and sun.
 */
export function skyColour(direction: Vec3, air: SkyNode, noise: DataTexture): Node<'vec4'> {
  return Fn(() => {
    const ray = direction.toVar();
    const up = max(ray.y, 0).toVar();

    // The clear sky. Muted, because the calculated one is a postcard blue.
    const raw = (air as unknown as Node<'vec4'>).rgb.mul(u.gain).toVar();
    raw.assign(mix(vec3(dot(raw, vec3(0.2126, 0.7152, 0.0722))), raw, 0.72));
    raw.assign(raw.div(max(raw.r, max(raw.g, raw.b)).div(BEND).add(1)));
    const height = pow(up, float(0.55)).toVar();
    const sky = raw.add(mix(u.horizon, u.zenith, height)).toVar();
    const flat = dot(ray.xz.div(max(length(ray.xz), 0.001)), u.sunAcross);
    const side = clamp(flat.mul(0.5).add(0.5), 0, 1);
    sky.addAssign(u.glow.mul(side.mul(side).mul(exp(up.mul(-5.5)))));
    const open = float(1).toVar();

    const haze = hazeColour(ray).toVar();
    const toLight = dot(ray, u.cloudLight).toVar();
    const shine = phase(toLight).toVar();
    const sample = (at: Vec2, size: number, distance: Float): Node<'vec4'> => {
      const texel = size / NOISE_SIZE;
      // A pixel covers more cloud the lower one looks.
      const covered = distance.mul(MAP_PIXEL).div(sqrt(up.add(0.02))).div(texel);
      return texture(noise, at.div(size)).level(max(log2(covered), 0));
    };

    If(ray.y.greaterThan(0.004), () => {
      // High streaks of ice.
      const farAway = reach(up, STREAKS.base).toVar();
      const high = ray.xz.mul(farAway).add(u.drift.mul(STREAKS.base / HEAPS.base)).toVar();
      const thin = sample(high, STREAKS.size, farAway).toVar();
      const fine = sample(high.add(vec2(4100, 900)), STREAKS.size * 0.43, farAway).b;
      const wisps = smoothstep(u.streaks.oneMinus(), 1.25, thin.b.mul(0.72).add(thin.a.mul(0.38)).add(fine.sub(0.5).mul(0.25)));
      const wispLight = u.cloudColour.mul(shine.mul(0.09).add(0.07)).add(mix(u.horizon, u.zenith, 0.5));
      sky.assign(mix(sky, wispLight, wisps.mul(0.62)));
      open.mulAssign(wisps.mul(0.62).oneMinus());

      // Heaps, in a slab a few hundred metres deep. The patterns are read where the ray enters and leaves it and
      // blended in between: reading them at every step would show the steps.
      const near = reach(up, HEAPS.base).toVar();
      // Low down the ray crosses many clouds, so only its first part counts.
      const depth = min(reach(up, HEAPS.base + HEAPS.depth).sub(near), 1700).toVar();
      const enters = ray.xz.mul(near).add(u.drift).toVar();
      const leaves = ray.xz.mul(near.add(depth)).add(u.drift).toVar();
      const lumpsAt = (at: Vec2): Float => {
        // The second reading is turned and larger, so that the pattern does not repeat.
        const turned = vec2(at.x.mul(0.8).sub(at.y.mul(0.6)), at.x.mul(0.6).add(at.y.mul(0.8)));
        return sample(at, HEAPS.size, near).r.mul(0.7).add(sample(turned, HEAPS.size * 2.7, near).r.mul(0.3));
      };
      const first = lumpsAt(enters).toVar();
      const last = lumpsAt(leaves).toVar();
      const least = u.heaps.oneMinus().mul(0.86).add(0.07).toVar();
      const middle = mix(enters, leaves, 0.4).toVar();
      const billow = sample(middle, HEAPS.billow, near).g.toVar();
      const crumbs = sample(middle.yx, HEAPS.billow * 0.31, near).g.toVar();
      const detail = billow.mul(0.7).add(crumbs.mul(0.3)).sub(0.5).mul(0.2).toVar();
      const fieldFirst = first.add(detail.mul(0.75)).toVar();
      const fieldLast = last.add(detail.mul(1.15)).toVar();

      const towards = u.cloudLight.xz.mul(float(300).div(max(u.cloudLight.y, 0.3))).toVar();
      const sunward = lumpsAt(middle.add(towards)).add(detail.mul(0.7));
      const wall = pow(clamp(sunward.sub(least).div(0.46), 0, 1), float(0.6)).toVar();
      const clearness = float(1).toVar();
      const light = vec3(0).toVar();
      const ambient = mix(u.horizon, u.zenith, 0.55).toVar();
      If(max(fieldFirst, fieldLast).greaterThan(least), () => {
        Loop(STEPS, ({ i }) => {
          const h = float(i).add(0.5).div(STEPS).toVar();
          const tall = clamp(mix(fieldFirst, fieldLast, h).sub(least).div(0.46), 0, 1).toVar();
          const crown = pow(tall, float(0.72)).mul(1.2).toVar();
          const density = smoothstep(0, 0.4, crown.sub(h)).mul(smoothstep(-0.12, 0.16, h)).mul(smoothstep(0, 0.85, tall)).toVar();
          // Cloud between here and the light, sideways and above.
          const cover = max(wall.sub(h), 0).mul(1.25).add(max(crown.sub(h), 0).mul(0.85)).toVar();
          const direct = exp(cover.mul(-2.5)).mul(shine).mul(0.31).add(exp(cover.mul(-1.1)).mul(0.12));
          const soft = ambient.mul(h.mul(0.45).add(0.55)).mul(exp(cover.mul(-0.55)).mul(0.62).add(0.45)).add(u.cityGlow.mul(h.oneMinus()));
          const opacity = exp(density.mul(depth).mul(-0.0056 / STEPS)).oneMinus().toVar();
          light.addAssign(u.cloudColour.mul(direct).add(soft).mul(clearness.mul(opacity)));
          clearness.mulAssign(opacity.oneMinus());
        });
      });
      const body = clearness.oneMinus().toVar();
      const seenThrough = exp(near.mul(u.haze).mul(-0.12)).toVar();
      open.mulAssign(clearness);
      sky.assign(sky.mul(clearness).add(mix(haze.mul(body), light, seenThrough)));

      // The flat grey layer of an overcast day, thicker in some places than in others.
      const low = reach(up, LAYER.base).toVar();
      const under = ray.xz.mul(low).add(u.drift.mul(LAYER.base / HEAPS.base)).toVar();
      const broad = sample(under, LAYER.size * 2.4, low).a;
      const rough = sample(under.add(vec2(913, 377)), LAYER.size, low);
      const thick = broad.mul(0.5).add(rough.a.mul(0.32)).add(rough.g.mul(0.18)).toVar();
      const closed = smoothstep(u.layer.oneMinus().mul(1.25).sub(0.3), u.layer.oneMinus().mul(1.25).add(0.05), thick);
      const shade = mix(float(1.2), float(0.7), smoothstep(0.2, 0.8, thick));
      // Brighter overhead than at the horizon, as measured skies are, and a little towards the sun.
      const rise = up.mul(0.45).add(0.72);
      const through = u.cloudColour.mul(pow(max(toLight, 0), float(10)).mul(0.05));
      const grey = u.layerColour.mul(shade).mul(rise).add(through).add(u.cityGlow.mul(0.8));
      const hidden = closed.mul(smoothstep(0, 0.12, u.layer)).toVar();
      sky.assign(mix(sky, grey, hidden));
      open.mulAssign(hidden.oneMinus());
    });

    // Air near the ground, the same that hides distant hills.
    const thickness = exp(up.negate().div(max(u.haze.mul(170), 0.02)));
    sky.assign(mix(sky, haze, thickness));
    return vec4(sky, open.mul(thickness.oneMinus()));
  })();
}
