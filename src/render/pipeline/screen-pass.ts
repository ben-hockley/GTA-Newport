/** One step of the picture that covers the whole screen and can be skipped while it has nothing to do. */
import { context, passTexture } from 'three/tsl';
import { Color, HalfFloatType, Node, NodeMaterial, type NodeBuilder, type NodeFrame, NodeUpdateType, QuadMesh, RendererUtils, RenderTarget, type TextureDataType, type TextureNode, Vector2 } from 'three/webgpu';

interface Options {
  /** Size, as a share of the output's. A function, because the player can change it. */
  readonly scale: () => number;
  readonly type?: TextureDataType;
  /** While this gives false, the pass stays black and costs nothing. */
  readonly active?: () => boolean;
}

const size = new Vector2();
const quad = new QuadMesh(new NodeMaterial());
const black = new Color(0, 0, 0);
type State = ReturnType<typeof RendererUtils.resetRendererState>;

/** Rounded as `PassNode` does, because upscaling needs both to have the same size. */
const pixels = (output: number, scale: number): number => Math.max(1, Math.floor(output * scale));

/** Tells the materials of a step that the picture it belongs to is not finished. The types lack this function. */
export function sharedContext(builder: NodeBuilder): object {
  return (builder as unknown as { getSharedContext(): object }).getSharedContext();
}

export class ScreenPass extends Node<'vec4'> {
  static get type(): string {
    return 'ScreenPass';
  }

  /** `TAAUNode` looks here for the size of its input. */
  readonly renderTarget: RenderTarget;
  readonly #material = new NodeMaterial();
  readonly #picture: Node;
  readonly #options: Options;
  readonly #output: TextureNode;
  #state: State | undefined;
  #blank = false;
  #built = false;

  constructor(name: string, picture: Node, options: Options) {
    super('vec4');
    this.name = name;
    this.#picture = picture;
    this.#options = options;
    this.#material.name = name;
    this.renderTarget = new RenderTarget(1, 1, { depthBuffer: false, type: options.type ?? HalfFloatType });
    this.renderTarget.texture.name = name;
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    this.#output = passTexture(this as never, this.renderTarget.texture);
    this.updateBeforeType = NodeUpdateType.FRAME;
  }

  getTextureNode(): TextureNode {
    return this.#output;
  }

  override setup(builder: NodeBuilder): Node {
    this.#material.contextNode = context(sharedContext(builder));
    this.#material.fragmentNode = this.#picture;
    this.#material.needsUpdate = true;
    this.#built = false;
    return this.#output;
  }

  override updateBefore({ renderer }: NodeFrame): undefined {
    if (!renderer) return;
    // Drawn once even with nothing to do, so that its shader is there before it is needed.
    const active = !this.#built || (this.#options.active?.() ?? true);
    this.#built = true;
    renderer.getDrawingBufferSize(size);
    const scale = this.#options.scale();
    const [width, height] = [pixels(size.x, scale), pixels(size.y, scale)];
    const { renderTarget } = this;
    const resized = renderTarget.width !== width || renderTarget.height !== height;
    if (!active && this.#blank && !resized) return;
    this.#blank = !active;
    renderTarget.setSize(width, height);
    this.#state = RendererUtils.resetRendererState(renderer, this.#state as State);
    renderer.setRenderTarget(renderTarget);
    if (active) {
      quad.material = this.#material;
      quad.name = this.name;
      quad.render(renderer);
    } else {
      renderer.setClearColor(black, 0);
      renderer.clear();
    }
    RendererUtils.restoreRendererState(renderer, this.#state);
  }

  override dispose(): void {
    this.renderTarget.dispose();
    this.#material.dispose();
    super.dispose();
  }
}
