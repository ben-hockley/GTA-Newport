/**
 * The surface of the river. The Usk carries so much silt that you see a hand's depth into it, so it is lit like wet
 * mud with a mirror on top: the sky's light comes from the scene like everyone else's, and what stands on the banks
 * is found by following rays through the picture of the frame before.
 */
import {
  Break, cameraNear, cameraPosition, dot, exp, float, Fn, fract, getScreenPosition, If,
  interleavedGradientNoise, Loop, max, min, mix, normalize, normalView, pmremTexture, positionView, positionWorld, pow,
  reflect, screenCoordinate, smoothstep, texture, transformNormalToView, uniform, vec2, vec3, vec4, cameraWorldMatrix,
} from 'three/tsl';
import { Color, type DataTexture, MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Node, type Texture } from 'three/webgpu';
import { rings } from '../../engine/rain.ts';
import { discardInsideHulls } from './hulls.ts';
import type { LastPicture } from './last-picture.ts';
import { FLOW_AREA } from './maps.ts';
import { waterState } from './state.ts';

/** Beyond this the map has run out and the estuary begins. */
const SOUTH_END = FLOW_AREA.minZ + (FLOW_AREA.rows - 1) * FLOW_AREA.step;

/** Seconds in which the ripples are carried along before they start again. Two sets take turns, so it does not show. */
const CARRY = 5;
/** Metres that one repeat of the ripples covers. */
const RIPPLES = 7.3;
const CHOP = 2.17;

/** Longest reflection, in metres, and the steps taken along it. */
const REACH = 140;
const STEPS = 11;
const REFINE = 5;

export interface WaterMaps {
  readonly flow: DataTexture;
  readonly ripples: DataTexture;
}

/** Reads the flow map at a place in the world. Beyond it the river is deep and still. */
export function flowAt(maps: WaterMaps, place: Node<'vec2'>): Node<'vec4'> {
  const { minX, minZ, step, columns, rows } = FLOW_AREA;
  return texture(maps.flow, place.sub(vec2(minX, minZ)).div(step).add(0.5).div(vec2(columns, rows))).level(float(0));
}

export interface WaterOptions {
  /** `scene.environment` and the last picture, for the reflections. Without them there are none but the sky's. */
  readonly mirror?: { readonly environment: Texture; readonly last: LastPicture };
}

