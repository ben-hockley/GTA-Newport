/**
 * Draws at a lower resolution and gathers the detail of the full one over several frames.
 *
 * This is three's `TAAUNode` with another way to blend, from its `setup`. To keep thin things such as railings
 * steady, three's shader trusts old colours there even if nothing in the new frame looks like them. After the
 * headlights of a passing car, or any light that is switched, that leaves glowing outlines for half a second. Here
 * old colours always have to stay close to the range of what the new frame shows. Compare with three's version
 * after an update: `node_modules/three/examples/jsm/tsl/display/TAAUNode.js`, MIT licence.
 */
import TAAUNode from 'three/addons/tsl/display/TAAUNode.js';
import { clipAABB, flickerReduction, sampleCurrentDepth } from 'three/addons/tsl/utils/TAAUtils.js';
import { context, float, Fn, ivec2, luminance, mix, safeHalfFloat, textureLoad, textureSize, uv, vec2, vec4 } from 'three/tsl';
import type { Node, NodeBuilder, NodeMaterial, RenderTarget, TextureNode, UniformNode } from 'three/webgpu';
import { sharedContext } from './screen-pass.ts';

 

/* eslint-disable @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code */

/** What three's class has and its types leave out. */
interface Inside {
  _historyRenderTarget: RenderTarget;
  _historyTextureNode: TextureNode;
  _jitterOffset: UniformNode<'vec2'>;
  _cameraNearFar: UniformNode<'vec2'>;
  _resolveMaterial: NodeMaterial;
  _reprojection: {
    getHistoryUV(at: Node<'vec2'>, texel: Node): Node<'vec2'>;
    getPreviousDepth(at: Node<'vec2'>, nearFar: Node<'vec2'>): Node<'float'>;
  };
}

/** The taps around a pixel, with the pixel itself first. */
const TAPS = [[0, 0], [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
/** How far outside the new frame's range old colours may lie on thin things, as a factor. */
const LEEWAY = 1.35;

export class Upscaler extends TAAUNode {
  static get type(): string {
    return 'Upscaler';
  }

  /** After a cut, old frames say nothing about the new one. */
  forget(): void {
    // It starts afresh when its size changes, and has no other way to ask for that.
    (this as unknown as Inside)._historyRenderTarget.setSize(1, 1);
  }

  override setup(builder: NodeBuilder): Node {
    const shown = (TAAUNode.prototype as unknown as { setup(builder: NodeBuilder): Node }).setup.call(this, builder);
    const { _resolveMaterial: material } = this as unknown as Inside;
    material.contextNode = context(sharedContext(builder));
    material.fragmentNode = this.#resolve();
    return shown;
  }

  #resolve(): Node<'vec4'> {
    const { beautyNode, depthNode, edgeDepthDiff, depthThreshold, maxVelocityLength, currentFrameWeight } = this;
    const { _historyTextureNode: history, _jitterOffset: jitter, _cameraNearFar: nearFar, _reprojection: reprojection } = this as unknown as Inside;
    return Fn(() => {
      const at = uv();
      const sizeF = vec2(textureSize(textureLoad(beautyNode))).toVar();
      // The sample of the new frame closest to this pixel, and what is in front around it.
      const place = at.mul(sizeF);
      const closestF = place.sub(vec2(0.5).add(jitter)).round();
      const depths = sampleCurrentDepth(depthNode, closestF, nearFar);
      const front = depths.get('closestDepth');
      const back = depths.get('farthestDepth');
      const before = reprojection.getHistoryUV(at, depths.get('closestPositionTexel')).toConst();
      const frontBefore = reprojection.getPreviousDepth(before, nearFar);

      const onScreen = before.greaterThanEqual(0).all().and(before.lessThanEqual(1).all());
      const isEdge = back.sub(front).greaterThan(edgeDepthDiff);
      const uncovered = front.sub(frontBefore).greaterThan(depthThreshold);
      const known = onScreen.and(isEdge.or(uncovered.not()));

      // Rebuilds this pixel from the nine samples around it, with the Lanczos curve of AMD's FSR 2.
      const kernel = known.select(vec2(textureSize(textureLoad(history))).div(sizeF).min(1.99), vec2(1)).toConst();
      const sum = vec4(0).toVar();
      const weights = float(0).toVar();
      const mean = vec4(0).toVar();
      const squares = vec4(0).toVar();
      const lowest = vec4(1e5).toVar();
      const highest = vec4(0).toVar();
      const middle = vec4(0).toVar();
      TAPS.forEach(([x, y], i) => {
        const tap = closestF.add(vec2(x, y));
        const delta = place.sub(tap.add(vec2(0.5).add(jitter))).mul(kernel);
        const d2 = delta.dot(delta).toVar();
        const taper = d2.mul(0.25).oneMinus().max(0).toVar();
        const weight = d2.oneMinus().mul(taper.pow2()).mul(taper).toVar();
        const colour = safeHalfFloat(beautyNode.load(ivec2(tap.clamp(vec2(0), sizeF.sub(1))))).toVar();
        if (i === 0) middle.assign(colour);
        lowest.assign(lowest.min(colour));
        highest.assign(highest.max(colour));
        sum.addAssign(colour.mul(weight));
        weights.addAssign(weight);
        mean.addAssign(colour.div(TAPS.length));
        squares.addAssign(colour.pow2().div(TAPS.length));
      });
      const covered = weights.greaterThan(1e-5);
      const now = covered.select(sum.div(weights.max(1e-5)).clamp(lowest, highest), middle).toVar();

      // Old colours have to fit in with the new ones.
      const motion = at.sub(before).mul(sizeF).length().div(maxVelocityLength).saturate();
      const spread = squares.sub(mean.pow2()).max(0).sqrt().mul(mix(0.5, 1, motion.oneMinus().pow2()));
      const [low, high] = [mean.sub(spread), mean.add(spread)];
      const old = safeHalfFloat(history.sample(before)).toVar();
      const clipped = clipAABB(mean.clamp(low, high), old, low, high);
      // Thin things fall between the samples in some frames, so they may keep a little more.
      const meanLight = luminance(mean.rgb).max(1e-5).toConst();
      const thin = luminance(now.rgb).sub(meanLight).abs().div(meanLight).smoothstep(0, 0.2);
      const unchanged = onScreen.and(front.sub(frontBefore).abs().greaterThan(depthThreshold).not());
      const loose = old.clamp(lowest.div(LEEWAY), highest.mul(LEEWAY));
      const kept = mix(clipped, loose, unchanged.select(thin, float(0)));

      const share = covered.select(weights.mul(kernel.x.mul(kernel.y)), float(0)).mul(currentFrameWeight).toVar();
      share.assign(known.select(share.add(motion).saturate(), float(1)));
      return flickerReduction(now, kept, share);
    })();
  }
}
