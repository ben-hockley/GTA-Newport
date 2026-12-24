/** The sheet of water that lies under the whole map. Dry land is higher everywhere. */
import { Group, Mesh, type MeshStandardNodeMaterial, type PerspectiveCamera, PlaneGeometry, type Texture } from 'three/webgpu';
import river from '../../../data/map/river.json';
import { createWaterMaterial, type WaterMaps } from './material.ts';

/** Further than this from the river's middle, reflections of its banks are too small to be worth their price. */
const CLOSE = 230;
/** Both sheets are drawn for this long when one takes over, because three leaves things out until their shader is ready. */
const OVERLAP = 45;
/** After everything solid, whose picture it reflects, and before other see-through things. */
const RENDER_ORDER = -5;

const SIZE = 9000;

export class WaterSurface {
  readonly object = new Group();
  readonly #plain: Mesh;
  readonly #mirror: Mesh;
  #wait = OVERLAP;
  #near = false;

  constructor(maps: WaterMaps, environment: Texture | null) {
    const geometry = new PlaneGeometry(SIZE, SIZE);
    geometry.rotateX(-Math.PI / 2);
    this.object.name = 'river';
    const add = (name: string, reflected: Texture | null, order: number): Mesh => {
      const mesh = new Mesh(geometry, createWaterMaterial(maps, { environment: reflected }));
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.renderOrder = order;
      this.object.add(mesh);
      return mesh;
    };
    this.#plain = add('river-plain', null, RENDER_ORDER);
    // First, so that it does not find the plain sheet in the picture and reflect that.
    this.#mirror = add('river-mirror', environment, RENDER_ORDER - 0.1);
  }

  /** `reflect` is false on the lowest setting. */
  update(camera: PerspectiveCamera, level: number, reflect: boolean): void {
    this.object.position.y = level;
    const near = reflect && riverDistance(camera.position.x, camera.position.z) < CLOSE;
    if (near !== this.#near) {
      this.#near = near;
      this.#wait = OVERLAP;
    }
    const settled = this.#wait === 0;
    if (!settled) this.#wait--;
    this.#mirror.visible = near || !settled;
    this.#plain.visible = !near || !settled;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.#plain.geometry.dispose();
    for (const { material } of [this.#plain, this.#mirror]) (material as MeshStandardNodeMaterial).dispose();
  }
}

/** Metres from the middle of the river. */
export function riverDistance(x: number, z: number): number {
  let closest = Infinity;
  const points = river.centreline;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (!a || !b) continue;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    closest = Math.min(closest, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
  }
  return closest;
}
