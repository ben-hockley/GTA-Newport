/**
 * Eyes that adjust. The sky sets the exposure for each hour; this moves it a little further for what the camera
 * looks at, so a dark alley opens up and a pale sky does not glare.
 */
import { context, exp2, float, Fn, log2, Loop, luminance, max, mix, passTexture, texture, uniform, vec2, vec4 } from 'three/tsl';
import { HalfFloatType, NearestFilter, Node, NodeMaterial, type NodeBuilder, type NodeFrame, NodeUpdateType, QuadMesh, RendererUtils, RenderTarget, type TextureNode } from 'three/webgpu';
import { sharedContext } from './screen-pass.ts';

const COLUMNS = 20;
const ROWS = 12;
/** Share of the difference that is made up for. All of it would make night look like day. */
const STRENGTH = 0.5;
/** Furthest it goes either way, as a power of two. */
const LIMIT = 0.8;
/** Seconds to get two thirds of the way. Eyes are quicker to shut out light than to open up. */
const [SLOW, QUICK] = [1.6, 0.7];

const quad = new QuadMesh(new NodeMaterial());
type State = ReturnType<typeof RendererUtils.resetRendererState>;

const target = (name: string): RenderTarget => {
  const created = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter });
  created.texture.name = name;
  return created;
};

export class AutoExposure extends Node<'float'> {
  static get type(): string {
    return 'AutoExposure';
  }

  /** The renderer's exposure for this frame. */
  readonly exposure = uniform(1);
  /** How bright the picture should be on average, after exposure. */
  readonly goal = uniform(0.18);
  readonly #opening = uniform(1);
  readonly #closing = uniform(1);
  readonly #material = new NodeMaterial();
  readonly #picture: TextureNode;
  #now = target('Exposure A');
  #before = target('Exposure B');
  readonly #history = texture(this.#before.texture);
  readonly #output: TextureNode;
  #state: State | undefined;
  #hurry = 6;

  constructor(picture: TextureNode) {
    super('float');
    this.#picture = picture;
    this.#material.name = 'Exposure';
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    this.#output = passTexture(this as never, this.#now.texture);
    this.updateBeforeType = NodeUpdateType.FRAME;
  }

  /** After a cut, the next frames adjust at once. */
  reset(): void {
    this.#hurry = 6;
  }

  advance(dt: number): void {
    const at = (seconds: number): number => (this.#hurry > 0 ? 1 : 1 - Math.exp(-dt / seconds));
    this.#opening.value = at(SLOW);
    this.#closing.value = at(QUICK);
    if (this.#hurry > 0) this.#hurry--;
  }

  /** What to multiply the picture by, besides the renderer's exposure. */
  getFactor(): Node<'float'> {
    return exp2(this.#output.sample(vec2(0.5)).r);
  }

  override setup(builder: NodeBuilder): Node {
    const measure = Fn(() => {
      const sum = float(0).toVar();
      const weight = float(0).toVar();
      Loop(COLUMNS * ROWS, ({ i }) => {
        const at = vec2(float(i.mod(COLUMNS)).add(0.5).div(COLUMNS), float(i.div(COLUMNS)).add(0.5).div(ROWS)).toVar();
        // The middle and the ground count for more than the sky.
        const share = float(1.2).sub(at.sub(vec2(0.5, 0.6)).length()).toVar();
        sum.addAssign(log2(max(luminance(this.#picture.sample(at).level(float(0)).rgb).mul(this.exposure), 0.0005)).mul(share));
        weight.addAssign(share);
      });
      const wanted = log2(this.goal).sub(sum.div(weight)).mul(STRENGTH).clamp(-LIMIT, LIMIT).toVar();
      const before = this.#history.sample(vec2(0.5)).r.toVar();
      const speed = wanted.greaterThan(before).select(this.#opening, this.#closing);
      return vec4(mix(before, wanted, speed), 0, 0, 1);
    });
    this.#material.contextNode = context(sharedContext(builder));
    this.#material.fragmentNode = measure();
    this.#material.needsUpdate = true;
    return this.#output;
  }

  override updateBefore({ renderer }: NodeFrame): undefined {
    if (!renderer) return;
    [this.#now, this.#before] = [this.#before, this.#now];
    this.#history.value = this.#before.texture;
    this.#output.value = this.#now.texture;
    this.#state = RendererUtils.resetRendererState(renderer, this.#state as State);
    renderer.setRenderTarget(this.#now);
    quad.material = this.#material;
    quad.name = 'Exposure';
    quad.render(renderer);
    RendererUtils.restoreRendererState(renderer, this.#state);
  }

  override dispose(): void {
    this.#now.dispose();
    this.#before.dispose();
    this.#material.dispose();
    super.dispose();
  }
}
