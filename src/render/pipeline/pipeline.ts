/**
 * Everything between the scene and the screen. In order:
 *
 * 1. The scene at the internal size, with normals, movement and what the next steps need to know.
 * 2. Ambient occlusion and wet reflections at half that size, then contact shadows.
 * 3. One step that puts them together and adds low mist.
 * 4. Upscaling to the output size over several frames.
 * 5. Motion blur and depth of field, if switched on.
 * 6. Rain (`air.ts`), bloom and automatic exposure, then tone mapping and the sky's colour grade.
 * 7. Sharpening and grain.
 */
import type BloomNode from 'three/addons/tsl/display/BloomNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { sss } from 'three/addons/tsl/display/SSSNode.js';
import { distance, exp, float, int, mix, mrt, normalize, normalView, output, packNormalToRGB, pass, renderOutput, roughness, sample, uniform, unpackRGBToNormal, uv, vec2, vec3, vec4, getViewPosition } from 'three/tsl';
import { BlendMode, CustomBlending, type DirectionalLight, MaterialBlending, type Node, type Object3D, OneFactor, type PerspectiveCamera, RenderPipeline, type Scene, type TextureNode, UnsignedByteType, type UniformNode, Vector3, type WebGPURenderer } from 'three/webgpu';
import { directLight } from '../lighting/bounce.ts';
import { skyUniforms } from '../sky/shader.ts';
import { AirPass } from './air.ts';
import { AutoExposure } from './exposure.ts';
import { finish, sharpenAndGrain } from './finish.ts';
import { mistTowards } from './height-fog.ts';
import type { Quality } from './quality.ts';
import { reflectionNoise, smearReflections, wetReflections } from './reflections.ts';
import { ScreenPass } from './screen-pass.ts';
import { Unseen } from './unseen.ts';
import { Upscaler } from './upscaler.ts';
import { sceneVelocity } from './velocity.ts';
import { createView, updateView, type View } from './view.ts';

/* eslint-disable @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code */

export interface PipelineParts {
  readonly renderer: WebGPURenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Sun or moon. */
  readonly light: DirectionalLight;
  readonly wetness: UniformNode<'float'>;
}

/** Bloom starts where the picture would be this much brighter than white. */
const BLOOM_FROM = 1.15;
/**
 * Nothing in the scene counts as brighter than this. The sun's disc and beacons stay below it. One pixel that is
 * thousands of times brighter than white would come out of the upscaler larger, and bloom would cover the view with it.
 */
const BRIGHTEST = 64;
/** Further than this between two frames is a cut and not a movement, in metres. */
const CUT = 12;

export class Pipeline {
  /** For `depthOfField`: metres to what is sharp, and how far around it things stay so. */
  readonly focus = { distance: uniform(12), range: uniform(30) };
  readonly #parts: PipelineParts;
  readonly #pipeline: RenderPipeline;
  readonly #view: View;
  readonly #exposure: AutoExposure;
  readonly #bloom: BloomNode | undefined;
  readonly #upscaler: Upscaler | undefined;
  readonly #setScale: (scale: number) => void;
  readonly #compile: () => Promise<void>;
  readonly #unseen = new Unseen();
  readonly #used: { dispose(): void }[] = [];
  readonly #lastPosition = new Vector3(Infinity);
  #lastExposure = 0;
  #frame = 0;

