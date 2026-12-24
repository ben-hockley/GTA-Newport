import { Box3, BufferAttribute, BufferGeometry, type Frustum, type FrustumArray, Group, InstancedMesh, type Material, Mesh, type Object3D, Vector3 } from 'three/webgpu';
import { levelAt } from '../centre/landmark.ts';
import { type Batch, batches, joined, type Part, shadowOf } from '../centre/shapes.ts';
import { FAR_SLOT, isSheet, WEAVES } from './lattice.ts';
import { AFTER_WATER } from './lines.ts';
import type { BridgeLooks } from './looks.ts';

/** Beyond this the sun's shadow maps show nothing of it. */
const SHADOW_REACH = 260;

/** Drawn into the sun's shadow maps only, which are told by their parallel sides, as in `../centre/landmark.ts`. */
class Shadow extends Mesh<BufferGeometry, Material> {
  override intersectsFrustum(frustum: Frustum | FrustumArray): boolean {
    if (!('planes' in frustum)) return true;
    const [right, left] = frustum.planes;
    return !!right && !!left && right.normal.dot(left.normal) < -0.9999 && super.intersectsFrustum(frustum);
  }
}

/** One part of the bridge with its levels of detail. It is placed with `object`, by moving and quarter or half turns. */
export class Piece {
  readonly object = new Group();
  readonly #levels: readonly Object3D[];
  readonly #shadow: Object3D;
  /** Round it, in its own metres. */
  readonly #box: Box3;
  readonly #eye = new Vector3();
  #level = 0;

  private constructor(name: string, levels: readonly Object3D[], shadow: Object3D, box: Box3) {
    this.#levels = levels;
    this.#shadow = shadow;
    this.#box = box;
    this.object.name = name;
    this.object.add(...levels, shadow);
  }

  static async make(name: string, levels: readonly Part[][], looks: BridgeLooks): Promise<Piece> {
    const groups = await Promise.all(levels.map(async (parts, level) => {
      const group = new Group();
      group.add(...await meshesOf(parts, level, looks));
      return group;
    }));
    // The nearest level would cost far more than its shadow shows, and the furthest has none.
    const { position, index } = shadowOf((levels[1] ?? []).filter(({ slot }) => !isSheet(slot)));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.computeBoundingBox();
    const shadow = new Shadow(geometry, looks.unseen);
    shadow.castShadow = true;
    return new Piece(name, groups, shadow, geometry.boundingBox ?? new Box3());
  }

  update(eye: Readonly<Vector3>): void {
    this.object.worldToLocal(this.#eye.copy(eye));
    const distance = this.#box.distanceToPoint(this.#eye);
    this.#level = levelAt(distance, this.#level, this.#levels.length);
    this.#levels.forEach((level, i) => { level.visible = i === this.#level; });
    this.#shadow.visible = distance < SHADOW_REACH;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.traverse((child) => { if (child instanceof Mesh) (child.geometry as BufferGeometry).dispose(); });
  }
}

/** One mesh for each material. */
async function meshesOf(parts: readonly Part[], level: number, looks: BridgeLooks): Promise<Mesh[]> {
  const meshes = await Promise.all([...batches(parts.filter(({ slot }) => !isSheet(slot)), level)].map(async ([key, { look, batch }]) => {
    const mesh = new Mesh<BufferGeometry, Material>(geometryOf(batch), await looks.get(look));
    mesh.name = `transporter ${key}`;
    mesh.receiveShadow = true;
    return mesh;
  }));
  for (const [far, material] of [[false, looks.sheets], [true, looks.far]] as const) {
    const sheets = parts.filter(({ slot }) => isSheet(slot) && (slot === FAR_SLOT) === far);
    if (sheets.length === 0) continue;
    const { batch } = joined(sheets.map(({ slot, position, normal, uv, index }) => ({
      position, normal, uv, index, weave: new Float32Array(position.length / 3).fill(slot in WEAVES ? WEAVES[slot as keyof typeof WEAVES] : 0),
    })));
    const geometry = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['weave', 1]] as const) geometry.setAttribute(name, new BufferAttribute(batch[name], size));
    geometry.setIndex(new BufferAttribute(batch.index, 1));
    const mesh = new Mesh<BufferGeometry, Material>(geometry, material);
    Object.assign(mesh, { name: far ? 'transporter far' : 'transporter sheets', receiveShadow: true, renderOrder: AFTER_WATER });
    meshes.push(mesh);
  }
  return meshes;
}

/** Many copies of a small part that move by themselves, such as gates. Place them with `set`. */
export class Copies {
  readonly object = new Group();
  readonly #meshes: InstancedMesh[];

  private constructor(meshes: InstancedMesh[]) {
    this.#meshes = meshes;
    this.object.add(...meshes);
  }

  static async make(parts: readonly Part[], count: number, looks: BridgeLooks): Promise<Copies> {
    const meshes = await meshesOf(parts, 0, looks);
    return new Copies(meshes.map((mesh) => {
      const copies = new InstancedMesh(mesh.geometry, mesh.material, count);
      Object.assign(copies, { name: mesh.name, receiveShadow: true, castShadow: mesh.renderOrder === 0, renderOrder: mesh.renderOrder, frustumCulled: false });
      return copies;
    }));
  }

  /** Takes the place of `like`, in the metres of what the copies are part of. */
  set(i: number, like: Object3D): void {
    like.updateMatrix();
    for (const mesh of this.#meshes) {
      mesh.setMatrixAt(i, like.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.#meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}

function geometryOf({ position, normal, uv, tint, grime, room, pane, glow, index }: Batch): BufferGeometry {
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
