import { BufferAttribute, BufferGeometry, type Camera, type Frustum, type FrustumArray, type Material, Mesh, OrthographicCamera, Sphere, Vector3 } from 'three/webgpu';
import { MOST_PATCHES, type Shape, type Surface } from './build.ts';

/** Shadow maps wider than this, in metres, are too coarse to show more than plain walls and roofs. */
const WIDE_SHADOW = 140;

/** What is being drawn: the picture, the sharp shadow map around the camera, or a wide one. */
export type View = 'scene' | 'near' | 'wide';

function viewOfFrustum({ planes: [right, left] }: Frustum): View {
  // Only the sun's shadow maps have parallel sides.
  if (!right || !left || right.normal.dot(left.normal) > -0.9999) return 'scene';
  return right.constant + left.constant > WIDE_SHADOW ? 'wide' : 'near';
}

export function viewOfCamera(camera: Camera | null): View {
  if (!(camera instanceof OrthographicCamera)) return 'scene';
  return (camera.right - camera.left) / camera.zoom > WIDE_SHADOW ? 'wide' : 'near';
}

/**
 * Gives memory back at once. Left to the browser, the shapes of buildings add up to more than a gigabyte in a
 * lap of the ring road, and it stops the game to look for what it can free.
 */
function free(buffer: ArrayBufferLike): void {
  // From ES2024: in Chrome and Edge since version 114, but not in our TypeScript library yet.
  (buffer as { transfer?: (length: number) => ArrayBuffer }).transfer?.(0);
}

const bytesOf = (geometry: BufferGeometry): number => [...Object.values(geometry.attributes), geometry.index].reduce((sum, attribute) => sum + (attribute?.array.byteLength ?? 0), 0);

/** The two versions of a material: the second leaves out pixels according to `StreamMesh.fade`. */
export interface Look {
  solid: Material;
  fading: Material;
}

/**
 * A mesh that arrives in play. It is sent to the graphics card before it is shown, it can be faded
 * in and out, and it is drawn only in the views that need it.
 */
export class StreamMesh extends Mesh<BufferGeometry, Material> {
  /** From 0 to 1 while fading in, from -1 to 0 while fading out and 1 otherwise. The two sides of a cross-fade fill each other's gaps. */
  fade = 1;
  readonly views: Record<View, boolean> = { scene: true, near: true, wide: true };
  bytes: number;
  readonly look: Look;
  #shown = false;
  #sending = false;

  constructor(geometry: BufferGeometry, look: Look) {
    super(geometry, look.solid);
    this.look = look;
    this.visible = false;
    this.matrixAutoUpdate = false;
    this.bytes = bytesOf(geometry);
  }

  /**
   * Starts again with other buildings. What three.js worked out for the mesh stays valid, as long as the
   * geometry has the same kinds of numbers, and making that anew costs far more than the buildings themselves.
   */
  reuse(geometry: BufferGeometry): void {
    this.geometry = geometry;
    this.bytes = bytesOf(geometry);
    this.setFade(1);
    this.views.scene = this.views.near = this.views.wide = true;
    this.#shown = this.#sending = false;
    this.#apply();
  }

  get shown(): boolean {
    return this.#shown;
  }

  show(shown: boolean): void {
    this.#shown = shown;
    this.#apply();
  }

  /** Until it is called with false, the mesh is drawn wherever it is, because three.js uploads only what it draws. */
  send(sending: boolean): void {
    this.#sending = sending;
    this.#apply();
  }

  setFade(fade: number): void {
    this.fade = fade;
    this.useFading(fade !== 1);
  }

  protected useFading(fading: boolean): void {
    this.material = fading ? this.look.fading : this.look.solid;
  }

  #apply(): void {
    this.visible = this.#shown || this.#sending;
    // An empty draw still uploads everything.
    this.geometry.setDrawRange(0, this.#shown ? Infinity : 0);
  }

  override intersectsFrustum(frustum: Frustum | FrustumArray): boolean {
    const view = 'planes' in frustum ? viewOfFrustum(frustum) : 'scene';
    if (this.#sending && view === 'scene') return true;
    return this.#shown && this.views[view] && super.intersectsFrustum(frustum);
  }

  /** Drops the copy of the data in main memory, once the graphics card has its own or nobody needs it. */
  release(): void {
    for (const attribute of [...Object.values(this.geometry.attributes), this.geometry.index]) {
      if (!(attribute instanceof BufferAttribute) || attribute.array.length === 0) continue;
      const { array } = attribute;
      // The type of the array still has to say what the numbers are.
      attribute.array = array.slice(0, 0);
      free(array.buffer);
    }
  }

  /**
   * Frees everything. For each view that a mesh was drawn in, three.js keeps what it worked out, and the mesh
   * with it. It lets go of that only when the mesh itself is disposed of, not its geometry.
   */
  override dispose(): void {
    this.removeFromParent();
    this.geometry.dispose();
    super.dispose();
  }
}

/** Many buildings in one mesh, of which each patch can be hidden and faded by itself. */
export class PatchMesh extends StreamMesh {
  /** Like `fade`, for each patch. 0 hides it. */
  readonly patches = new Float32Array(MOST_PATCHES).fill(1);
  /** Patches that something more detailed throws the shadow for in the sharp shadow map. */
  readonly shaded = new Uint8Array(MOST_PATCHES);

  override reuse(geometry: BufferGeometry): void {
    super.reuse(geometry);
    this.patches.fill(1);
    this.shaded.fill(0);
  }

  /** What the shader needs to know for a patch when a camera or a shadow map is drawn. */
  stateFor(patch: number, view: View): number {
    if (view === 'scene') return this.patches[patch] ?? 1;
    return view === 'near' && this.shaded[patch] === 1 ? 0 : 1;
  }

  setPatch(patch: number, fade: number): void {
    if (this.patches[patch] === fade) return;
    this.patches[patch] = fade;
    let [fading, drawn] = [false, false];
    for (const value of this.patches) {
      if (value !== 0) drawn = true;
      if (value !== 0 && value !== 1) fading = true;
    }
    this.useFading(fading);
    this.views.scene = drawn;
  }
}

function geometryOf({ position, index, sphere: [x, y, z, radius] }: Shape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.boundingSphere = new Sphere(new Vector3(x, y, z), radius);
  return geometry;
}

export function surfaceGeometry(surface: Surface): BufferGeometry {
  const { normal, uv, tint, grime, room, pane } = surface;
  const geometry = geometryOf(surface);
  geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setAttribute('tint', new BufferAttribute(tint, 4, true));
  geometry.setAttribute('grime', new BufferAttribute(grime, 1));
  if (room) geometry.setAttribute('room', new BufferAttribute(room, 4));
  if (pane) geometry.setAttribute('pane', new BufferAttribute(pane, 4));
  return geometry;
}

export const casterGeometry = geometryOf;