  constructor(parts: PipelineParts, quality: Quality, scale: number) {
    const { renderer, scene, camera, light, wetness } = parts;
    this.#parts = parts;
    const view = (this.#view = createView(camera));
    let current = scale;
    const keep = <T extends { dispose(): void }>(made: T): T => {
      this.#used.push(made);
      return made;
    };

    const scenePass = keep(pass(scene, camera, { samples: 0 }));
    this.#compile = () => scenePass.compileAsync(renderer);
    scenePass.setResolutionScale(scale);
    scenePass.getTexture('normal').type = UnsignedByteType;
    // Roughness and the share of direct light travel along with the movement, which needs only two of its four numbers.
    // Normals of nothing at all, as smoke has them, leave those of the street behind it. The other outputs do not blend.
    const over = new BlendMode(CustomBlending);
    over.blendSrc = OneFactor;
    scenePass.setMRT(mrt({ output, normal: vec4(packNormalToRGB(normalView), 1), velocity: vec4(sceneVelocity, roughness, directLight) })
      .setBlendMode('output', new BlendMode(MaterialBlending)).setBlendMode('normal', over));
    const beauty = scenePass.getTextureNode();
    const depth = scenePass.getTextureNode('depth');
    const normals = scenePass.getTextureNode('normal');
    const extras = scenePass.getTextureNode('velocity');
    const normalAt = (at: Node<'vec2'>): Node<'vec3'> => unpackRGBToNormal(normals.sample(at).rgb).normalize();

    const occlusion = quality.occlusion > 0 ? keep(ao(depth, sample((at) => normalAt(at)), camera)) : undefined;
    if (occlusion) {
      occlusion.radius.value = 0.9;
      occlusion.thickness.value = 1.2;
      occlusion.samples.value = quality.occlusion;
      occlusion.useTemporalFiltering = quality.upscaling;
    }
    const reflections = quality.reflections > 0
      ? keep(new ScreenPass('Wet reflections', wetReflections({ picture: beauty, depth, normalAt, roughnessAt: (at) => extras.sample(at).z, view, steps: quality.reflections }, wetness), {
        scale: () => current / 2,
        active: () => wetness.value > 0.02,
      }))
      : undefined;
    const contact = quality.contactShadows ? keep(sss(depth, camera, light)) : undefined;
    if (contact) {
      contact.maxDistance.value = 0.45;
      contact.thickness.value = 0.12;
      contact.useTemporalFiltering = quality.upscaling;
    }
    this.#setScale = (next) => {
      current = next;
      scenePass.setResolutionScale(next);
      if (occlusion) occlusion.resolutionScale = next / 2;
      if (contact) contact.resolutionScale = next;
    };
    this.#setScale(scale);

    const composed = keep(new ScreenPass('Compose', this.#compose({ beauty, depth, extras, occlusion: occlusion?.getTextureNode(), contact: contact?.getTextureNode(), reflections: reflections?.getTextureNode() }), { scale: () => current }));
    let picture: TextureNode = composed.getTextureNode();
    if (quality.upscaling) {
      const upscaler = (this.#upscaler = keep(new Upscaler(picture, depth, extras, camera)));
      picture = upscaler.getTextureNode();
    }
    const full = { scale: () => 1 };
    if (quality.motionBlur) {
      // Half of a frame's movement, like a film camera's shutter.
      const movement = extras.sample(uv()).xy.mul(vec2(0.5, -0.5)).mul(0.5).clamp(-0.03, 0.03);
      picture = keep(new ScreenPass('Motion blur', motionBlur(picture, movement, int(9)), full)).getTextureNode();
    }
    if (quality.depthOfField) {
      const blurred = keep(dof(picture, scenePass.getViewZNode(), this.focus.distance, this.focus.range, 2));
      picture = keep(new ScreenPass('Depth of field', blurred, full)).getTextureNode();
    }

    const exposure = (this.#exposure = keep(new AutoExposure(picture)));
    const drops = keep(new AirPass(depth, view, camera)).getTextureNode().sample(uv());
    let shown: Node<'vec3'> = picture.rgb.mul(drops.a.oneMinus()).add(drops.rgb);
    if (quality.bloom) {
      const glow = keep(bloom(picture, 0.07, 0.55, 1));
      glow.smoothWidth.value = 0.6;
      this.#bloom = glow;
      shown = shown.add((glow as unknown as Node<'vec4'>).rgb);
    }
    // `renderOutput` applies exposure, AgX and the sky's grade: see `sky/grade.ts`.
    const graded = keep(new ScreenPass('Grade', renderOutput(vec4(shown.mul(exposure.getFactor()), 1)), full));
    this.#pipeline = new RenderPipeline(renderer, sharpenAndGrain(graded.getTextureNode()));
    this.#pipeline.outputColorTransform = false;
  }

  /** Internal height divided by output height. Cheap to change. */
  set scale(scale: number) {
    this.#setScale(scale);
  }

  /**
   * Compiles the shaders of everything in the scene in the background, in view or not, and of what is still hidden.
   * Without it the game stops for a moment when something new comes into view.
   */
  async prepare(): Promise<void> {
    const culled: Object3D[] = [];
    this.#parts.scene.traverse((object) => {
      if (!object.frustumCulled) return;
      object.frustumCulled = false;
      culled.push(object);
    });
    // three lists what to compile before it first waits, so culling is back on before the next frame.
    const compiled = this.#unseen.show(this.#parts.scene, this.#compile);
    for (const object of culled) object.frustumCulled = true;
    await compiled;
  }

  /** `dt` is in real seconds. `darkness` is the sky's. */
  render(dt: number, darkness: number): void {
    const { renderer, camera } = this.#parts;
    const { toneMappingExposure } = renderer;
    updateView(this.#view, camera, toneMappingExposure);
    this.#frame = (this.#frame + 1) % 64;
    reflectionNoise.value = this.#frame;
    finish.seed.value = this.#frame;
    if (this.#bloom) {
      this.#bloom.threshold.value = BLOOM_FROM / toneMappingExposure;
      this.#bloom.smoothWidth.value = 1.5 / toneMappingExposure;
    }

    // After a cut or a jump in time the old picture says nothing about the new one.
    const jumped = this.#lastPosition.distanceTo(this.#view.position.value) > CUT
      || Math.abs(Math.log2(toneMappingExposure / this.#lastExposure)) > 0.3;
    this.#lastPosition.copy(this.#view.position.value);
    this.#lastExposure = toneMappingExposure;
    if (jumped) {
      this.#exposure.reset();
      this.#upscaler?.forget();
    }
    this.#exposure.exposure.value = toneMappingExposure;
    this.#exposure.goal.value = 0.15 * (1 - darkness) + 0.05 * darkness;
    this.#exposure.advance(dt);
    this.#pipeline.render();
  }

  dispose(): void {
    for (const used of this.#used.toReversed()) used.dispose();
    this.#pipeline.dispose();
  }

  #compose({ beauty, depth, extras, occlusion, contact, reflections }: Record<'beauty' | 'depth' | 'extras', TextureNode> & Partial<Record<'occlusion' | 'contact' | 'reflections', TextureNode | undefined>>): Node<'vec4'> {
    const view = this.#view;
    const at = uv();
    const raw = depth.sample(at).r.toVar();
    const isSky = raw.greaterThanEqual(1);
    const inView = getViewPosition(at, raw, view.projectionInverse).toVar();
    const away = distance(inView, vec3(0)).toVar();
    const direct = extras.sample(at).w;
    let colour: Node<'vec3'> = beauty.sample(at).rgb.min(BRIGHTEST).toVar();
    const glow = colour.r.max(colour.g).max(colour.b);
    // How much of the colour is the thing itself and not the haze in front of it.
    const clear = exp(away.mul(skyUniforms.haze).pow(2).negate());

    if (occlusion) {
      // Light that comes straight from the sun or a lamp is not blocked by a nearby corner.
      const blocked = occlusion.sample(at).r.oneMinus().mul(direct.div(glow.max(0.0001)).clamp(0, 1).mul(0.85).oneMinus()).mul(clear).mul(1.15).clamp(0, 1);
      colour = colour.mul(isSky.select(float(1), blocked.oneMinus()));
    }
    if (contact) {
      const lost = contact.sample(at).r.oneMinus().mul(direct.div(glow.max(0.0001)).clamp(0, 1)).mul(clear);
      colour = colour.mul(isSky.select(float(1), lost.oneMinus()));
    }
    if (reflections) {
      colour = colour.add(smearReflections(reflections, at)).max(colour.mul(0.3));
    }
    const direction = normalize(view.world.mul(vec4(normalize(inView), 0)).xyz).toVar();
    const { colour: fog, share } = mistTowards(view.position, direction, isSky.select(float(9000), away));
    return vec4(mix(colour, fog, share), 1);
  }
}
