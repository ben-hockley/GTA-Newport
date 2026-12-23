/** Everything between the scene and the screen, as switched on in the options. */
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';
import { mrt, normalView, output, packNormalToRGB, pass, rtt, sample, unpackRGBToNormal, vec4, velocity } from 'three/tsl';
import {
  type DirectionalLight,
  type Node,
  type PerspectiveCamera,
  RenderPipeline,
  type Scene,
  type TextureNode,
  UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';
import type { Options } from './options.ts';

export const OUTPUT = { width: 1920, height: 1080 };
/** Shadows end here, in metres. */
const SHADOW_DISTANCE = 220;

/* eslint-disable @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code */
export function createPipeline(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  options: Options,
): RenderPipeline {
  const scale = Number(options.resolution) / OUTPUT.height;
  const temporal = options.taau === 'on';
  const scenePass = pass(scene, camera, { samples: 0 });
  scenePass.setResolutionScale(scale);

  const targets: Record<string, Node> = { output };
  if (options.ao === 'on') {
    targets.normal = packNormalToRGB(normalView);
    scenePass.getTexture('normal').type = UnsignedByteType;
  }
  if (temporal) targets.velocity = velocity;
  scenePass.setMRT(mrt(targets));

  let picture: TextureNode = scenePass.getTextureNode();
  const depth = scenePass.getTextureNode('depth');
  if (options.ao === 'on') {
    const normals = scenePass.getTextureNode('normal');
    const occlusion = ao(depth, sample((at) => unpackRGBToNormal(normals.sample(at).rgb)), camera);
    // Half the size of the picture before upscaling.
    occlusion.resolutionScale = scale / 2;
    occlusion.radius.value = 0.7;
    occlusion.samples.value = 12;
    occlusion.useTemporalFiltering = temporal;
    // The game should darken only indirect light. This costs about the same and is simpler.
    // Not the alpha: the canvas would divide by it again, and the shading would vanish.
    const shaded = vec4(picture.rgb.mul(occlusion.getTextureNode().r), 1);
    picture = rtt(shaded, null, null, { resolutionScale: scale });
  }
  if (temporal) {
    picture = taau(picture, depth, scenePass.getTextureNode('velocity'), camera).getTextureNode();
  }
  const finished = options.bloom === 'on' ? picture.add(bloom(picture, 0.06, 0.4, 1)) : picture;
  return new RenderPipeline(renderer, finished);
}

/** Returns what to call before every frame. */
export function addShadows(light: DirectionalLight, options: Options): () => void {
  const cascades = Number(options.cascades);
  if (cascades === 0) return () => undefined;
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.near = 1;
  light.shadow.camera.far = 700;
  light.shadow.bias = -0.0003;
  light.shadow.normalBias = 0.06;
  const csm = new CSMShadowNode(light, { cascades, maxFar: SHADOW_DISTANCE, lightMargin: 200 });
  light.shadow.shadowNode = csm;
  if (options.refresh === 'every') return () => undefined;
  let frame = 0;
  return () => {
    frame++;
    csm.lights.forEach(({ shadow }, i) => {
      if (!shadow || i === 0) return;
      shadow.autoUpdate = false;
      // Every 2nd, 4th and 8th frame, never two of them in the same one.
      if (frame % 2 ** i === 2 ** (i - 1)) shadow.needsUpdate = true;
    });
  };
}
