/** Small boats that lie in the Usk. They rise and fall with the tide, and at low water they sit in the mud. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Group, Object3D } from 'three/webgpu';
import { collisionGroups } from '../../../engine/layers.ts';
import type { HeightField } from '../../terrain/heights.ts';
import { loadModel } from '../load.ts';
import type { BridgeLooks } from '../transporter/looks.ts';
import { Copies } from '../transporter/piece.ts';

export const BOATS = ['boat-cabin', 'boat-launch', 'boat-dinghy'] as const;
/** Half its width and half its length. */
const HULLS: Record<(typeof BOATS)[number], readonly [number, number]> = { 'boat-cabin': [1.15, 3.4], 'boat-launch': [0.98, 2.9], 'boat-dinghy': [0.75, 2.2] };

export interface Mooring {
  readonly boat: (typeof BOATS)[number];
  readonly x: number;
  readonly z: number;
  /** Where the bow points, in degrees clockwise from north. Most lie with the stream. */
  readonly faces: number;
}

export const MOORINGS: readonly Mooring[] = [
  { boat: 'boat-cabin', x: 179, z: 389, faces: 176 },
  { boat: 'boat-dinghy', x: 180.5, z: 402, faces: 190 },
  { boat: 'boat-launch', x: 178, z: 421, faces: 181 },
  { boat: 'boat-launch', x: 236, z: 228, faces: 338 },
  { boat: 'boat-cabin', x: 243, z: 254, faces: 334 },
  { boat: 'boat-dinghy', x: 256, z: 262, faces: 300 },
  { boat: 'boat-dinghy', x: 251, z: 268, faces: 344 },
  { boat: 'boat-launch', x: 130, z: 214, faces: 160 },
];

/** From its water line down to where the keel rests. */
const KEEL = 0.24;
/** Further away than this from all of them, they are not drawn. */
const SEEN = 420;

/** How high a boat's water line lies, and whether it is afloat. */
export function lie(water: number, mud: number): { y: number; afloat: boolean } {
  return water > mud + KEEL ? { y: water, afloat: true } : { y: mud + KEEL, afloat: false };
}

export class Moorings {
  readonly object = new Group();
  readonly #copies: readonly Copies[];
  readonly #boats: { copies: Copies; index: number; mud: number; tilt: number; body: RigidBody; mooring: Mooring }[] = [];
  readonly #place = new Object3D();
  readonly #physics: PhysicsWorld;

  private constructor(physics: PhysicsWorld, heights: HeightField, copies: readonly Copies[]) {
    this.#physics = physics;
    this.#copies = copies;
    this.object.name = 'moorings';
    this.object.add(...copies.map(({ object }) => object));
    BOATS.forEach((boat, kind) => {
      const own = copies[kind];
      if (!own) return;
      MOORINGS.filter((mooring) => mooring.boat === boat).forEach((mooring, index) => {
        const [halfWide, halfLong] = HULLS[boat];
        const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(mooring.x, 0, mooring.z).setRotation({ x: 0, y: Math.sin(this.#turn(mooring) / 2), z: 0, w: Math.cos(this.#turn(mooring) / 2) }));
        body.userData = { surface: 'metal' };
        physics.createCollider(RAPIER.ColliderDesc.cuboid(halfWide, 0.4, halfLong).setTranslation(0, 0.12, 0).setCollisionGroups(collisionGroups('static')), body);
        this.#boats.push({ copies: own, index, mud: heights.heightAt(mooring.x, mooring.z), tilt: index % 2 ? -0.09 : 0.11, body, mooring });
      });
    });
  }

  static async make(physics: PhysicsWorld, heights: HeightField, looks: BridgeLooks): Promise<Moorings> {
    const copies = await Promise.all(BOATS.map(async (boat) => Copies.make((await loadModel(`riverfront/${boat}`)).levels[0] ?? [], MOORINGS.filter((mooring) => mooring.boat === boat).length, looks)));
    return new Moorings(physics, heights, copies);
  }

  /** The bow is at the model's +z. */
  #turn({ faces }: Mooring): number {
    return ((180 - faces) * Math.PI) / 180;
  }

  /** In step with physics, whose world the boats' decks are in. */
  fixedUpdate(water: number): void {
    const at = { x: 0, y: 0, z: 0 };
    for (const { body, mud, mooring } of this.#boats) {
      at.x = mooring.x;
      at.y = lie(water, mud).y;
      at.z = mooring.z;
      body.setNextKinematicTranslation(at);
    }
  }

  update(eye: { readonly x: number; readonly z: number }, water: number, seconds: number): void {
    this.object.visible = Math.abs(eye.x - 200) < SEEN && Math.abs(eye.z - 310) < SEEN;
    if (!this.object.visible) return;
    const { position, rotation } = this.#place;
    this.#boats.forEach(({ copies, index, mud, tilt, mooring }, i) => {
      const { y, afloat } = lie(water, mud);
      const sway = afloat ? Math.sin(seconds * 0.9 + i * 1.7) : 0;
      position.set(mooring.x, y + sway * 0.03, mooring.z);
      // Aground it leans to one side.
      rotation.set(afloat ? sway * 0.012 : 0, this.#turn(mooring), afloat ? Math.sin(seconds * 1.15 + i) * 0.03 : tilt, 'YXZ');
      copies.set(index, this.#place);
    });
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const { body } of this.#boats) this.#physics.removeRigidBody(body);
    for (const copies of this.#copies) copies.dispose();
  }
}
