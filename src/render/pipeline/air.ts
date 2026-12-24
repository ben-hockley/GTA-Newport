/**
 * Rain and other small, fast things in the air. They are drawn after upscaling, over the finished scene, because the
 * upscaler takes anything that is somewhere else in every frame for noise and wipes it out.
 *
 * Register what to draw with `air.add`. Each new pipeline then asks for the meshes once.
 */
import { float, passTexture, perspectiveDepthToViewZ, screenUV, smoothstep } from 'three/tsl';
import { Color, HalfFloatType, type Mesh, Node, type NodeFrame, NodeUpdateType, type PerspectiveCamera, RendererUtils, RenderTarget, Scene, type TextureNode, Vector2 } from 'three/webgpu';
import type { View } from './view.ts';

export interface AirInput {
  /**
   * 0 where the scene hides something `away` metres in front of the camera plane, to 1 where it is `soft` metres or more
   * in front of the scene. For the fragment shader.
   */
  readonly clear: (away: Node<'float'>, soft: number) => Node<'float'>;
  /** Pixels of the picture this is drawn into. */
  readonly size: Vector2;
}

export interface AirSource {
  /** Meshes whose colour is premultiplied by their alpha. The pipeline that asked for them disposes of them. */
  readonly create: (input: AirInput) => Mesh[];
  /** Whether there is anything to see now. */
  readonly active: () => boolean;
}

const sources: AirSource[] = [];

export const air = {
  /** Call it before the first frame. Returns a function that removes the source from pipelines made later. */
  add(source: AirSource): () => void {
    sources.push(source);
    return () => {
      const at = sources.indexOf(source);
      if (at >= 0) sources.splice(at, 1);
    };
  },
};

/** Lines of pixels at most. Falling rain is a blur, so larger screens lose nothing. Fewer lines make the drops look fat. */
const LINES = 1080;

const nothing = new Color(0, 0, 0);
type State = ReturnType<typeof RendererUtils.resetRendererState>;

export class AirPass extends Node<'vec4'> {
  static get type(): string {
    return 'AirPass';
  }

  readonly #target = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
  readonly #scene = new Scene();
  readonly #camera: PerspectiveCamera;
  readonly #size = new Vector2(1, 1);
  readonly #parts: { readonly source: AirSource; readonly meshes: readonly Mesh[] }[];
  readonly #output: TextureNode;
  #state: State | undefined;
  /** The first frames draw everything, however little there is, so that the first rain does not wait for shaders. */
  #warm = 2;
  #blank = false;

  constructor(depth: TextureNode, view: View, camera: PerspectiveCamera) {
    super('vec4');
    this.#camera = camera;
    this.#target.texture.name = 'Air';
    const input: AirInput = {
      size: this.#size,
      clear: (away, soft) => {
        const behind = perspectiveDepthToViewZ(depth.sample(screenUV).level(float(0)).r, view.near, view.far).negate();
        return smoothstep(0, soft, behind.sub(away));
      },
    };
    this.#parts = sources.map((source) => ({ source, meshes: source.create(input) }));
    for (const { meshes } of this.#parts) if (meshes.length > 0) this.#scene.add(...meshes);
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    this.#output = passTexture(this as never, this.#target.texture);
    this.updateBeforeType = NodeUpdateType.FRAME;
  }

  /** Colour that is already multiplied by the alpha beside it. */
  getTextureNode(): TextureNode {
    return this.#output;
  }

  override setup(): Node {
    return this.#output;
  }

  override updateBefore({ renderer }: NodeFrame): undefined {
    if (!renderer) return;
    let active = false;
    for (const { source, meshes } of this.#parts) {
      const shown = this.#warm > 0 || source.active();
      active ||= shown;
      for (const mesh of meshes) mesh.visible = shown;
    }
    renderer.getDrawingBufferSize(this.#size);
    this.#size.multiplyScalar(Math.min(1, LINES / this.#size.y)).round();
    const { width, height } = this.#target;
    const resized = width !== this.#size.x || height !== this.#size.y;
    if (!active && this.#blank && !resized) return;
    this.#blank = !active;
    if (this.#warm > 0) this.#warm--;
    this.#target.setSize(this.#size.x, this.#size.y);
    this.#state = RendererUtils.resetRendererState(renderer, this.#state as State);
    renderer.setRenderTarget(this.#target);
    renderer.setClearColor(nothing, 0);
    if (active) renderer.render(this.#scene, this.#camera);
    else renderer.clear();
    RendererUtils.restoreRendererState(renderer, this.#state);
  }

  override dispose(): void {
    for (const { meshes } of this.#parts) {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        for (const material of [mesh.material].flat()) material.dispose();
      }
    }
    this.#target.dispose();
    super.dispose();
  }
}
