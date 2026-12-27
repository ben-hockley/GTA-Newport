/**
 * Puts the baked probes to work: darkens the sky's light in narrow streets and adds the sunlight that walls
 * throw back. It is a light in the scene, so every material gets it without knowing about it.
 */
import { cameraPosition, float, luminance, max, mix, normalWorld, positionWorld, property, reflect, smoothstep, texture3D, uniform, vec2, vec3 } from 'three/tsl';
import { AnalyticLightNode, Color, Data3DTexture, DataUtils, HalfFloatType, Light, LinearFilter, type Node, type NodeBuilder, RGBAFormat, Vector2 } from 'three/webgpu';
import { HEIGHTS, SPACING } from './probe-bake.ts';
import { type ProbeField, WINDOW } from './probe-field.ts';

const LAYERS = HEIGHTS.length;
const STACK = LAYERS * 2 + 1;
const SIDE = WINDOW * SPACING;

/** Share of a pixel's light that came straight from the sun or a lamp with shadows. `pipeline/` reads it. */
export const directLight = property('float', 'directLight');

/** Keeps reflections from blinding the player by day. `Picture` writes to it. Lamps at night are left alone. */
export const glare = {
  /** 1 by day, 0 when the lamps are lit. */
  day: uniform(0),
  /** The same, but only as far as streets are wet and the sky is clear. Grey skies do not blind anyone. */
  wetDay: uniform(0),
  /** Light that ends up nearly white in the picture. */
  white: uniform(1),
};

/**
 * Share of the sky's red, green and blue that wet, level ground mirrors on a clear day. All of it would be as bright as the
 * sky itself, and an equal share would paint the streets blue.
 */
export const WET_SKY = [0.42, 0.3, 0.19] as const;
/** Most sunlight that level ground and everything else mirror, compared with `glare.white`. */
const [GROUND_GLINT, GLINT] = [0.9, 3];

/** What walls and streets do to the colour of light. */
const TINT = new Color(1.1, 0.98, 0.84);

/** The parts of three's lighting that a light may change. */
interface LightingContext {
  ambientOcclusion: Node<'float'>;
  irradiance: Node<'vec3'>;
  reflectedLight: { directDiffuse: Node<'vec3'>; directSpecular: Node<'vec3'> };
  /** `PhysicalLightingModel` works out the share of the sky that a surface mirrors before it comes to the lights. */
  lightingModel: {
    totalScatteringDielectric?: Node<'vec3'> | null;
    /** Lamps and the sun in a coat of lacquer, which three keeps apart from `directSpecular`. Only with `clearcoat`. */
    clearcoatSpecularDirect?: Node<'vec3'> | null;
  };
}

export class Bounce extends Light {
  readonly corner = uniform(new Vector2(0, 0));
  /** 0 as if everything stood in the open, 1 as baked. */
  readonly strength = uniform(0);
  /** Direct sun or moon on a surface that faces it. */
  readonly sun = uniform(new Color(0, 0, 0));
  /**
   * All of the probes. Upwards it holds the sky's layers, then those of the sun, then the height of the ground. One
   * texture, because a material can only read a few.
   */
  readonly map: Data3DTexture;

  constructor() {
    super();
    this.name = 'Bounced light';
    this.map = new Data3DTexture(new Uint16Array(WINDOW * WINDOW * STACK * 4), WINDOW, STACK, WINDOW);
    this.map.format = RGBAFormat;
    this.map.type = HalfFloatType;
    this.map.minFilter = this.map.magFilter = LinearFilter;
    this.map.needsUpdate = true;
  }

