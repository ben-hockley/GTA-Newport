/** What the police put on the road: strips of spikes, and heavy barriers that close a bridge. Each kind is one draw call. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { BoxGeometry, type BufferGeometry, Color, ConeGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardNodeMaterial, Quaternion, Shape, ExtrudeGeometry, Vector3 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { sounds } from '../../engine/sounds.ts';
import { vehicles } from '../../engine/vehicles.ts';
import type { Car } from '../crowd/cars.ts';
import type { Span } from './span.ts';

/** Metres: one piece of a strip of spikes, and one barrier with its height and depth. */
export const PIECE = 1;
export const BLOCK = { long: 2, high: 0.95, deep: 0.55 } as const;
const [PIECES, BLOCKS] = [72, 96];
/** Metres to each side of a strip within which a wheel is on it. */
const STRIP = 0.24;
/** Red and white in turns, as on every building site. */
const COLOURS = [0xb3201c, 0xd8d8d4] as const;

function spikes(): BufferGeometry {
  const parts: BufferGeometry[] = [new BoxGeometry(PIECE * 0.97, 0.025, 0.3).translate(0, 0.0125, 0)];
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) parts.push(new ConeGeometry(0.012, 0.075, 4).translate(-0.42 + i * 0.168, 0.06, side * 0.07));
  return mergeGeometries(parts.map((part) => part.toNonIndexed()));
}

/** A barrier filled with water: wide at the foot, narrow at the top, with two holes for a forklift. */
function block(): BufferGeometry {
  const { long, high, deep } = BLOCK;
  const side = new Shape();
  const half = deep / 2;
  side.moveTo(-half, 0.06).lineTo(-half, 0.24).lineTo(-half * 0.56, 0.42).lineTo(-half * 0.42, high).lineTo(half * 0.42, high).lineTo(half * 0.56, 0.42).lineTo(half, 0.24).lineTo(half, 0.06);
  const body = new ExtrudeGeometry(side, { depth: long * 0.96, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1 }).translate(0, 0, -long * 0.48).rotateY(Math.PI / 2);
  const feet = [-0.62, 0.62].map((x) => new BoxGeometry(0.42, 0.08, deep * 0.92).translate(x, 0.04, 0).toNonIndexed());
  // Extruded shapes have no index.
  return mergeGeometries([body, ...feet]);
}

export interface Strip {
  readonly span: Span;
  /** Which side of it each wheel was on, to notice those that cross it within one step. */
  readonly sides: Map<EntityId, number[]>;
}

const matrix = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const one = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);
const tint = new Color();

/** Clockwise from north, for something that lies across the road. */
export const acrossOf = ({ tx, tz }: Span): number => Math.atan2(-tz, -tx);

export class Barriers {
  readonly object = new Group();
  readonly #physics: PhysicsWorld;
  readonly #ground: (x: number, y: number, z: number) => number | undefined;
  readonly #strips = new Set<Strip>();
  readonly #rows = new Map<Span, RigidBody>();
  readonly #spikes = new InstancedMesh(spikes(), new MeshStandardNodeMaterial({ color: 0x17181a, roughness: 0.5, metalness: 0.4 }), PIECES);
  readonly #blocks = new InstancedMesh(block(), new MeshStandardNodeMaterial({ roughness: 0.62 }), BLOCKS);

