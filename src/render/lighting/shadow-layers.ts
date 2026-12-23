/**
 * Shadow maps of one size kept as the layers of a single texture. A material may read at most 16 textures, and
 * one for each shadow map would leave too few for the materials themselves.
 */
import { DepthTexture, LessEqualCompare, type Light, type LightShadow, LinearFilter, type NodeFrame, RenderTarget, ShadowNode, UnsignedIntType } from 'three/webgpu';

interface Maps {
  shadowMap: RenderTarget;
  depthTexture: DepthTexture;
}

/** What three's class has and its types leave out. */
interface Inside {
  depthLayer: number;
  shadow: LightShadow;
  light: Light;
}

export class ShadowLayers {
  readonly size: number;
  readonly count: number;
  #maps: Maps | undefined;

  constructor(size: number, count: number) {
    this.size = size;
    this.count = count;
  }

  /** Made when first needed, so that a preset without shadows costs no memory. */
  get maps(): Maps {
    if (this.#maps) return this.#maps;
    const { size, count } = this;
    const depthTexture = new DepthTexture(size, size, UnsignedIntType, undefined, undefined, undefined, undefined, undefined, undefined, undefined, count);
    depthTexture.name = 'Shadows';
    depthTexture.compareFunction = LessEqualCompare;
    depthTexture.minFilter = depthTexture.magFilter = LinearFilter;
    const shadowMap = new RenderTarget(size, size, { count: 0, depth: count, useArrayDepthTexture: true });
    shadowMap.depthTexture = depthTexture;
    this.#maps = { shadowMap, depthTexture };
    return this.#maps;
  }

  /** The node that draws and reads one layer, for `light.shadow.shadowNode`. */
  node(light: Light, shadow: LightShadow, layer: number): ShadowNode {
    return new LayerShadowNode(this, light, shadow, layer);
  }

  dispose(): void {
    this.#maps?.shadowMap.dispose();
    this.#maps?.depthTexture.dispose();
    this.#maps = undefined;
  }
}

class LayerShadowNode extends ShadowNode {
  static get type(): string {
    return 'LayerShadowNode';
  }

  readonly #layers: ShadowLayers;
  readonly #layer: number;

  constructor(layers: ShadowLayers, light: Light, shadow: LightShadow, layer: number) {
    super(light, shadow);
    this.#layers = layers;
    this.#layer = layer;
    (this as unknown as Inside).depthLayer = layer;
  }

  setupRenderTarget(): Maps {
    return this.#layers.maps;
  }

  renderShadow({ renderer, scene }: NodeFrame): void {
    const { shadow, light } = this as unknown as Inside;
    if (!renderer || !scene) return;
    shadow.updateMatrices(light);
    renderer.setRenderTarget(this.#layers.maps.shadowMap, this.#layer);
    renderer.render(scene, shadow.camera);
  }
}
