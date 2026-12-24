/**
 * What wet ground reflects, found by following rays through the picture itself. Only flat, shiny ground gets
 * it: everything else keeps the reflection of the sky that its material already has.
 */
import { Break, dot, float, Fn, fract, If, interleavedGradientNoise, Loop, max, mix, normalize, perspectiveDepthToViewZ, pow, reflect, screenCoordinate, smoothstep, textureLoad, textureSize, uniform, uv, vec2, vec3, vec4, getScreenPosition, getViewPosition } from 'three/tsl';
import type { Node, TextureNode, UniformNode } from 'three/webgpu';
import { glare, WET_SKY } from '../lighting/bounce.ts';
import { colourTowards } from './height-fog.ts';
import type { View } from './view.ts';

export interface ReflectionInput {
  picture: TextureNode;
  depth: TextureNode;
  /** View space, unit length. */
  normalAt: (at: Node<'vec2'>) => Node<'vec3'>;
  roughnessAt: (at: Node<'vec2'>) => Node<'float'>;
  view: View;
  steps: number;
}

/** Longest reflection, in metres. */
const REACH = 70;
const REFINE = 4;

/** Changes every frame, so that upscaling averages the noise away. */
export const reflectionNoise = uniform(0);

/** Brightest thing in a reflection, compared with `view.white`. Lit signs would leave ragged white patches. */
const BRIGHTEST = 1.7;

/**
 * What to add to the ground's colour. It is negative where something darker than the sky is reflected. The last
 * number is 0 where there is no wet ground.
 */
export function wetReflections({ picture, depth, normalAt, roughnessAt, view, steps }: ReflectionInput, wetness: UniformNode<'float'>): Node<'vec4'> {
  const viewZAt = (at: Node<'vec2'>): Node<'float'> => perspectiveDepthToViewZ(depth.sample(at).level(float(0)).r, view.near, view.far);
  return Fn(() => {
    const at = uv();
    const result = vec4(0).toVar();
    const raw = depth.sample(at).level(float(0)).r.toVar();
    const up = view.matrix.mul(vec4(0, 1, 0, 0)).xyz;
    // Half as rough as it is. The rings of raindrops would tear a lit sign into white crumbs.
    const normal = normalize(normalAt(at).add(up)).toVar();
    const roughness = roughnessAt(at).toVar();
    const share = smoothstep(0.975, 0.996, dot(normal, up)).mul(smoothstep(0.5, 0.12, roughness)).mul(smoothstep(0.02, 0.35, wetness)).toVar();
    If(raw.lessThan(1).and(share.greaterThan(0.01)), () => {
      result.a.assign(share);
      const from = getViewPosition(at, raw, view.projectionInverse).toVar();
      const eye = normalize(from).toVar();
      const noise = interleavedGradientNoise(screenCoordinate.xy.add(reflectionNoise.mul(5.588))).toVar();
      // From other pixels, not worked out from the first: that would draw stripes across wet ground.
      const other = fract(interleavedGradientNoise(screenCoordinate.yx.add(vec2(47.3, 113.9))).add(reflectionNoise.mul(0.618))).toVar();
      // A rough film stretches lights towards the viewer much more than sideways.
      const spread = vec3(noise.sub(0.5).mul(0.3), 0, other.sub(0.5)).mul(roughness).mul(0.6);
      const direction = normalize(reflect(eye, normalize(normal.add(spread)))).toVar();
      // Stops short of the camera, behind which nothing has a place on the screen.
      const toCamera = direction.z.greaterThan(0.001).select(from.z.add(view.near.mul(2)).negate().div(direction.z.max(0.001)), float(REACH));
      const length = toCamera.clamp(0.01, REACH).toVar();
      const past = float(0).toVar();
      const reached = float(0).toVar();
      const found = float(0).toVar();
      const spot = vec2(0).toVar();
      Loop(steps, ({ i }) => {
        const t = float(i).add(other.mul(0.8)).add(0.3).div(steps);
        // Short steps first: what stands on the ground has to touch its reflection.
        reached.assign(length.mul(pow(t, 2.2)));
        const point = from.add(direction.mul(reached)).toVar();
        spot.assign(getScreenPosition(point, view.projection));
        If(spot.x.lessThan(0).or(spot.x.greaterThan(1)).or(spot.y.lessThan(0)).or(spot.y.greaterThan(1)), () => {
          Break();
        });
        const behind = viewZAt(spot).sub(point.z).toVar();
        If(behind.greaterThan(0.02).and(behind.lessThan(reached.sub(past).mul(1.6).add(0.35))), () => {
          found.assign(1);
          Break();
        });
        past.assign(reached);
      });
      If(found.greaterThan(0.5), () => {
        Loop(REFINE, () => {
          const middle = past.add(reached).mul(0.5).toVar();
          const point = from.add(direction.mul(middle)).toVar();
          spot.assign(getScreenPosition(point, view.projection));
          If(viewZAt(spot).greaterThan(point.z), () => {
            reached.assign(middle);
          }).Else(() => {
            past.assign(middle);
          });
        });
        const edge = vec2(0.5).sub(spot.sub(0.5).abs());
        const inside = smoothstep(0, 0.09, edge.x).mul(smoothstep(0, 0.09, edge.y)).mul(smoothstep(REACH, REACH * 0.6, reached));
        const facing = max(dot(eye.negate(), normal), 0);
        const mirror = mix(float(0.035), float(1).sub(roughness.mul(0.75)), pow(float(1).sub(facing), 5));
        const amount = mirror.mul(inside).mul(share);
        // On a clear day the material mirrors less.
        const tint = mix(vec3(1), vec3(...WET_SKY), glare.wetDay);
        // One lamp must not turn into a few glaring dots.
        const seen = picture.sample(spot).level(float(0)).rgb;
        const limited = seen.div(max(max(seen.r, seen.g), seen.b).div(view.white.mul(BRIGHTEST)).max(1));
        // The material already reflects the sky. What stands in front of the sky takes that away again, so that walls
        // and posts leave dark reflections.
        const sky = colourTowards(normalize(view.world.mul(vec4(direction, 0)).xyz));
        // Rough ground has a weaker sky in it than this, so not all of it goes.
        const change = limited.sub(sky);
        result.rgb.assign(change.max(0).add(change.min(0).mul(0.6)).mul(amount).mul(tint));
      });
    });
    return result;
  })();
}

/** Neighbours to average, in half-size pixels, and how much each counts. Ripples stretch reflections upright. */
const SMEAR = [[0, 0, 0.8], [1.5, -1, 0.8], [-1.5, 1, 0.8], [-0.5, -3, 0.7], [0.5, 3, 0.7], [1, -6.5, 0.5], [-1, 6.5, 0.5]] as const;

/** Smooths the noise of the single ray that each pixel follows, which upscaling alone cannot when a sign is bright. */
export function smearReflections(reflections: TextureNode, at: Node<'vec2'>): Node<'vec3'> {
  return Fn(() => {
    const own = reflections.sample(at).level(float(0)).a.toVar();
    const sum = vec4(0).toVar();
    If(own.greaterThan(0), () => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
      const texel = vec2(1).div(vec2(textureSize(textureLoad(reflections)))).toVar();
      for (const [x, y, weight] of SMEAR) {
        // Things that stand on the ground hold 0, so they neither get a reflection nor thin one out.
        sum.addAssign(reflections.sample(at.add(texel.mul(vec2(x, y)))).level(float(0)).mul(weight));
      }
    });
    return sum.rgb.div(sum.a.max(0.001)).mul(own);
  })();
}
