/** Empty cases that fly out of a gun, bounce and lie on the ground for a while. One draw call. */
import { CylinderGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardNodeMaterial, Quaternion, Vector3 } from 'three/webgpu';
import type { Vec3, World } from '../../../engine/contracts.ts';
import { queryGroups } from '../../../engine/layers.ts';
import { CastHit, castRay } from '../../../engine/physics.ts';

const COUNT = 48;
const GROUND = queryGroups('static', 'vehicles');
const DOWN = { x: 0, y: -1, z: 0 };

/** Radius and length in metres. Drawn a third larger than they are, or nobody would see them. */
const KINDS = {
  '9mm': { radius: 0.0062, length: 0.026, colour: '#b08a3c' },
  'rifle': { radius: 0.0064, length: 0.058, colour: '#a98339' },
  'shell': { radius: 0.0125, length: 0.085, colour: '#8f2a20' },
} as const;
export type CaseKind = keyof typeof KINDS;

interface Case {
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly turn: Quaternion;
  readonly axis: Vector3;
  spin: number;
  kind: CaseKind;
  /** Height of the ground below it. */
  floor: number;
  moving: boolean;
}

const matrix = new Matrix4();
const size = new Vector3();
const step = new Quaternion();
const flat = new Vector3();

export class Cases {
  readonly mesh: InstancedMesh;
  /** A case hits the ground for the first time. */
  onLand: ((at: Vector3) => void) | undefined;
  readonly #world: World;
  readonly #all: Case[] = [];
  readonly #hit = new CastHit();
  #next = 0;
  #moving = 0;

  constructor(world: World) {
    this.#world = world;
    const geometry = new CylinderGeometry(1, 1, 1, 8);
    this.mesh = new InstancedMesh(geometry, new MeshStandardNodeMaterial({ name: 'shell-cases', metalness: 0.7, roughness: 0.38 }), COUNT);
    this.mesh.name = 'shell-cases';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    const brass = new Color(KINDS['9mm'].colour);
    for (let i = 0; i < COUNT; i++) this.mesh.setColorAt(i, brass);
  }

  throw(kind: CaseKind, from: Readonly<Vec3>, speed: Readonly<Vec3>, spin: number): void {
    const slot = this.#next;
    this.#next = (slot + 1) % COUNT;
    const own = (this.#all[slot] ??= { at: new Vector3(), speed: new Vector3(), turn: new Quaternion(), axis: new Vector3(), spin: 0, kind, floor: 0, moving: false });
    if (own.moving) this.#moving--;
    own.at.copy(from);
    own.speed.copy(speed);
    own.kind = kind;
    own.spin = spin;
    own.axis.set(speed.z, spin * 0.02, -speed.x).normalize();
    own.turn.identity();
    own.floor = castRay(this.#world.physics, from, DOWN, 30, GROUND, this.#hit) ? this.#hit.point.y : from.y - 30;
    own.moving = true;
    this.#moving++;
    this.mesh.count = Math.max(this.mesh.count, this.#all.length);
    this.mesh.setColorAt(slot, tint.set(KINDS[kind].colour));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    if (this.#moving === 0 || dt <= 0) return;
    for (let i = 0; i < this.#all.length; i++) {
      const each = this.#all[i];
      if (!each?.moving) continue;
      this.#fly(each, Math.min(dt, 0.05));
      const { radius, length } = KINDS[each.kind];
      this.mesh.setMatrixAt(i, matrix.compose(each.at, each.turn, size.set(radius, length, radius)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  #fly(each: Case, dt: number): void {
    const { at, speed, turn, axis } = each;
    const { radius } = KINDS[each.kind];
    speed.y -= 9.81 * dt;
    at.addScaledVector(speed, dt);
    turn.premultiply(step.setFromAxisAngle(axis, each.spin * dt));
    if (at.y > each.floor + radius) return;
    at.y = each.floor + radius;
    if (speed.y < -1.2) this.onLand?.(at);
    if (Math.abs(speed.y) > 0.6) {
      speed.set(speed.x * 0.55, -speed.y * 0.34, speed.z * 0.55);
      each.spin *= 0.7;
      return;
    }
    // It lies on its side.
    flat.set(0, 1, 0).applyQuaternion(turn).setY(0);
    if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0);
    turn.setFromUnitVectors(UP, flat.normalize());
    each.moving = false;
    this.#moving--;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
    this.mesh.dispose();
  }
}
const UP = new Vector3(0, 1, 0);
const tint = new Color();
