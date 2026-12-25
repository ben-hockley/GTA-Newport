/** What the police put on the road: strips of spikes, and heavy barriers that close a bridge. Each kind is one draw call. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Shape, ExtrudeGeometry, Vector3 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { sounds } from '../../engine/sounds.ts';
import { vehicles } from '../../engine/vehicles.ts';
import type { Car } from '../crowd/cars.ts';
import { letter } from './lettering.ts';
import type { Span } from './span.ts';

/** Metres: one piece of a strip of spikes, and one barrier with its height and depth. */
export const PIECE = 1;
export const BLOCK = { long: 2, high: 0.95, deep: 0.55 } as const;
const [PIECES, BLOCKS, SIGNS] = [72, 96, 16];
/** Metres to each side of a strip within which a wheel is on it. */
const STRIP = 0.24;
/** Red and white in turns, as on every building site. */
const COLOURS = [0xb3201c, 0xd8d8d4] as const;

/** Yellow and black in turns, so that a driver sees it in time, with bright steel on top. */
function spikes(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (shape: BufferGeometry, colour: number): void => {
    const part = shape.toNonIndexed();
    const colours = new Float32Array((part.attributes.position?.count ?? 0) * 3);
    for (let i = 0; i < colours.length; i += 3) tint.setHex(colour).toArray(colours, i);
    parts.push(part.setAttribute('color', new BufferAttribute(colours, 3)));
  };
  for (const side of [-1, 1]) add(new BoxGeometry(PIECE * 0.49, 0.03, 0.42).translate(side * PIECE * 0.25, 0.015, 0), side < 0 ? 0xd9a800 : 0x17181a);
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) add(new ConeGeometry(0.018, 0.1, 5).translate(-0.42 + i * 0.168, 0.08, side * 0.1), 0xb9bec4);
  return mergeGeometries(parts);
}

/** Paints a shape in one shade, darker towards the road, where the dirt is. */
function shade(shape: BufferGeometry, light: number): BufferGeometry {
  const { position } = shape.attributes;
  const colours = new Float32Array((position?.count ?? 0) * 3);
  for (let i = 0; i < colours.length / 3; i++) {
    const dirt = 0.55 + 0.45 * Math.min(1, (position?.getY(i) ?? 0) / 0.5);
    colours.fill(light * dirt, i * 3, i * 3 + 3);
  }
  return shape.setAttribute('color', new BufferAttribute(colours, 3));
}

/** A barrier filled with water: wide at the foot, narrow at the top, with two holes for a forklift and a lid. */
function block(): BufferGeometry {
  const { long, high, deep } = BLOCK;
  const half = deep / 2;
  const side = new Shape();
  side.moveTo(-half, 0).lineTo(-half, 0.24).lineTo(-half * 0.56, 0.42).lineTo(-half * 0.42, high - 0.02).lineTo(half * 0.42, high - 0.02).lineTo(half * 0.56, 0.42).lineTo(half, 0.24).lineTo(half, 0);
  const body = new ExtrudeGeometry(side, { depth: long * 0.96, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1 }).translate(0, 0, -long * 0.48).rotateY(Math.PI / 2);
  const holes = [-0.5, 0.5].map((x) => new BoxGeometry(0.34, 0.11, deep + 0.044).translate(x, 0.1, 0).toNonIndexed());
  const ribs = [-0.66, 0, 0.66].map((x) => new BoxGeometry(0.05, 0.42, half * 1.08).translate(x, 0.66, 0).toNonIndexed());
  const lid = new CylinderGeometry(0.05, 0.05, 0.03, 10).translate(0.72, high + 0.012, 0).toNonIndexed();
  // Extruded shapes have no index.
  return mergeGeometries([shade(body, 1), ...holes.map((hole) => shade(hole, 0.05)), ...ribs.map((rib) => shade(rib, 0.82)), shade(lid, 0.25)]);
}

/** Metres: the sign on a closed road, above the barriers. */
const SIGN = { wide: 1.5, high: 0.76, foot: 0.94 } as const;

/** The board stands on top of a barrier. */
function board(): BufferGeometry {
  // The words only on the two large sides.
  const face = new PlaneGeometry(SIGN.wide, SIGN.high).translate(0, SIGN.foot + SIGN.high / 2, 0.016);
  return mergeGeometries([face, face.clone().rotateY(Math.PI)]);
}

export interface Strip {
  readonly span: Span;
  readonly places: readonly Readonly<Vec3>[];
  /** Which side of it each wheel was on, to notice those that cross it within one step. */
  readonly sides: Map<EntityId, number[]>;
}

