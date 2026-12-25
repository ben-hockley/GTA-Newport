import { BufferAttribute, BufferGeometry, Frustum, type FrustumArray, Group, type Material, Matrix4, Mesh, type PerspectiveCamera, Sphere, Vector3 } from 'three/webgpu';
import { discard } from '../districts/stage.ts';
import { Chosen } from './chosen.ts';
import type { Gathered } from './gather.ts';
import type { Looks } from './looks.ts';
import type { Batch } from './shapes.ts';

/** Metres from its walls at which each level gives way to the next. */
const FAR = [45, 170] as const;
/** A level comes back only this much closer, so that it does not flicker at the edge. */
const SLACK = 4;
/** Closer than this a landmark is drawn even behind the camera, because rain and reflections look from elsewhere. */
const AROUND = 60;
/** Beyond this the sun's shadow maps show no landmark. */
const SHADOW_REACH = 260;

/** The level that a landmark calls for at a distance from its walls, given the one it has. */
export function levelAt(distance: number, level: number, levels: number): number {
  let next = level;
  while (next < levels - 1 && distance > (FAR[next] ?? Infinity)) next++;
  while (next > 0 && distance < (FAR[next - 1] ?? 0) - SLACK) next--;
  return next;
}

/**
 * Drawn into the sun's shadow maps only. As in `../buildings/block.ts`, those are told by their parallel sides:
 * layers would need every light in the game to know about them.
 */
class Shadow extends Mesh<BufferGeometry, Material> {
  // Without culling the renderer would not ask.
  override intersectsFrustum(frustum: Frustum | FrustumArray): boolean {
    if (!('planes' in frustum)) return true;
    const [right, left] = frustum.planes;
    return !!right && !!left && right.normal.dot(left.normal) < -0.9999;
  }
}

interface Shown {
  readonly names: readonly string[];
  readonly around: Sphere;
  /** Corners of the box round it, for distances. */
  readonly low: Vector3;
  readonly high: Vector3;
  level: number;
  /** What was chosen last: the level, or -1 for nothing. */
  shown: number;
  cast: number;
}

/** Many landmarks, drawn together: one call for each material, whatever stands in view. */
export class Landmarks {
  readonly object = new Group();
  readonly #seen: readonly Chosen[];
  readonly #shadow: Chosen | undefined;
  readonly #standing: readonly Shown[];
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #nearest = new Vector3();
  readonly #keys: string[] = [];

  private constructor(seen: readonly Chosen[], shadow: Chosen | undefined, standing: readonly Shown[]) {
    this.#seen = seen;
    this.#shadow = shadow;
    this.#standing = standing;
    this.object.name = 'landmarks';
    this.object.add(...this.meshes);
  }

  static async make({ sets, shadow, standing }: Gathered, looks: Looks, unseen: Material): Promise<Landmarks> {
    const seen = await Promise.all(sets.map(async ({ key, look, batch, ranges }) => {
      const mesh = new Mesh<BufferGeometry, Material>(geometryOf(batch), await looks.get(look));
      Object.assign(mesh, { name: `landmarks ${key}`, receiveShadow: true });
      return new Chosen(mesh, batch.index, ranges);
    }));
    return new Landmarks(seen, shadow && casterOf(shadow, unseen), standing.map(({ names, low, high }): Shown => {
      const [a, b] = [new Vector3(...low), new Vector3(...high)];
      const middle = a.clone().add(b).multiplyScalar(0.5);
      return { names, around: new Sphere(middle, middle.distanceTo(b) + 2), low: a, high: b, level: 0, shown: -2, cast: -2 };
    }));
  }

  get meshes(): Mesh<BufferGeometry, Material>[] {
    return [...this.#seen, ...(this.#shadow ? [this.#shadow] : [])].map(({ mesh }) => mesh);
  }

  /** `hidden` says which landmarks not to draw, by their number. */
  update(camera: PerspectiveCamera, hidden?: (landmark: number) => boolean): void {
    const eye = camera.position;
    camera.updateMatrixWorld();
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let [changed, recast] = [false, false];
    for (let i = 0; i < this.#standing.length; i++) {
      const one = this.#standing[i];
      if (!one) continue;
      const distance = this.#nearest.copy(eye).clamp(one.low, one.high).distanceTo(eye);
      one.level = levelAt(distance, one.level, one.names.length);
      const drawn = !hidden?.(i) && (distance < AROUND || this.#frustum.intersectsSphere(one.around));
      const shown = drawn ? one.level : -1;
      const cast = distance < SHADOW_REACH ? Math.max(1, one.level) : -1;
      if (shown !== one.shown) changed = true;
      if (cast !== one.cast) recast = true;
      one.shown = shown;
      one.cast = cast;
    }
    if (changed) this.#choose('shown');
    if (recast) this.#choose('cast');
  }

  #choose(what: 'shown' | 'cast'): void {
    this.#keys.length = 0;
    for (const one of this.#standing) {
      const name = one.names[one[what]];
      if (name !== undefined) this.#keys.push(name);
    }
    if (what === 'cast') this.#shadow?.choose(this.#keys);
    else for (const chosen of this.#seen) chosen.choose(this.#keys);
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const mesh of this.meshes) discard(mesh);
  }
}

function casterOf({ shape, ranges }: NonNullable<Gathered['shadow']>, unseen: Material): Chosen {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape.position, 3));
  const caster = new Shadow(geometry, unseen);
  Object.assign(caster, { name: 'landmarks shadow', castShadow: true });
  const chosen = new Chosen(caster, shape.index, ranges);
  // `Shadow` tells the maps from the scene when it is asked.
  caster.frustumCulled = true;
  return chosen;
}

/** `Chosen` adds the triangles, unless all are wanted. */
export function geometryOf({ position, normal, uv, tint, grime, room, pane, glow, index }: Batch, whole = false): BufferGeometry {
  const geometry = new BufferGeometry();
  const set = (name: string, values: Float32Array | undefined, size: number): void => {
    if (values) geometry.setAttribute(name, new BufferAttribute(values, size));
  };
  set('position', position, 3);
  set('normal', normal, 3);
  set('uv', uv, 2);
  set('grime', grime, 1);
  set('room', room, 4);
  set('pane', pane, 4);
  set('glow', glow, 2);
  geometry.setAttribute('tint', new BufferAttribute(tint, 4, true));
  if (whole) geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