export function createWaterMaterial(maps: WaterMaps, { mirror }: WaterOptions): MeshStandardNodeMaterial {
  const { level, stream, time, wetness } = waterState;
  const place = positionWorld.xz;
  const distance = positionWorld.distance(cameraPosition).toVar();
  const map = flowAt(maps, place).toVar();
  // The estuary beyond the map.
  const mapped = smoothstep(SOUTH_END, SOUTH_END - 30, place.y).toVar();
  const depth = mix(float(6), level.sub(map.z), mapped).toVar();
  const flow = mix(vec2(-0.15, 0.6), map.xy, mapped).mul(stream).toVar();

  // --- Ripples ------------------------------------------------------------------------------------
  const turn = fract(time.div(CARRY)).toVar();
  const other = fract(turn.add(0.5)).toVar();
  const share = turn.sub(0.5).abs().mul(2).toVar();
  // The two sizes lie at an angle to each other, or their repeats would line up into a grid.
  const turned = (v: Node<'vec2'>, sine: number): Node<'vec2'> => vec2(v.x.mul(0.8).sub(v.y.mul(sine)), v.x.mul(sine).add(v.y.mul(0.8)));
  const carried = (tile: number, own: Node<'vec2'>, sine: number): Node<'vec4'> => {
    const drift = own.mul(time);
    const at = (phase: Node<'float'>, shift: number): Node<'vec4'> => {
      const spot = place.sub(flow.mul(phase.sub(0.5).mul(CARRY))).sub(drift).div(tile);
      return texture(maps.ripples, (sine === 0 ? spot : turned(spot, sine)).add(shift));
    };
    return mix(at(turn, 0), at(other, 0.37), share);
  };
  const long = carried(RIPPLES, vec2(0.11, 0.05), 0).toVar();
  const short = carried(CHOP, vec2(-0.07, 0.13), 0.6).toVar();
  // Slicks and cat's-paws: patches tens of metres wide that are smoother or rougher than the rest.
  const patches = texture(maps.ripples, place.div(83).add(time.mul(0.0011))).a.toVar();
  const boils = texture(maps.ripples, place.yx.div(31).sub(time.mul(0.0023))).a.toVar();
  const rough = smoothstep(0.28, 0.72, patches.mul(0.6).add(boils.mul(0.4))).toVar();
  const slope = long.xy.sub(0.5).mul(0.2).add(turned(short.xy.sub(0.5), -0.6).mul(0.2)).mul(mix(0.3, 1.15, rough)).toVar();
  const calm = smoothstep(0, 0.5, depth);
  const bend = slope.mul(calm.mul(0.8).add(0.2)).add(rings(positionWorld));
  // From afar only the sides of the ripples that face the eye can be seen, so there is more silt and less sky.
  const towards = cameraPosition.xz.sub(place).div(distance).mul(smoothstep(10, 160, distance)).mul(rough.mul(0.1).add(0.05));
  const normal = normalize(vec3(bend.x.negate(), 1, bend.y.negate()).add(vec3(towards.x, 0, towards.y)));

  // --- Colour -------------------------------------------------------------------------------------
  const silt = mix(uniform(new Color('#5a4c36')), uniform(new Color('#726147')), boils.mul(0.55).add(patches.mul(0.45)));
  // Threads of scum that the stream draws out, and a thin line of it where the water laps at the mud.
  const thread = smoothstep(0.55, 0.95, map.w.mul(mapped).mul(0.72).add(long.w.mul(0.28))).mul(smoothstep(0.3, 1, short.z)).mul(0.4).mul(smoothstep(140, 30, distance));
  const lapping = smoothstep(0.22, 0.03, depth).mul(smoothstep(0.3, 0.7, short.z)).mul(0.45).mul(smoothstep(200, 60, distance));
  const foam = max(thread, lapping).toVar();

  const material = new MeshStandardNodeMaterial({ name: 'river', transparent: true });
  const shown = Fn(() => {
    discardInsideHulls();
    return float(1).sub(exp(max(depth, 0).mul(-7)));
  })();
  material.colorNode = vec4(mix(silt, vec3(0.36, 0.33, 0.27), foam), 1);
  material.opacityNode = shown;
  // Ripples too small to see from afar still spread the light.
  material.roughnessNode = mix(mix(0.07, 0.2, smoothstep(20, 400, distance)).add(rough.mul(0.05)), float(0.6), foam);
  material.metalness = 0;
  material.normalNode = transformNormalToView(normal);
  if (mirror) material.emissiveNode = bankReflections(mirror.environment, mirror.last, foam.oneMinus().mul(smoothstep(0.02, 0.35, wetness).oneMinus()));
  return material;
}

/**
 * Only depth, where the bed is well below `deepest` metres. Not near the edge: there the ground as it is drawn can be
 * lower than the map says, and nothing would cover the gap.
 */
export function createMurkMaterial(maps: WaterMaps, deepest: number): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ name: 'river-murk', colorWrite: false });
  const place = positionWorld.xz;
  material.maskNode = waterState.level.sub(flowAt(maps, place).z).greaterThan(deepest + 0.3).or(place.y.greaterThan(SOUTH_END));
  return material;
}

