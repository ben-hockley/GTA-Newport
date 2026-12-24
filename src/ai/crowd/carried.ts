/** What pedestrians hold: umbrellas in the rain, and phones. All of one kind are one draw call. */
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardNodeMaterial, Quaternion, SphereGeometry, Vector3 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pedestrian } from './pedestrian.ts';

/** Most of a kind. */
const ROOM = 90;
/** Metres from the camera beyond which a phone is less than a pixel. */
const SMALL = 35;
/** Umbrellas are mostly black. */
const COLOURS = [0x101114, 0x101114, 0x15171c, 0x16243d, 0x4a1420, 0x1d3a2c, 0x5b5f66, 0x7a2430] as const;

function umbrella(): BufferGeometry {
  // Eight panels, open below. The handle ends at the origin.
  const cover = new SphereGeometry(0.62, 8, 3, 0, Math.PI * 2, 0, 0.92).translate(0, 0.31, 0);
  const rod = new CylinderGeometry(0.006, 0.006, 1, 5, 1).translate(0, 0.43, 0);
  const merged = mergeGeometries([cover, rod]);
  merged.computeVertexNormals();
  return merged;
}

const hand = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const lean = new Quaternion();
const size = new Vector3(1, 1, 1);
const tint = new Color();

export class Carried {
  readonly object = new Group();
  readonly #umbrellas = new InstancedMesh(umbrella(), new MeshStandardNodeMaterial({ roughness: 0.7, side: DoubleSide }), ROOM);
  readonly #phones = new InstancedMesh(new BoxGeometry(0.074, 0.15, 0.009), new MeshStandardNodeMaterial({ roughness: 0.25, color: 0x0b0c0e }), ROOM);

  constructor() {
    for (const mesh of [this.#umbrellas, this.#phones]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      this.object.add(mesh);
    }
    this.#umbrellas.castShadow = this.#umbrellas.receiveShadow = true;
    for (let i = 0; i < ROOM; i++) this.#umbrellas.setColorAt(i, tint.setHex(0));
  }

  /** Once a frame, after everyone has been animated. */
  update(people: readonly Pedestrian[], eye: Readonly<Vector3>): void {
    let [umbrellas, phones] = [0, 0];
    for (const each of people) {
      const open = each.sheltered;
      if (!open && !each.holds) continue;
      const { object } = each.person.actor;
      if (!object.visible) continue;
      const socket = each.person.animator.socket('RightHand') as unknown as { readonly matrix: Matrix4 };
      hand.multiplyMatrices(object.matrixWorld, socket.matrix);
      place.setFromMatrixPosition(hand);
      if (open && umbrellas < ROOM) {
        // Upright whatever the hand does, and tipped a little forwards.
        // Clear of their head, even when the arm swings.
        place.y = Math.max(place.y - 0.08, each.position.y + TOP);
        turn.copy(object.quaternion).multiply(lean.setFromAxisAngle(ACROSS, -0.12));
        this.#umbrellas.setMatrixAt(umbrellas, hand.compose(place, turn, size));
        this.#umbrellas.setColorAt(umbrellas++, tint.setHex(COLOURS[each.entity % COLOURS.length] ?? 0));
      } else if (each.holds && phones < ROOM && place.distanceToSquared(eye) < SMALL * SMALL) {
        this.#phones.setMatrixAt(phones++, hand.multiply(GRIP));
      }
    }
    show(this.#umbrellas, umbrellas);
    show(this.#phones, phones);
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const mesh of [this.#umbrellas, this.#phones]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

/** Metres from someone's feet to the end of the handle, at least: the cover is 0.93 above it. */
const TOP = 1.1;
const ACROSS = new Vector3(1, 0, 0);
/** From the wrist to the middle of a phone in the hand. */
const GRIP = new Matrix4().makeTranslation(0, -0.1, -0.03);

function show(mesh: InstancedMesh, count: number): void {
  mesh.count = count;
  mesh.visible = count > 0;
  if (count === 0) return;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
