import type { Camera, Scene, WebGPURenderer } from 'three/webgpu';

type Draw = (renderer: WebGPURenderer, scene: Scene, camera: Camera) => void;

const plain: Draw = (renderer, scene, camera) => {
  renderer.render(scene, camera);
};

/**
 * The renderer and how a frame is drawn. The game draws once per frame, after every system's
 * `update`. The rendering pipeline replaces the plain drawing with `setDraw`.
 */
export class Graphics {
  #renderer: WebGPURenderer | undefined;
  #draw = plain;
  /** Called right before and after drawing, for measurements. */
  probe: { begin(): void; end(): void } | undefined;

  /** There is none in unit tests. Everywhere else it is ready before any system's `init`. */
  get renderer(): WebGPURenderer {
    if (!this.#renderer) throw new Error('There is no renderer');
    return this.#renderer;
  }

  set renderer(renderer: WebGPURenderer) {
    this.#renderer = renderer;
  }

  /** Returns a function that goes back to what drew before. */
  setDraw(draw: Draw): () => void {
    const before = this.#draw;
    this.#draw = draw;
    return () => {
      if (this.#draw === draw) this.#draw = before;
    };
  }

  /** Called by the game. Does nothing without a renderer. */
  draw(scene: Scene, camera: Camera): void {
    if (!this.#renderer) return;
    this.probe?.begin();
    this.#draw(this.#renderer, scene, camera);
    this.probe?.end();
  }
}

export const graphics = new Graphics();