  /** Sends the field to the graphics card. */
  load({ corner, sky, sun, ground }: ProbeField): void {
    this.corner.value.set(corner.x, corner.z);
    const into = this.map.image.data as Uint16Array;
    const part = WINDOW * LAYERS * 4;
    for (let row = 0; row < WINDOW; row++) {
      const start = row * WINDOW * STACK * 4;
      for (let i = 0; i < part; i++) {
        into[start + i] = DataUtils.toHalfFloat(sky[row * part + i] ?? 0);
        into[start + part + i] = DataUtils.toHalfFloat(sun[row * part + i] ?? 0);
      }
      for (let i = 0; i < WINDOW; i++) into[start + part * 2 + i * 4] = DataUtils.toHalfFloat(ground[row * WINDOW + i] ?? 0);
    }
    this.map.needsUpdate = true;
  }

  override dispose(): void {
    this.map.dispose();
    super.dispose();
  }
}

class BounceNode extends AnalyticLightNode<Bounce> {
  static get type(): string {
    return 'BounceNode';
  }

  override setup(builder: NodeBuilder): undefined {
    const light = this.light as Bounce;
    const { ambientOcclusion, irradiance, reflectedLight, lightingModel } = builder.context as LightingContext;
    // A low sun on wet ground, paving or the river would otherwise be hundreds of times brighter than white.
    const level = smoothstep(0.85, 0.97, normalWorld.y).toVar();
    const limit = (glint: Node<'vec3'>, most: Node<'float'>): void => {
      glint.divAssign(max(max(glint.r, glint.g), glint.b).div(glare.white.mul(most)).mul(glare.day).add(1));
    };
    limit(reflectedLight.directSpecular, mix(float(GLINT), float(GROUND_GLINT), level));
    // The lacquer on a car is smoother than anything else, so one pixel of its mirrored sun would hold enough light for bloom
    // to cover a bus with it.
    if (lightingModel.clearcoatSpecularDirect) limit(lightingModel.clearcoatSpecularDirect, float(GLINT));

    // Lights are handled in the order they were made, so by now the sun is counted.
    directLight.assign(luminance(reflectedLight.directDiffuse.add(reflectedLight.directSpecular)));

    // A little off the surface, so that a wall reads the street in front of it.
    const at = positionWorld.add(normalWorld.mul(SPACING * 0.3));
    const flat = at.xz.sub(light.corner).div(SIDE).toVar();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    const read = (layer: Node<'float'>): Node<'vec4'> => texture3D(light.map, vec3(flat.x, layer.add(0.5).div(STACK), flat.y)).level(float(0));
    const above = at.y.sub(read(float(LAYERS * 2)).r).toVar();
    const [low, middle, high] = HEIGHTS;
    const layer = smoothstep(low, middle, above).add(smoothstep(middle, high, above));
    const sky = read(layer);
    const sun = read(layer.add(LAYERS));
    const open = float(sky.r).add(sky.gba.dot(normalWorld)).clamp(0.05, 1);
    const back = float(sun.r).add(sun.gba.dot(normalWorld));

    // Fades out towards the edge of the block, high above the roofs and below ground, where nothing is baked.
    const edge = vec2(0.5).sub(flat.sub(0.5).abs());
    const here = smoothstep(0, 0.08, edge.x.min(edge.y))
      .mul(float(1).sub(smoothstep(high, high * 2.2, above)))
      .mul(light.strength)
      .toVar();
    const seen = open.mul(here).add(here.oneMinus()).toVar();
    ambientOcclusion.mulAssign(seen);
    // The sky's light knows nothing of buildings, but wet ground in a street mirrors walls more than sky.
    const mirrored = reflect(positionWorld.sub(cameraPosition).normalize(), normalWorld);
    const inSight = mix(1, float(sky.r).add(sky.gba.dot(mirrored)).clamp(0.2, 1), here);
    lightingModel.totalScatteringDielectric?.mulAssign(mix(vec3(1), vec3(...WET_SKY).mul(inSight), level.mul(glare.wetDay)));
    // three multiplies everything indirect by the occlusion, which is not meant for the light added here.
    irradiance.assign(max(irradiance.add(light.sun.mul(back).mul(here).div(seen)), vec3(0)));
    return undefined;
  }
}

Bounce.registerNode(BounceNode);

export { TINT as BOUNCE_TINT };
