/**
 * The air and the clouds, on a flat map of the sky. Drawing them for every pixel of every frame took 3 ms of the
 * reference laptop's graphics card. A map is drawn in small tiles over many frames instead, while the last
 * finished one is on show.
 */
import {
  HalfFloatType,
  LinearFilter,
  NoBlending,
  type Node,
  NodeMaterial,
  QuadMesh,
  RenderTarget,
  type Texture,
  type WebGPURenderer,
} from 'three/webgpu';
import { MAP_SIZE } from './shader.ts';

const TILES = 8;
const TILE_SIZE = MAP_SIZE / TILES;

function target(name: string): RenderTarget {
  const created = new RenderTarget(MAP_SIZE, MAP_SIZE, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  });
  created.texture.name = name;
  return created;
}

export class SkyMap {
  readonly #renderer: WebGPURenderer;
  readonly #material = new NodeMaterial();
  readonly #quad = new QuadMesh(this.#material);
  #shown = target('Sky map 1');
  #drawn = target('Sky map 2');
  #next = 0;

  /** `sky` gives the colour for a place on the map, which is `uv()`. */
  constructor(renderer: WebGPURenderer, sky: Node) {
    this.#renderer = renderer;
    this.#material.name = 'Sky / Map';
    this.#material.fragmentNode = sky;
    this.#material.blending = NoBlending;
    this.#material.depthTest = false;
    this.#material.depthWrite = false;
  }

  /** The finished map. Another one after `step` or `refresh` has returned true. */
  get texture(): Texture {
    return this.#shown.texture;
  }

  /** True before the first tile of a map: the time to fix where its clouds are. */
  get starting(): boolean {
    return this.#next === 0;
  }

  /** Draws the next tile. Returns true if that finished a map. */
  step(): boolean {
    const { scissor } = this.#drawn;
    scissor.set((this.#next % TILES) * TILE_SIZE, Math.floor(this.#next / TILES) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    this.#draw(true);
    this.#next = (this.#next + 1) % (TILES * TILES);
    if (this.#next > 0) return false;
    this.#swap();
    return true;
  }

  /** Draws a whole map now. */
  refresh(): void {
    this.#next = 0;
    this.#draw(false);
    this.#swap();
  }

  dispose(): void {
    this.#shown.dispose();
    this.#drawn.dispose();
    this.#material.dispose();
  }

  #swap(): void {
    const finished = this.#drawn;
    this.#drawn = this.#shown;
    this.#shown = finished;
  }

  #draw(tile: boolean): void {
    const renderer = this.#renderer;
    const before = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const level = renderer.getActiveMipmapLevel();
    const { autoClear } = renderer;
    // Clearing would wipe the tiles that are already there.
    renderer.autoClear = false;
    this.#drawn.scissorTest = tile;
    renderer.setRenderTarget(this.#drawn);
    this.#quad.render(renderer);
    renderer.setRenderTarget(before, face, level);
    renderer.autoClear = autoClear;
  }
}