  constructor(physics: PhysicsWorld, ground: (x: number, y: number, z: number) => number | undefined) {
    this.#physics = physics;
    this.#ground = ground;
    for (const mesh of [this.#spikes, this.#blocks]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      mesh.receiveShadow = true;
      this.object.add(mesh);
    }
    this.#blocks.castShadow = true;
    for (let i = 0; i < BLOCKS; i++) this.#blocks.setColorAt(i, tint.setHex(COLOURS[i % 2] ?? 0));
  }

  addStrip(span: Span): Strip {
    const strip = { span, sides: new Map<EntityId, number[]>() };
    this.#strips.add(strip);
    this.#draw();
    return strip;
  }

  removeStrip(strip: Strip): void {
    this.#strips.delete(strip);
    this.#draw();
  }

  /** Closes a road from kerb to kerb. Nobody drives through these. */
  addRow(span: Span): void {
    const body = this.#physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    body.userData = { surface: 'concrete' };
    for (const { x, y, z } of this.#places(span, BLOCK.long)) {
      this.#physics.createCollider(
        RAPIER.ColliderDesc.cuboid(BLOCK.long / 2, BLOCK.high / 2, BLOCK.deep / 2)
          .setTranslation(x, y + BLOCK.high / 2, z)
          .setRotation(turn.setFromAxisAngle(UP, yawOf(span)))
          .setCollisionGroups(collisionGroups('static')),
        body,
      );
    }
    this.#rows.set(span, body);
    this.#draw();
  }

  removeRow(span: Span): void {
    const body = this.#rows.get(span);
    if (!body) return;
    this.#physics.removeRigidBody(body);
    this.#rows.delete(span);
    this.#draw();
  }

  /** The middle of each piece of a line across the road. */
  #places({ x, y, z, tx, tz, width }: Span, long: number): Vec3[] {
    const count = Math.max(1, Math.round(width / long));
    return Array.from({ length: count }, (_, i) => {
      const aside = (i - (count - 1) / 2) * long;
      const at = { x: x - tz * aside, y, z: z + tx * aside };
      return { ...at, y: this.#ground(at.x, y, at.z) ?? y };
    });
  }

  #draw(): void {
    let [spikes, blocks] = [0, 0];
    for (const { span } of this.#strips) for (const at of this.#places(span, PIECE)) {
      if (spikes < PIECES) this.#spikes.setMatrixAt(spikes++, matrix.compose(place.copy(at), turn.setFromAxisAngle(UP, yawOf(span)), one));
    }
    for (const span of this.#rows.keys()) for (const at of this.#places(span, BLOCK.long)) {
      if (blocks < BLOCKS) this.#blocks.setMatrixAt(blocks++, matrix.compose(place.copy(at), turn.setFromAxisAngle(UP, yawOf(span)), one));
    }
    for (const [mesh, count] of [[this.#spikes, spikes], [this.#blocks, blocks]] as const) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Lets the air out of every tyre that crosses a strip. The police know where they are and are `spared`. */
  step(cars: readonly Car[], spared: ReadonlySet<EntityId>): void {
    for (const { span, sides } of this.#strips) for (const { entity, x, z } of cars) {
      if (Math.abs(x - span.x) > 25 || Math.abs(z - span.z) > 25 || spared.has(entity)) continue;
      const vehicle = vehicles.of(entity);
      if (!vehicle) continue;
      let before = sides.get(entity);
      if (!before) sides.set(entity, (before = [0, 0, 0, 0]));
      for (let i = 0; i < vehicle.wheels.length; i++) {
        const wheel = vehicle.wheels[i];
        if (!wheel?.grounded) continue;
        const [dx, dz] = [wheel.contact.x - span.x, wheel.contact.z - span.z];
        const along = dx * span.tx + dz * span.tz;
        const was = before[i] ?? 0;
        before[i] = along;
        if (Math.abs(dx * -span.tz + dz * span.tx) > span.width / 2 || vehicle.flat[i]) continue;
        // On it, or on the other side of it than a step ago.
        if (Math.abs(along) > STRIP && (was === 0 || was > 0 === along > 0 || Math.abs(was - along) > 3)) continue;
        vehicle.flat[i] = true;
        sounds.play('gun-shotgun', { at: wheel.contact, volume: 0.35, rate: 1.5 });
      }
    }
  }

  dispose(): void {
    for (const body of this.#rows.values()) this.#physics.removeRigidBody(body);
    this.#rows.clear();
    this.#strips.clear();
    this.object.removeFromParent();
    for (const mesh of [this.#spikes, this.#blocks]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

/** About the vertical, for a thing whose length is its x axis. */
const yawOf = ({ tx, tz }: Span): number => Math.atan2(-tx, -tz);
