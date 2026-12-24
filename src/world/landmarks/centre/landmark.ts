import { Box3, BufferAttribute, BufferGeometry, type Frustum, type FrustumArray, Group, type Material, Mesh, type Vector3 } from 'three/webgpu';
import type { Looks } from './looks.ts';
import { type LandmarkPlace, turnOf } from './places.ts';
import { type Batch, batches, type Part, shadowOf } from './shapes.ts';

/** Metres from its walls at which each level gives way to the next. */
const FAR = [45, 170] as const;
/** A level comes back only this much closer, so that it does not flicker at the edge. */
const SLACK = 4;

/**
 * Drawn into the sun's shadow maps only. As in `../../buildings/block.ts`, those are told by their parallel sides:
 * layers would need every light in the game to know about them.
 */
class Shadow extends Mesh<BufferGeometry, Material> {
  override intersectsFrustum(frustum: Frustum | FrustumArray): boolean {
    if ('planes' in frustum) {
      const [right, left] = frustum.planes;
      if (!right || !left || right.normal.dot(left.normal) > -0.9999) return false;
    }
    return super.intersectsFrustum(frustum);
  }
}

/** One landmark at the level of detail that its distance calls for. */
export class Landmark {
  readonly object = new Group();
  readonly #levels: readonly Group[];
  readonly #bounds: Box3;
  #level = 0;

  private constructor(levels: readonly Group[], shadow: Mesh, { id, at, faces }: LandmarkPlace) {
    this.#levels = levels;
    this.object.name = `landmark-${id}`;
    this.object.position.set(...at);
    this.object.rotation.y = turnOf(faces);
    this.object.add(...levels, shadow);
    this.object.updateMatrixWorld(true);
    this.#bounds = new Box3().setFromObject(shadow);
    // Nothing moves again.
    this.object.traverse((child) => {
      child.matrixAutoUpdate = false;
      child.matrixWorldAutoUpdate = false;
    });
    this.#show(0);
  }

  static async make(place: LandmarkPlace, levels: readonly Part[][], looks: Looks, unseen: Material): Promise<Landmark> {
    const groups = await Promise.all(levels.map(async (parts, level) => {
      const group = new Group();
      group.add(...(await Promise.all([...batches(parts, level)].map(async ([key, { look, batch }]) => {
        const mesh = new Mesh(geometryOf(batch), await looks.get(look));
        Object.assign(mesh, { name: `${place.id} ${key}`, receiveShadow: true });
        return mesh;
      }))));
      return group;
    }));
    const { position, index } = shadowOf(levels[1] ?? levels[0] ?? []);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    const shadow = new Shadow(geometry, unseen);
    Object.assign(shadow, { name: `${place.id} shadow`, castShadow: true });
    return new Landmark(groups, shadow, place);
  }

  update(eye: Vector3): void {
    const distance = this.#bounds.distanceToPoint(eye);
    let level = this.#level;
    while (level < this.#levels.length - 1 && distance > (FAR[level] ?? Infinity)) level++;
    while (level > 0 && distance < (FAR[level - 1] ?? 0) - SLACK) level--;
    if (level !== this.#level) this.#show(level);
  }

  #show(level: number): void {
    this.#level = level;
    this.#levels.forEach((group, i) => { group.visible = i === level; });
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.traverse((child) => {
      if (child instanceof Mesh) (child as Mesh).geometry.dispose();
    });
  }
}

function geometryOf({ position, normal, uv, index, tint, grime, room, pane, glow }: Batch): BufferGeometry {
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
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