/** Metres above the rest of the row that are still road, such as a traffic island. */
const STEP = 0.3;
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
  readonly #rows = new Map<Span, { readonly body: RigidBody; readonly places: readonly Readonly<Vec3>[] }>();
  readonly #spikes = new InstancedMesh(spikes(), new MeshStandardNodeMaterial({ roughness: 0.55, vertexColors: true }), PIECES);
  readonly #blocks = new InstancedMesh(block(), new MeshStandardNodeMaterial({ roughness: 0.62, vertexColors: true }), BLOCKS);
  readonly #signs = new InstancedMesh(board(), new MeshStandardNodeMaterial({ roughness: 0.45, color: 0xc9c9c4 }), SIGNS);

  constructor(physics: PhysicsWorld, ground: (x: number, y: number, z: number) => number | undefined) {
    this.#physics = physics;
    this.#ground = ground;
    this.#signs.material.map = letter({ lines: ['FFORDD AR GAU', 'ROAD CLOSED'], wide: 512, high: 260, ink: '#f2f0ea', ground: '#a3140f', frame: 8 }) ?? null;
    for (const mesh of [this.#spikes, this.#blocks, this.#signs]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      mesh.receiveShadow = true;
      this.object.add(mesh);
    }
    this.#blocks.castShadow = this.#signs.castShadow = true;
    // Some have stood in the sun for longer than others.
    for (let i = 0; i < BLOCKS; i++) this.#blocks.setColorAt(i, tint.setHex(COLOURS[i % 2] ?? 0).multiplyScalar(0.78 + ((i * 7) % 5) * 0.055));
  }

  addStrip(span: Span): Strip {
    const strip = { span, places: this.#places(span, PIECE), sides: new Map<EntityId, number[]>() };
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
    // Looked up once, because from now on the highest thing here is the row itself.
    const places = this.#places(span, BLOCK.long);
    for (const { x, y, z } of places) {
      this.#physics.createCollider(
        RAPIER.ColliderDesc.cuboid(BLOCK.long / 2, BLOCK.high / 2, BLOCK.deep / 2)
          .setTranslation(x, y + BLOCK.high / 2, z)
          .setRotation(turn.setFromAxisAngle(UP, yawOf(span)))
          .setCollisionGroups(collisionGroups('static')),
        body,
      );
    }
    this.#rows.set(span, { body, places });
    this.#draw();
  }

  removeRow(span: Span): void {
    const row = this.#rows.get(span);
    if (!row) return;
    this.#physics.removeRigidBody(row.body);
    this.#rows.delete(span);
    this.#draw();
  }

  /** The middle of each piece of a line across the road. */
  #places({ x, y, z, tx, tz, width }: Span, long: number): Vec3[] {
    const count = Math.max(1, Math.round(width / long));
    const places = Array.from({ length: count }, (_, i) => {
      const aside = (i - (count - 1) / 2) * long;
      const at = { x: x - tz * aside, y, z: z + tx * aside };
      return { ...at, y: this.#ground(at.x, y, at.z) ?? y };
    });
    // Not on top of what stands in the road, such as a ramp or a bin.
    const level = places.map((at) => at.y).sort((a, b) => a - b)[count >> 1] ?? y;
    for (const at of places) if (at.y > level + STEP) at.y = level;
    return places;
  }

  #draw(): void {
    let [spikes, blocks, signs] = [0, 0, 0];
    for (const { span, places } of this.#strips) for (const at of places) {
      if (spikes < PIECES) this.#spikes.setMatrixAt(spikes++, matrix.compose(place.copy(at), turn.setFromAxisAngle(UP, yawOf(span)), one));
    }
    for (const [span, { places }] of this.#rows) {
      for (const at of places) if (blocks < BLOCKS) this.#blocks.setMatrixAt(blocks++, matrix.compose(place.copy(at), turn.setFromAxisAngle(UP, yawOf(span)), one));
      // One for each way into town, a quarter of the width from either kerb.
      for (const share of [0.27, 0.73]) {
        const at = places[Math.floor(places.length * share)];
        if (at && signs < SIGNS) this.#signs.setMatrixAt(signs++, matrix.compose(place.copy(at), turn.setFromAxisAngle(UP, yawOf(span)), one));
      }
    }
    for (const [mesh, count] of [[this.#spikes, spikes], [this.#blocks, blocks], [this.#signs, signs]] as const) {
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
    for (const { body } of this.#rows.values()) this.#physics.removeRigidBody(body);
    this.#rows.clear();
    this.#strips.clear();
    this.object.removeFromParent();
    this.#signs.material.map?.dispose();
    for (const mesh of [this.#spikes, this.#blocks, this.#signs]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

/** About the vertical, for a thing whose length is its x axis. */
const yawOf = ({ tx, tz }: Span): number => Math.atan2(-tx, -tz);
