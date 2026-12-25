/**
 * Has materials ready before they are needed. The first time one is drawn, its shader compiles and its textures go
 * to the graphics card, which can stop the game for a fifth of a second. See also `../streaming/samples.ts`.
 */
import { type BufferGeometry, Group, type Material, Mesh } from 'three/webgpu';
import { discard } from './stage.ts';

/** The slower shadow maps are drawn only every fourth frame. */
const FRAMES = 6;

export class Warm {
  readonly group = new Group();
  #frames = 0;

  constructor() {
    this.group.name = 'district-samples';
  }

  /** `geometry` is a triangle without a size, with the same kinds of numbers as the real meshes, because shaders depend on them. */
  add(material: Material, geometry: BufferGeometry, castShadow: boolean): void {
    const mesh = new Mesh(geometry, material);
    Object.assign(mesh, { castShadow, receiveShadow: true, frustumCulled: false, matrixAutoUpdate: false });
    this.group.add(mesh);
  }

  /** Once per frame. Afterwards they stay in the scene unseen, or three.js would let go of the shaders. */
  update(): void {
    if (this.#frames < FRAMES && ++this.#frames === FRAMES) this.group.visible = false;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [...this.group.children]) if (mesh instanceof Mesh) discard(mesh as Mesh<BufferGeometry, Material>);
  }
}
