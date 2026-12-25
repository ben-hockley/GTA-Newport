/**
 * The scene as it was drawn a frame ago, at half its size, with how far away everything was. Reflections look things
 * up in it. The picture that is being drawn cannot be read, and stopping halfway to copy it cost most of what the
 * river took: more than 1 ms on the reference laptop.
 */
import { float, Fn, getViewPosition, ivec2, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import {
  DataTexture, DepthTexture, HalfFloatType, Matrix4, Node, NodeMaterial, type NodeFrame, NodeUpdateType, QuadMesh, RendererUtils, RenderTarget,
  type TextureNode, Vector2,
} from 'three/webgpu';
import { levelAt } from './basins.ts';

type State = ReturnType<typeof RendererUtils.resetRendererState>;

/** Further away than anything, and still a number that the texture can hold. */
const NOWHERE = -60000;
const NOTHING = new DataTexture(new Uint8Array(4), 1, 1);
const NO_DEPTH = new DepthTexture(1, 1);

export class LastPicture extends Node<'float'> {
  static get type(): string {
    return 'LastPicture';
  }

  /** From the world to the eye, and from there to the screen, as they were then. */
  readonly view = uniform(new Matrix4());
  readonly projection = uniform(new Matrix4());
  /** 0 until there is a picture. */
  readonly known = uniform(0);
  readonly size = uniform(new Vector2(1, 1));
  readonly #full = uniform(new Vector2(1, 1));
  readonly #world = uniform(new Matrix4());
  readonly #unproject = uniform(new Matrix4());
  /** Colour, and the distance along the view axis in the last number, below 0. */
  readonly #target = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
  readonly #from: TextureNode;
  readonly #depths: TextureNode;
  readonly #output: TextureNode;
  readonly #quad: QuadMesh;
  readonly #material = new NodeMaterial();
  readonly #nextView = new Matrix4();
  readonly #nextProjection = new Matrix4();
  #source: RenderTarget | null = null;
  #shape = 0;
  #state: State | undefined;

  constructor() {
    super('float');
    this.updateBeforeType = NodeUpdateType.FRAME;
    this.#target.texture.name = 'Last picture';
    this.#from = texture(NOTHING);
    this.#depths = texture(NO_DEPTH);
    this.#output = texture(this.#target.texture);
    this.#material.name = 'Last picture';
    this.#material.fragmentNode = Fn(() => {
      // One pixel out of every four, for both: a mean colour would put a rim of sky around everything.
      const pixel = ivec2(uv().mul(this.size).mul(2).sub(0.5)).toVar();
      const place = getViewPosition(vec2(pixel).add(0.5).div(this.#full), this.#depths.load(pixel).r, this.#unproject).toVar();
      const there = this.#world.mul(vec4(place, 1)).toVar();
      const height = there.y.sub(levelAt(there.x, there.z)).abs();
      // The river itself counts as nothing, or it would find itself in its own reflection.
      const river = height.lessThan(place.z.mul(-0.002).add(0.05));
      return vec4(this.#from.load(pixel).rgb, river.select(float(NOWHERE), place.z.max(NOWHERE)));
    })();
    this.#quad = new QuadMesh(this.#material);
    this.#quad.name = 'Last picture';
  }

  /** What was seen at a place on the screen. Neither this nor the next is smoothed, so that the two belong together. */
  colourAt(spot: Node<'vec2'>): Node<'vec3'> {
    return this.#output.load(ivec2(spot.mul(this.size))).rgb;
  }

  /** How far along the view axis it was, below 0. */
  viewZAt(spot: Node<'vec2'>): Node<'float'> {
    return this.#output.load(ivec2(spot.mul(this.size))).a;
  }

  /** As a number it is `known`, which also brings the picture up to date. */
  override setup(): Node {
    return this.known;
  }

  /**
   * Runs while the scene is being drawn, when the first thing that uses this comes up. What it draws goes to the
   * graphics card before the scene does, so the scene's target still holds the frame before.
   */
  override updateBefore({ renderer, camera }: NodeFrame): undefined {
    // While shaders are compiled ahead of time nothing is drawn. The types lack this.
    if (!renderer || !camera || (renderer as unknown as { _precompilationState: unknown })._precompilationState !== null) return;
    const source = renderer.getRenderTarget();
    const size = source ? source.width * 65536 + source.height : 0;
    if (source !== this.#source || size !== this.#shape) {
      this.#source?.removeEventListener('dispose', this.#forget);
      source?.addEventListener('dispose', this.#forget);
      this.#source = source;
      // Nothing has been drawn at a new size yet.
      this.#shape = size;
      this.known.value = 0;
    } else if (source?.depthTexture) {
      this.#take(renderer, source, source.depthTexture);
    }
    this.#nextView.copy(camera.matrixWorldInverse);
    this.#nextProjection.copy(camera.projectionMatrix);
  }

  override dispose(): void {
    this.#forget();
    this.#target.dispose();
    this.#material.dispose();
    super.dispose();
  }

  #take(renderer: NonNullable<NodeFrame['renderer']>, source: RenderTarget, depth: DepthTexture): void {
    const [width, height] = [Math.max(1, source.width >> 1), Math.max(1, source.height >> 1)];
    this.#target.setSize(width, height);
    this.size.value.set(width, height);
    this.#full.value.set(source.width, source.height);
    this.#from.value = source.texture;
    this.#depths.value = depth;
    this.view.value.copy(this.#nextView);
    this.projection.value.copy(this.#nextProjection);
    this.#world.value.copy(this.#nextView).invert();
    this.#unproject.value.copy(this.#nextProjection).invert();
    this.#state = RendererUtils.resetRendererState(renderer, this.#state as State);
    renderer.setRenderTarget(this.#target);
    this.#quad.render(renderer);
    RendererUtils.restoreRendererState(renderer, this.#state);
    this.known.value = 1;
  }

  readonly #forget = (): void => {
    this.#source?.removeEventListener('dispose', this.#forget);
    this.#source = null;
    this.#from.value = NOTHING;
    this.#depths.value = NO_DEPTH;
    this.known.value = 0;
  };
}
