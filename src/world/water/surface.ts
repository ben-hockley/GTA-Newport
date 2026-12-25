/** The sheet of water that lies under the whole map, where dry land is higher everywhere, and a smaller one in each dock. */
import { type BufferGeometry, Group, Mesh, type MeshBasicNodeMaterial, type MeshStandardNodeMaterial, type PerspectiveCamera, PlaneGeometry, Shape, ShapeGeometry, type Texture } from 'three/webgpu';
import river from '../../../data/map/river.json';
import { dockDistance, docks } from './basins.ts';
import { LastPicture } from './last-picture.ts';
import { createMurkMaterial, createWaterMaterial, type WaterMaps, type WaterOptions } from './material.ts';

/** Further than this from the river's middle, reflections of its banks are too small to be worth their price. */
const CLOSE = 230;
/** The same, from the edge of a dock. */
const CLOSE_DOCK = 120;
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

/** One stretch of water, with reflections of what stands around it while the camera is near. */
class Sheet {
  readonly #plain: Mesh;
  readonly #mirror: Mesh;
  #wait = OVERLAP;
  #near = false;

  constructor(parent: Group, name: string, geometry: BufferGeometry, maps: WaterMaps, mirror: WaterOptions['mirror'], still: boolean) {
    const add = (kind: string, options: WaterOptions, order: number): Mesh => {
      const mesh = new Mesh(geometry, createWaterMaterial(maps, options));
      mesh.name = `${name}-${kind}`;
      mesh.receiveShadow = true;
      mesh.renderOrder = order;
      parent.add(mesh);
      return mesh;
    };
    const order = still ? RENDER_ORDER + 0.2 : RENDER_ORDER;
    this.#plain = add('plain', { still }, order);
    // Below the plain sheet while both are there, which hides it until it is ready.
    this.#mirror = add('mirror', mirror ? { mirror, still } : { still }, order - 0.1);
  }

  update(near: boolean, bare: boolean): void {
    if (near !== this.#near) {
      this.#near = near;
      this.#wait = OVERLAP;
    }
    const settled = this.#wait === 0;
    if (!settled) this.#wait--;
    this.#mirror.visible = !bare && (near || !settled);
    this.#plain.visible = bare || !near || !settled;
  }

  dispose(): void {
    this.#plain.geometry.dispose();
    for (const { material } of [this.#plain, this.#mirror]) (material as MeshStandardNodeMaterial).dispose();
  }
}

export class WaterSurface {
  readonly object = new Group();
  readonly #river = new Group();
  readonly #tidal: Sheet;
  readonly #docks: readonly Sheet[];
  readonly #murk: Mesh;
  readonly #last = new LastPicture();
  /** Shows the plain sheet at once, to measure what the reflections cost. */
  bare = false;

  constructor(maps: WaterMaps, environment: Texture | null) {
    const geometry = new PlaneGeometry(SIZE, SIZE, SQUARES, SQUARES);
    geometry.rotateX(-Math.PI / 2);
    this.object.name = 'water';
    this.object.add(this.#river);
    this.#river.name = 'river';
    // Leaves no colour, only depth, before anything else is drawn. It saves working out the light on a bed that the
    // water hides anyway.
    this.#murk = new Mesh(geometry, createMurkMaterial(maps, MURK));
    this.#murk.name = 'river-murk';
    this.#murk.renderOrder = -1000;
    this.#river.add(this.#murk);
    const mirror = environment ? { environment, last: this.#last } : undefined;
    this.#tidal = new Sheet(this.#river, 'river', geometry, maps, mirror, false);
    this.#docks = docks.map(({ level, outline }) => {
      const shape = new Shape();
      for (const [x = 0, z = 0] of outline) shape.lineTo(x, -z);
      const surface = new ShapeGeometry(shape);
      surface.rotateX(-Math.PI / 2);
      surface.translate(0, level, 0);
      return new Sheet(this.object, 'dock', surface, maps, mirror, true);
    });
  }

  /** `reflect` is false on the lowest setting. `hulls` is the number of cars that float dry. */
  update(camera: PerspectiveCamera, level: number, reflect: boolean, hulls: number): void {
    const { x, z } = camera.position;
    this.#river.position.y = level;
    this.#murk.position.y = hulls > 0 ? -HULL : -MURK;
    this.#tidal.update(reflect && riverDistance(x, z) < CLOSE, this.bare);
    const dock = reflect && dockDistance(x, z) < CLOSE_DOCK;
    for (const sheet of this.#docks) sheet.update(dock, this.bare);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.#tidal.dispose();
    for (const sheet of this.#docks) sheet.dispose();
    this.#last.dispose();
    (this.#murk.material as MeshBasicNodeMaterial).dispose();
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
