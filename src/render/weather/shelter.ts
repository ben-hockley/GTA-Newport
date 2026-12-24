/**
 * Takes the picture of `roofs` in `src/engine/rain.ts`. Rain below a roof or a bridge is not drawn, and splashes land
 * on whatever is on top. An object with `userData.leaky` set, such as leaves, lets the rain through.
 */
import { vec4 } from 'three/tsl';
import { Color, DoubleSide, type Material, Mesh, NodeMaterial, type Object3D, OrthographicCamera, RendererUtils, RenderTarget, type Scene, Vector3, type WebGPURenderer } from 'three/webgpu';
import { roofs } from '../../engine/rain.ts';

const PIXEL = roofs.side / roofs.pixels;
/** Metres above the eye that it can see. The rest of `roofs.range` is below. */
const ABOVE = 140;
/** Metres the middle may be off before the picture is taken again. */
const SLACK = 6;
/** Seconds after which it is taken again anyway, for cars that have moved. */
const STALE = 1.5;

const black = new Color(0, 0, 0);
type State = ReturnType<typeof RendererUtils.resetRendererState>;
/** three's types leave out the scene. */
const utils = RendererUtils as unknown as {
  resetRendererAndSceneState(renderer: WebGPURenderer, scene: Scene, state?: State): State;
  restoreRendererAndSceneState(renderer: WebGPURenderer, scene: Scene, state: State): void;
};

/** Paint and stains lie on another surface, so drawing them would change nothing. */
const isLayer = (object: Object3D): boolean =>
  object instanceof Mesh && [object.material as Material | Material[]].flat().every(({ polygonOffset, transparent }) => polygonOffset && transparent);

export class Shelter {
  readonly #camera = new OrthographicCamera(-roofs.side / 2, roofs.side / 2, roofs.side / 2, -roofs.side / 2, 0, roofs.range);
  readonly #target = new RenderTarget(roofs.pixels, roofs.pixels, { count: 0, depthTexture: roofs.depth });
  /** Only the depth counts, so this has no colour to work out. Materials that place their own vertices still do. */
  readonly #material = new NodeMaterial();
  readonly #taken = new Vector3(Infinity, 0, 0);
  readonly #skipped: Object3D[] = [];
  #searched = false;
  #age = Infinity;
  #state: State | undefined;

  constructor() {
    this.#material.name = 'Shelter';
    this.#material.side = DoubleSide;
    this.#material.fragmentNode = vec4(0);
    // North at the top.
    this.#camera.up.set(0, 0, -1);
  }

  /** The next `update` takes a new picture, because something has been built or taken away. */
  refresh(): void {
    this.#age = Infinity;
    this.#searched = false;
  }

  /** Takes a new picture if this one is old or in the wrong place. `eye` is the middle of what is needed. */
  update(renderer: WebGPURenderer, scene: Scene, eye: Readonly<Vector3>, dt: number): void {
    this.#age += dt;
    const taken = this.#taken;
    if (this.#age < STALE && Math.abs(eye.x - taken.x) < SLACK && Math.abs(eye.z - taken.z) < SLACK && Math.abs(eye.y - taken.y) < ABOVE / 4) return;
    this.#age = 0;
    if (!this.#searched) this.#search(scene);
    // Whole pixels, so that roof edges do not creep when the camera moves.
    const x = Math.round(eye.x / PIXEL) * PIXEL;
    const z = Math.round(eye.z / PIXEL) * PIXEL;
    taken.set(x, eye.y, z);
    roofs.corner.value.set(x - roofs.side / 2, z - roofs.side / 2);
    roofs.top.value = eye.y + ABOVE;
    const camera = this.#camera;
    camera.position.set(x, roofs.top.value, z);
    camera.lookAt(x, eye.y, z);
    camera.updateMatrixWorld();

    this.#state = utils.resetRendererAndSceneState(renderer, scene, this.#state);
    scene.overrideMaterial = this.#material;
    renderer.setClearColor(black, 0);
    renderer.setRenderTarget(this.#target);
    // Layers and not `visible`, which belongs to whoever made the object.
    for (const object of this.#skipped) object.layers.disable(0);
    renderer.render(scene, camera);
    for (const object of this.#skipped) object.layers.enable(0);
    utils.restoreRendererAndSceneState(renderer, scene, this.#state);
  }

  #search(scene: Scene): void {
    this.#searched = true;
    this.#skipped.length = 0;
    scene.traverse((object) => {
      if (object.userData.leaky === true || isLayer(object)) this.#skipped.push(object);
    });
  }

  dispose(): void {
    this.#target.dispose();
    this.#material.dispose();
  }
}
