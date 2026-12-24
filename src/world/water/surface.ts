/** The sheet of water that lies under the whole map. Dry land is higher everywhere. */
import { Group, Mesh, type MeshBasicNodeMaterial, type MeshStandardNodeMaterial, type PerspectiveCamera, PlaneGeometry, type Texture } from 'three/webgpu';
import river from '../../../data/map/river.json';
import { LastPicture } from './last-picture.ts';
import { createMurkMaterial, createWaterMaterial, type WaterMaps, type WaterOptions } from './material.ts';

/** Further than this from the river's middle, reflections of its banks are too small to be worth their price. */
const CLOSE = 230;
/** Both sheets are drawn for this long when one takes over, because three leaves things out until their shader is ready. */
const OVERLAP = 45;
/** After everything solid and before other see-through things. */
const RENDER_ORDER = -5;

/** This far down nothing can be seen through the silt. */
const MURK = 0.9;
/** Below the floor of any car that floats dry, in which one can see down past the surface. */
const HULL = 3.2;

const SIZE = 9000;
/**
 * Along each side. Graphics cards lose track of where a triangle many kilometres long is: close to the camera, two of
 * them made the whole river jump up and down by half a metre from frame to frame.
 */
const SQUARES = 90;

export class WaterSurface {
  readonly object = new Group();
  readonly #plain: Mesh;
  readonly #mirror: Mesh;
  readonly #murk: Mesh;
  readonly #last = new LastPicture();
  #wait = OVERLAP;
  #near = false;
  /** Shows the plain sheet at once, to measure what the reflections cost. */
  bare = false;

  constructor(maps: WaterMaps, environment: Texture | null) {
    const geometry = new PlaneGeometry(SIZE, SIZE, SQUARES, SQUARES);
    geometry.rotateX(-Math.PI / 2);
    this.object.name = 'river';
    const add = (name: string, mirror: WaterOptions['mirror'], order: number): Mesh => {
      const mesh = new Mesh(geometry, createWaterMaterial(maps, mirror ? { mirror } : {}));
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.renderOrder = order;
      this.object.add(mesh);
      return mesh;
    };
    // Leaves no colour, only depth, before anything else is drawn. It saves working out the light on a bed that the
    // water hides anyway.
    this.#murk = new Mesh(geometry, createMurkMaterial(maps, MURK));
    this.#murk.name = 'river-murk';
    this.#murk.renderOrder = -1000;
    this.object.add(this.#murk);
    this.#plain = add('river-plain', undefined, RENDER_ORDER);
    // Below the plain sheet while both are there, which hides it until it is ready.
    this.#mirror = add('river-mirror', environment ? { environment, last: this.#last } : undefined, RENDER_ORDER - 0.1);
  }

  /** `reflect` is false on the lowest setting. `hulls` is the number of cars that float dry. */
  update(camera: PerspectiveCamera, level: number, reflect: boolean, hulls: number): void {
    this.object.position.y = level;
    this.#murk.position.y = hulls > 0 ? -HULL : -MURK;
    const near = reflect && riverDistance(camera.position.x, camera.position.z) < CLOSE;
    if (near !== this.#near) {
      this.#near = near;
      this.#wait = OVERLAP;
    }
    const settled = this.#wait === 0;
    if (!settled) this.#wait--;
    this.#mirror.visible = !this.bare && (near || !settled);
    this.#plain.visible = this.bare || !near || !settled;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.#plain.geometry.dispose();
    this.#last.dispose();
    for (const { material } of [this.#plain, this.#mirror, this.#murk]) (material as MeshStandardNodeMaterial | MeshBasicNodeMaterial).dispose();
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
