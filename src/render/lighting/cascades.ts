/**
 * Shadows of the sun and moon in several maps, each covering more ground than the last.
 *
 * The first map is drawn every frame and the others take turns, which saves two fifths of the draw calls. A map
 * that is a few frames old still fits, because three keeps the matrix it was drawn with. What can go wrong is
 * that the camera turns away from the area it covers, so a big move redraws it early.
 */
import { CSMShadowNode, type CSMShadowNodeData } from 'three/addons/csm/CSMShadowNode.js';
import { type DirectionalLight, type Light, type Node, type NodeBuilder, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { Quality } from '../pipeline/quality.ts';
import { ShadowLayers } from './shadow-layers.ts';

/** Below this the light is too weak for anyone to see its shadows. */
const FAINT = 0.0004;
/** Share of a map's width that the view may move by before it is redrawn out of turn. */
const SLACK = 0.07;

/** Whether it is this map's turn: every frame, every 2nd, every 4th. Never two of the slow ones at once. */
export function takesTurn(cascade: number, frame: number): boolean {
  return cascade === 0 || frame % 2 ** cascade === 2 ** (cascade - 1);
}

/** three's cascades, with their maps in one texture. */
class LayeredCascades extends CSMShadowNode {
  readonly #layers: ShadowLayers;

  constructor(light: DirectionalLight, layers: ShadowLayers, options: CSMShadowNodeData) {
    super(light, { ...options, cascades: layers.count });
    this.#layers = layers;
  }

  _init(builder: NodeBuilder): void {
    const inside = CSMShadowNode.prototype as unknown as { _init(builder: NodeBuilder): void };
    inside._init.call(this, builder);
    const nodes = (this as unknown as { _shadowNodes: Node[] })._shadowNodes;
    this.lights.forEach((light, i) => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
      if (light.shadow) nodes[i] = this.#layers.node(light as unknown as Light, light.shadow, i);
    });
  }
}

export class Cascades {
  readonly #light: DirectionalLight;
  readonly #node: CSMShadowNode;
  readonly #layers: ShadowLayers;
  readonly #reach: number;
  readonly #seen: { readonly position: Vector3; readonly forward: Vector3 }[] = [];
  readonly #forward = new Vector3();
  #frame = 0;
  #lens = '';

  constructor(light: DirectionalLight, { cascades, shadowSize, shadowReach }: Quality) {
    this.#light = light;
    this.#reach = shadowReach;
    light.castShadow = true;
    const { shadow } = light;
    shadow.mapSize.set(shadowSize, shadowSize);
    shadow.camera.near = 1;
    shadow.camera.far = 700;
    shadow.bias = -0.00025;
    shadow.normalBias = 0.05;
    this.#layers = new ShadowLayers(shadowSize, cascades);
    this.#node = new LayeredCascades(light, this.#layers, { maxFar: shadowReach, lightMargin: 250 });
    this.#node.fade = true;
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    shadow.shadowNode = this.#node;
    for (let i = 0; i < cascades; i++) this.#seen.push({ position: new Vector3(Infinity), forward: new Vector3() });
  }

  /** Call once per frame, after the camera has moved. */
  update(camera: PerspectiveCamera): void {
    // Its maps exist only once something with shadows has been drawn.
    if (this.#node.lights.length === 0) return;
    this.#frame++;
    const lens = `${String(camera.fov)} ${camera.aspect.toFixed(4)} ${String(camera.near)}`;
    if (lens !== this.#lens) {
      this.#lens = lens;
      this.#node.updateFrustums();
      for (const { position } of this.#seen) position.x = Infinity;
    }
    const { color, intensity } = this.#light;
    const lit = Math.max(color.r, color.g, color.b) * intensity > FAINT;
    camera.getWorldDirection(this.#forward);
    this.#node.lights.forEach(({ shadow }, i) => {
      const seen = this.#seen[i];
      if (!shadow || !seen) return;
      shadow.autoUpdate = false;
      if (!lit || !(takesTurn(i, this.#frame) || this.#moved(camera, i))) return;
      shadow.needsUpdate = true;
      seen.position.copy(camera.position);
      seen.forward.copy(this.#forward);
    });
  }

  #moved(camera: PerspectiveCamera, i: number): boolean {
    const seen = this.#seen[i];
    const box = this.#node.lights[i]?.shadow?.camera as { left: number; right: number } | undefined;
    if (!seen || !box) return false;
    const far = (this.#node.breaks[i] ?? 1) * this.#reach;
    const move = seen.position.distanceTo(camera.position) + seen.forward.distanceTo(this.#forward) * far;
    return !(move < (box.right - box.left) * SLACK);
  }

  dispose(): void {
    const light = this.#light;
    light.castShadow = false;
    // Makes three let go of the shadow in every material that has it.
    light.dispose();
    light.shadow.shadowNode = null;
    this.#layers.dispose();
  }
}