/** What the banks, walls and bridges add to the sky's reflection, or take away from it where they are darker. */
function bankReflections(environment: Texture, last: LastPicture, strength: Node<'float'>): Node<'vec3'> {
  const skyLight = (towards: Node<'vec3'>): Node<'vec3'> => pmremTexture(environment, towards, float(0.15)).rgb.mul(waterState.skyFill);
  return Fn(() => {
    const eye = normalize(positionView).toVar();
    const facing = max(dot(eye.negate(), normalView), 0).toVar();
    const mirror = mix(float(0.03), float(0.95), pow(facing.oneMinus(), 5)).mul(strength).mul(last as unknown as Node<'float'>).toVar();
    const result = vec3(0).toVar();
    If(mirror.greaterThan(0.03), () => {
      const noise = interleavedGradientNoise(screenCoordinate.xy.add(fract(waterState.time.mul(7.77)).mul(64))).toVar();
      // Never down into the water, where the bed would show through.
      const bounced = cameraWorldMatrix.mul(vec4(reflect(eye, normalView), 0)).xyz;
      const world = normalize(vec3(bounced.x, bounced.y.abs().max(0.015), bounced.z)).toVar();
      // From here on everything is where the camera saw it a frame ago.
      const from = last.view.mul(vec4(positionWorld, 1)).xyz.toVar();
      const direction = normalize(last.view.mul(vec4(world, 0)).xyz).toVar();
      const toCamera = direction.z.greaterThan(0.001).select(from.z.add(cameraNear.mul(2)).negate().div(direction.z.max(0.001)), float(REACH));
      const length = toCamera.clamp(0.01, REACH).toVar();
      // The steps are even in the picture, not in the world, or they would jump over anything thin, such as a bridge.
      const near = last.projection.mul(vec4(from, 1)).toVar();
      const far = last.projection.mul(vec4(from.add(direction.mul(length)), 1)).toVar();
      const start = near.xy.div(near.w).toVar();
      const across = far.xy.div(far.w).sub(start).toVar();
      // How much of the way there it leaves the picture.
      const leaves = across.sign().sub(start).div(across.abs().max(0.0001).mul(across.sign().add(across.sign().abs().oneMinus()))).toVar();
      const share = min(leaves.x, leaves.y).clamp(0, 1).toVar();
      const past = float(0).toVar();
      const reached = float(0).toVar();
      const found = float(0).toVar();
      const spot = vec2(0).toVar();
      Loop(STEPS, ({ i }) => {
        const t = pow(float(i).add(noise.mul(0.6)).add(0.1).div(STEPS), 1.4).mul(share).toVar();
        reached.assign(length.mul(t).mul(near.w).div(mix(far.w, near.w, t)));
        const point = from.add(direction.mul(reached)).toVar();
        spot.assign(getScreenPosition(point, last.projection));
        If(spot.x.lessThan(0).or(spot.x.greaterThan(1)).or(spot.y.lessThan(0)).or(spot.y.greaterThan(1)), () => {
          Break();
        });
        // However far behind: it may have gone in through the underside of a bridge and be behind its parapet by now.
        If(last.viewZAt(spot).greaterThan(point.z.add(reached.mul(0.002)).add(0.03)), () => {
          found.assign(1);
          Break();
        });
        past.assign(reached);
      });
      // After dark the sky lights things more than it shines, so that streets stay readable. Its reflection should not.
      const dim = vec3(0).toVar();
      If(waterState.skyFill.greaterThan(1.02), () => {
        dim.assign(skyLight(world).mul(float(1).div(waterState.skyFill).sub(1)));
      });
      result.assign(dim.mul(mirror));
      If(found.greaterThan(0.5), () => {
        Loop(REFINE, () => {
          const middle = past.add(reached).mul(0.5).toVar();
          const point = from.add(direction.mul(middle)).toVar();
          spot.assign(getScreenPosition(point, last.projection));
          If(last.viewZAt(spot).greaterThan(point.z), () => {
            reached.assign(middle);
          }).Else(() => {
            past.assign(middle);
          });
        });
        const edge = vec2(0.5).sub(spot.sub(0.5).abs());
        const inside = smoothstep(0, 0.16, edge.x).mul(smoothstep(0, 0.07, edge.y)).mul(smoothstep(REACH, REACH * 0.6, reached)).toVar();
        const seen = last.colourAt(spot);
        const sky = skyLight(world).toVar();
        // A ray that passed behind something thin ends up far from anything that was drawn. The underside of a bridge
        // is judged by its height instead: a pixel there covers many metres.
        const there = from.z.add(direction.z.mul(reached)).toVar();
        const drawn = last.viewZAt(spot).toVar();
        const above = positionWorld.y.add(world.y.mul(reached)).sub(cameraPosition.y).toVar();
        const apart = above.mul(drawn.div(there).sub(1)).abs();
        const gap = drawn.sub(there).abs().toVar();
        const touches = smoothstep(reached.mul(0.06).add(1.5), reached.mul(0.02).add(0.5), gap);
        const under = smoothstep(reached.mul(0.12).add(3), reached.mul(0.05).add(1), gap).mul(smoothstep(0.9, 0.3, apart)).mul(smoothstep(1.5, 3, above));
        inside.mulAssign(touches.max(under));
        result.assign(mix(dim, seen.min(sky.mul(6)).sub(sky), inside).mul(mirror));
      });
    });
    return result;
  })();
}
