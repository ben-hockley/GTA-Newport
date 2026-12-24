import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Frustum, type FrustumArray, Group, type Material, Matrix4, Mesh, type PerspectiveCamera, Sphere, Vector3 } from 'three/webgpu';
import type { Looks } from './looks.ts';
import { type LandmarkPlace, turnOf } from './places.ts';
import { type Batch, batches, joined, type Part, shadowOf, type Shape } from './shapes.ts';
import type { Drawn } from './slots.ts';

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

/** Some of the triangles of a mesh. */
interface Range {
  start: number;
  count: number;
}

/**
 * A mesh of many pieces, of which it draws only the chosen ones, in one call. The corners stay where they
 * are, and the list of triangles is copied together again when the choice changes.
 */
class Chosen {
  readonly mesh: Mesh<BufferGeometry, Material>;
  readonly #all: Uint32Array;
  readonly #index: BufferAttribute;
  /** By landmark and level. */
  readonly #ranges: ReadonlyMap<string, Range>;

  constructor(mesh: Mesh<BufferGeometry, Material>, index: Uint32Array, ranges: ReadonlyMap<string, Range>) {
    this.mesh = mesh;
    this.#all = index;
    this.#ranges = ranges;
    this.#index = new BufferAttribute(new Uint32Array(index.length), 1).setUsage(DynamicDrawUsage);
    mesh.geometry.setIndex(this.#index);
    // The choice is made here, not by the renderer.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.visible = false;
  }

  /** `keys` names the pieces, as `ranges` does. */
  choose(keys: readonly string[]): void {
    let count = 0;
    for (const key of keys) {
      const range = this.#ranges.get(key);
      if (!range) continue;
      (this.#index.array as Uint32Array).set(this.#all.subarray(range.start, range.start + range.count), count);
      count += range.count;
    }
    this.mesh.visible = count > 0;
    this.mesh.geometry.setDrawRange(0, count);
    if (count === 0) return;
    this.#index.clearUpdateRanges();
    this.#index.addUpdateRange(0, count);
    this.#index.needsUpdate = true;
  }
}

/**
 * Drawn into the sun's shadow maps only. As in `../../buildings/block.ts`, those are told by their parallel sides:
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

interface Standing {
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

export interface Built {
  place: LandmarkPlace;
  levels: readonly Part[][];
}

const nameOf = (place: LandmarkPlace, level: number): string => `${place.id} ${String(level)}`;

/** All landmarks, drawn together: one call for each material, whatever stands in view. */
export class Landmarks {
  readonly object = new Group();
  readonly #seen: readonly Chosen[];
  readonly #shadow: Chosen;
  readonly #standing: readonly Standing[];
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #nearest = new Vector3();
  readonly #keys: string[] = [];

  private constructor(seen: readonly Chosen[], shadow: Chosen, standing: readonly Standing[]) {
    this.#seen = seen;
    this.#shadow = shadow;
    this.#standing = standing;
    this.object.name = 'landmarks';
    this.object.add(...seen.map(({ mesh }) => mesh), shadow.mesh);
  }

  static async make(built: readonly Built[], looks: Looks, unseen: Material): Promise<Landmarks> {
    const sets = new Map<string, { look: Drawn; names: string[]; members: Batch[] }>();
    const shadows: { name: string; shape: Shape }[] = [];
    const standing = built.map(({ place, levels }): Standing => {
      const first = shadows.length;
      levels.forEach((parts, level) => {
        for (const [key, { look, batch }] of batches(parts, level)) {
          const set = sets.get(key) ?? { look, names: [], members: [] };
          sets.set(key, set);
          set.names.push(nameOf(place, level));
          set.members.push(toWorld(batch, place));
        }
        // The nearest level would cost far more than its shadow shows.
        if (level > 0) shadows.push({ name: nameOf(place, level), shape: toWorld(shadowOf(parts), place) });
      });
      const [low, high] = limits(shadows[first]?.shape.position ?? new Float32Array());
      const middle = low.clone().add(high).multiplyScalar(0.5);
      return { names: levels.map((_, level) => nameOf(place, level)), around: new Sphere(middle, middle.distanceTo(high) + 2), low, high, level: 0, shown: -2, cast: -2 };
    });
    const seen = await Promise.all([...sets].map(async ([key, { look, names, members }]) => {
      const { batch, starts } = joined(members);
      const mesh = new Mesh<BufferGeometry, Material>(geometryOf(batch), await looks.get(look));
      Object.assign(mesh, { name: `landmarks ${key}`, receiveShadow: true });
      return new Chosen(mesh, batch.index, rangesOf(names, members, starts));
    }));
    const { batch, starts } = joined(shadows.map(({ shape }) => shape));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(batch.position, 3));
    const caster = new Shadow(geometry, unseen);
    Object.assign(caster, { name: 'landmarks shadow', castShadow: true });
    const shadow = new Chosen(caster, batch.index, rangesOf(shadows.map(({ name }) => name), shadows.map(({ shape }) => shape), starts));
    // `Shadow` tells the maps from the scene when it is asked.
    caster.frustumCulled = true;
    return new Landmarks(seen, shadow, standing);
  }

  update(camera: PerspectiveCamera): void {
    const eye = camera.position;
    camera.updateMatrixWorld();
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let [changed, recast] = [false, false];
    for (const one of this.#standing) {
      const distance = this.#nearest.copy(eye).clamp(one.low, one.high).distanceTo(eye);
      one.level = levelAt(distance, one.level, one.names.length);
      const shown = distance < AROUND || this.#frustum.intersectsSphere(one.around) ? one.level : -1;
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
    if (what === 'cast') this.#shadow.choose(this.#keys);
    else for (const chosen of this.#seen) chosen.choose(this.#keys);
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const { mesh } of [...this.#seen, this.#shadow]) mesh.geometry.dispose();
  }
}

function rangesOf(names: readonly string[], members: readonly Shape[], starts: readonly number[]): Map<string, Range> {
  return new Map(names.map((name, i) => [name, { start: starts[i] ?? 0, count: members[i]?.index.length ?? 0 }]));
}

/** Moves a shape from its model's own metres to the world's. */
function toWorld<T extends Shape>(shape: T, { at: [x, y, z], faces }: LandmarkPlace): T {
  const [sin, cos] = [Math.sin(turnOf(faces)), Math.cos(turnOf(faces))];
  const turn = (values: Float32Array, dx: number, dy: number, dz: number): void => {
    for (let i = 0; i < values.length; i += 3) {
      const [a = 0, b = 0, c = 0] = [values[i], values[i + 1], values[i + 2]];
      values[i] = a * cos + c * sin + dx;
      values[i + 1] = b + dy;
      values[i + 2] = c * cos - a * sin + dz;
    }
  };
  turn(shape.position, x, y, z);
  if (shape.normal) turn(shape.normal, 0, 0, 0);
  return shape;
}

function limits(position: Float32Array): [low: Vector3, high: Vector3] {
  const [low, high, at] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity), new Vector3()];
  for (let i = 0; i < position.length; i += 3) {
    at.fromArray(position, i);
    low.min(at);
    high.max(at);
  }
  return [low, high];
}

/** The triangles are added by `Chosen`. */
function geometryOf({ position, normal, uv, tint, grime, room, pane, glow }: Batch): BufferGeometry {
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
  return geometry;
}
