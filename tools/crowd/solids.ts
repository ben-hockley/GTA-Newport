/** Reads the triangles back out of everything solid in the physics world, whoever put it there. */
import RAPIER, { type Collider, type Shape, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import { Area } from '../../src/ai/crowd/grid.ts';
import { Layer } from '../../src/engine/layers.ts';
import type { Ground } from './tile.ts';

/** Metres of a cell in which triangles are looked up. */
const CELL = 16;
/** The upward part of the normal of the steepest ground that people walk on. */
const WALKABLE = 0.72;

interface Mesh {
  points: ArrayLike<number>;
  index: ArrayLike<number>;
}

const BOX_INDEX = [0, 1, 3, 0, 3, 2, 4, 7, 5, 4, 6, 7, 0, 5, 1, 0, 4, 5, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];

function boxOf(x: number, y: number, z: number): Mesh {
  const points: number[] = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) points.push(i * x, j * y, k * z);
  return { points, index: BOX_INDEX };
}

/** Round things as boxes with eight sides. */
function postOf(radius: number, half: number): Mesh {
  const points: number[] = [];
  const index: number[] = [];
  for (const y of [-half, half]) for (let i = 0; i < 8; i++) points.push(Math.cos((i * Math.PI) / 4) * radius, y, -Math.sin((i * Math.PI) / 4) * radius);
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    index.push(i, next, 8 + next, i, 8 + next, 8 + i);
    if (i > 0 && i < 7) index.push(0, next, i, 8, 8 + i, 8 + next);
  }
  return { points, index };
}

function meshesOf(shape: Shape): (Mesh & { at?: RAPIER.Vector; turn?: RAPIER.Rotation })[] {
  if (shape instanceof RAPIER.Cuboid) return [boxOf(shape.halfExtents.x, shape.halfExtents.y, shape.halfExtents.z)];
  if (shape instanceof RAPIER.Cylinder) return [postOf(shape.radius, shape.halfHeight)];
  if (shape instanceof RAPIER.Capsule) return [postOf(shape.radius, shape.halfHeight + shape.radius)];
  if (shape instanceof RAPIER.Ball) return [boxOf(shape.radius, shape.radius, shape.radius)];
  if (shape instanceof RAPIER.TriMesh) return [{ points: shape.vertices, index: shape.indices }];
  if (shape instanceof RAPIER.ConvexPolyhedron) return shape.indices ? [{ points: shape.vertices, index: shape.indices }] : [];
  if (shape instanceof RAPIER.Compound) {
    return shape.shapes.flatMap((part, i) => meshesOf(part).map((mesh) => {
      const [at, turn] = [shape.positions[i], shape.rotations[i]];
      return { ...mesh, ...(at && { at }), ...(turn && { turn }) };
    }));
  }
  return [];
}

export interface Reading {
  /** What a triangle is to walk on, from its middle and what its body says that it is. */
  areaOf: (x: number, y: number, z: number, surface: string | undefined) => number;
  /** The heights of the open ground, which is not made of triangles. */
  heightAt: (x: number, z: number) => number;
}

export class SolidReader {
  readonly #reading: Reading;
  readonly #cells = new Map<string, Ground>();

  constructor(reading: Reading) {
    this.#reading = reading;
  }

  /** Takes in every collider that stays where it is. Call `forget` before the next place. */
  read(physics: PhysicsWorld, limits: readonly [minX: number, minZ: number, maxX: number, maxZ: number]): void {
    this.#cells.clear();
    physics.forEachCollider((collider) => {
      const layer = collider.collisionGroups() >>> 16;
      if (!(layer & Layer.static) || collider.isSensor() || !collider.isEnabled()) return;
      this.#take(collider, limits);
    });
  }

  #take(collider: Collider, [minX, minZ, maxX, maxZ]: Parameters<SolidReader['read']>[1]): void {
    const { shape } = collider;
    if (shape instanceof RAPIER.Heightfield) return;
    const body = collider.parent();
    const surface = (body?.userData as { surface?: string } | undefined)?.surface;
    // Streaming gives the buildings no body. Nobody walks on their roofs.
    const building = body === null;
    const place = new Vector3().copy(collider.translation());
    const turned = new Quaternion().copy(collider.rotation());
    const [turn, normal, side] = [new Quaternion(), new Vector3(), new Vector3()];
    const points = [new Vector3(), new Vector3(), new Vector3()] as const;
    const [a, b, c] = points;
    for (const { points: from, index, at, turn: own } of meshesOf(shape)) {
      turn.identity();
      if (own) turn.copy(own);
      for (let i = 0; i < index.length; i += 3) {
        points.forEach((point, k) => {
          const v = (index[i + k] ?? 0) * 3;
          point.set(from[v] ?? 0, from[v + 1] ?? 0, from[v + 2] ?? 0);
          if (own) point.applyQuaternion(turn);
          if (at) point.add(at);
          point.applyQuaternion(turned).add(place);
        });
        const [x0, x1, z0, z1] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x), Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
        if (x1 < minX || x0 > maxX || z1 < minZ || z0 > maxZ) continue;
        normal.subVectors(b, a).cross(side.subVectors(c, a)).normalize();
        // Meshes from other tools may be wound either way round, so only the slope counts.
        const flat = Math.abs(normal.y) > WALKABLE;
        const area = !flat || building ? 0 : this.#reading.areaOf((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, surface);
        for (let cx = Math.floor(Math.max(x0, minX) / CELL); cx <= Math.floor(Math.min(x1, maxX) / CELL); cx++) {
          for (let cz = Math.floor(Math.max(z0, minZ) / CELL); cz <= Math.floor(Math.min(z1, maxZ) / CELL); cz++) {
            const cell = this.#cell(cx, cz);
            cell.corners.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
            cell.areas.push(area);
          }
        }
      }
    }
  }

  #cell(x: number, z: number): Ground {
    const key = `${String(x)},${String(z)}`;
    let cell = this.#cells.get(key);
    if (!cell) this.#cells.set(key, (cell = { corners: [], areas: [] }));
    return cell;
  }

  /** Everything within these limits, with the open ground. A triangle may come more than once, which does no harm. */
  within([minX, minZ, maxX, maxZ]: Parameters<SolidReader['read']>[1]): Ground {
    const found: Ground = { corners: [], areas: [] };
    for (let x = Math.floor(minX / CELL); x <= Math.floor(maxX / CELL); x++) {
      for (let z = Math.floor(minZ / CELL); z <= Math.floor(maxZ / CELL); z++) {
        const cell = this.#cells.get(`${String(x)},${String(z)}`);
        if (!cell) continue;
        for (const value of cell.corners) found.corners.push(value);
        for (const value of cell.areas) found.areas.push(value);
      }
    }
    const { heightAt } = this.#reading;
    for (let x = Math.floor(minX); x < maxX; x++) {
      for (let z = Math.floor(minZ); z < maxZ; z++) {
        const [nw, ne, sw, se] = [heightAt(x, z), heightAt(x + 1, z), heightAt(x, z + 1), heightAt(x + 1, z + 1)];
        const steep = Math.hypot((nw + sw - ne - se) / 2, (nw + ne - sw - se) / 2) > Math.tan(Math.acos(WALKABLE));
        found.corners.push(x, nw, z, x, sw, z + 1, x + 1, se, z + 1, x, nw, z, x + 1, se, z + 1, x + 1, ne, z);
        found.areas.push(steep ? 0 : Area.open, steep ? 0 : Area.open);
      }
    }
    return found;
  }
}
