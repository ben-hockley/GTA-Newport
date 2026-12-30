/** The test track: a wide tarmac pad with something to try in every corner. North is -z. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BoxGeometry, type BufferGeometry, Color, ConeGeometry, DynamicDrawUsage, InstancedMesh, Mesh, MeshStandardNodeMaterial, Object3D, PlaneGeometry, RingGeometry, Vector3,
} from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { InterpolatedTransform } from '../../engine/interpolation.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { materials, type MaterialName } from '../../engine/materials.ts';

type Surface = 'asphalt' | 'paving' | 'concrete' | 'grass';
/** Corners of a side view, as z and y. It must bulge outwards everywhere. */
type Profile = readonly (readonly [z: number, y: number])[];

interface Piece {
  readonly surface: Surface;
  readonly material: MaterialName;
  readonly west: number;
  readonly east: number;
  readonly profile: Profile;
}

export const START = { x: 0, y: 0, z: 100, heading: 0 } as const;
const KERB = 0.12;
const LOOSE = collisionGroups('projectiles');
const SOLID = collisionGroups('static');

const block = (north: number, south: number, top: number, bottom = -0.5): Profile => [[north, bottom], [north, top], [south, top], [south, bottom]];
const tarmac = { surface: 'asphalt', material: 'asphalt' } as const;
const slabs = { surface: 'paving', material: 'paving-slabs' } as const;
const concrete = { surface: 'concrete', material: 'concrete-ground' } as const;
const hill = { ...tarmac, material: 'asphalt-worn', west: 46, east: 60 } as const;
const hump: Profile = [[-1.9, 0], [-1, 0.075], [1, 0.075], [1.9, 0]];
const shifted = (profile: Profile, z: number): Profile => profile.map(([pz, y]) => [pz + z, y]);

const PIECES: readonly Piece[] = [
  { ...tarmac, west: -150, east: 150, profile: block(-220, 130, 0) },
  // All around, a finger's width lower.
  { surface: 'grass', material: 'grass', west: -600, east: 600, profile: block(-700, 600, -0.03) },
  // The hill: 15% up, 22% down.
  { ...hill, profile: [[20, 6], [60, 0], [20, 0]] },
  { ...hill, profile: block(2, 20, 6, 0) },
  { ...hill, profile: [[-25.3, 0], [2, 6], [2, 0]] },
  // The jump.
  { ...concrete, west: 82, east: 90, profile: [[0, 1.9], [13, 0], [0, 0]] },
  // A street with kerbs and humps.
  { ...slabs, west: -48, east: -44.65, profile: block(-80, 70, KERB) },
  { ...concrete, west: -44.65, east: -44.5, profile: block(-80, 70, KERB) },
  { ...concrete, west: -37.5, east: -37.35, profile: block(-80, 70, KERB) },
  { ...slabs, west: -37.35, east: -34, profile: block(-80, 70, KERB) },
  { ...tarmac, west: -44.4, east: -37.6, profile: shifted(hump, 30) },
  { ...tarmac, west: -44.4, east: -37.6, profile: shifted(hump, -10) },
  // Ledges of 15, 20 and 25 cm.
  { ...concrete, west: -78, east: -70, profile: block(18, 30, 0.15) },
  { ...concrete, west: -78, east: -70, profile: block(-22, -10, 0.2) },
  { ...concrete, west: -78, east: -70, profile: block(-62, -50, 0.25) },
  // A wall to hit.
  { surface: 'concrete', material: 'concrete-cast', west: 100, east: 140, profile: block(-150.5, -150, 1) },
];

/** Barriers all around the pad, with gaps to drive out on to the grass. They also show how fast you go. */
const BARRIER = { length: 3, gap: 1.2, height: 0.8, width: 0.45 } as const;
const PAD = { west: -148, east: 148, north: -218, south: 128 };
/** Metres between the joints of the pad. */
const JOINTS = 20;
const CONES = 12;
const CONE_GAP = 18;
const SKID_PAD = { x: -90, z: -150, radii: [18, 30, 45] } as const;

function solidOf({ west, east, profile }: Piece): Vector3[] {
  return profile.flatMap(([z, y]) => [new Vector3(west, y, z), new Vector3(east, y, z)]);
}

/** Thin paint, flat on the ground. */
function paint(): BufferGeometry {
  const flat = (width: number, length: number, x: number, z: number, y = 0.008): BufferGeometry => new PlaneGeometry(width, length).rotateX(-Math.PI / 2).translate(x, y, z);
  const parts: BufferGeometry[] = SKID_PAD.radii.map((radius) => new RingGeometry(radius - 0.08, radius + 0.08, 96).rotateX(-Math.PI / 2).translate(SKID_PAD.x, 0.008, SKID_PAD.z));
  for (const x of [-6, 6]) parts.push(flat(0.12, 300, x, -40));
  // Distance marks for braking.
  for (let z = 80; z > -190; z -= 10) parts.push(flat(z % 50 === 0 ? 3 : 1.2, 0.12, z % 50 === 0 ? 8.5 : 7.6, z));
  for (let z = 64; z > -78; z -= 9) parts.push(flat(0.1, 3, -41, z));
  for (let x = PAD.west + 8; x < PAD.east; x += JOINTS) parts.push(flat(0.09, PAD.south - PAD.north, x, (PAD.north + PAD.south) / 2, 0.004));
  for (let z = PAD.north + 8; z < PAD.south; z += JOINTS) parts.push(flat(PAD.east - PAD.west, 0.09, 0, z, 0.004));
  parts.push(flat(12, 0.4, 0, START.z - 3));
  // On the ramp's start and the hill's foot, so that they can be seen from afar.
  for (const [west, east, z] of [[82, 90, 13.6], [46, 60, 60.6]] as const) parts.push(flat(east - west, 0.5, (west + east) / 2, z));
  return mergeGeometries(parts);
}

/** Where the barriers stand, as x, z and whether they run north to south. */
function barriers(): (readonly [x: number, z: number, along: boolean])[] {
  const step = BARRIER.length + BARRIER.gap;
  const spots: (readonly [number, number, boolean])[] = [];
  for (let x = PAD.west; x <= PAD.east; x += step) for (const z of [PAD.north, PAD.south]) if (Math.abs(x) > 12) spots.push([x, z, false]);
  for (let z = PAD.north + step; z < PAD.south; z += step) for (const x of [PAD.west, PAD.east]) if (Math.abs(z) > 12) spots.push([x, z, true]);
  return spots;
}

class Cone extends InterpolatedTransform {
  readonly body: RigidBody;
  readonly home: Vector3;

  constructor(physics: PhysicsWorld, home: Vector3) {
    super();
    this.home = home;
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(home.x, home.y, home.z).setLinearDamping(0.3).setAngularDamping(0.8));
    // A foot and a tip. Light, so that it flies.
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.03, 0.2).setTranslation(0, 0.03, 0).setMass(2.4).setCollisionGroups(LOOSE), this.body);
    physics.createCollider(RAPIER.ColliderDesc.cone(0.33, 0.14).setTranslation(0, 0.36, 0).setMass(1.2).setCollisionGroups(LOOSE), this.body);
    this.snap(home, this.rotation);
  }

  reset(): void {
    this.body.setTranslation(this.home, true);
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.snap(this.home, { x: 0, y: 0, z: 0, w: 1 });
  }
}

export class Course implements System {
  #cones: Cone[] = [];
  #drawn: InstancedMesh | undefined;
  readonly #at = new Object3D();

  async init(world: World): Promise<void> {
    const kinds = new Map<MaterialName, BufferGeometry[]>();
    for (const piece of PIECES) {
      const corners = solidOf(piece);
      const collider = RAPIER.ColliderDesc.convexHull(Float32Array.from(corners.flatMap(({ x, y, z }) => [x, y, z])));
      if (!collider) throw new Error('A piece of the track has no volume');
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      body.userData = { surface: piece.surface };
      world.physics.createCollider(collider.setCollisionGroups(SOLID), body);
      kinds.set(piece.material, [...(kinds.get(piece.material) ?? []), new ConvexGeometry(corners)]);
    }
    for (const [name, shapes] of kinds) {
      const mesh = new Mesh(mergeGeometries(shapes), await materials.get(name, { mapping: 'world', grime: 0.5 }));
      mesh.receiveShadow = mesh.castShadow = true;
      world.scene.add(mesh);
    }
    const spots = barriers();
    const blocks = new InstancedMesh(new BoxGeometry(BARRIER.width, BARRIER.height, BARRIER.length), new MeshStandardNodeMaterial({ roughness: 0.7 }), spots.length);
    const [red, pale] = [new Color(0x9c2a1c), new Color(0xb9b7ae)];
    const walls = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    spots.forEach(([x, z, along], i) => {
      this.#at.position.set(x, BARRIER.height / 2, z);
      this.#at.rotation.set(0, along ? 0 : Math.PI / 2, 0);
      this.#at.updateMatrix();
      blocks.setMatrixAt(i, this.#at.matrix);
      blocks.setColorAt(i, i % 4 < 2 ? red : pale);
      world.physics.createCollider(RAPIER.ColliderDesc.cuboid(BARRIER.width / 2, BARRIER.height / 2, BARRIER.length / 2).setTranslation(x, BARRIER.height / 2, z).setRotation(this.#at.quaternion).setCollisionGroups(SOLID), walls);
    });
    blocks.castShadow = blocks.receiveShadow = true;
    blocks.frustumCulled = false;
    world.scene.add(blocks);
    const white = new MeshStandardNodeMaterial({ color: 0xc9c7bd, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const lines = new Mesh(paint(), white);
    lines.receiveShadow = true;
    world.scene.add(lines);

    const shape = mergeGeometries([new ConeGeometry(0.14, 0.66, 14).translate(0, 0.38, 0), new BoxGeometry(0.4, 0.05, 0.4).translate(0, 0.03, 0)]);
    this.#drawn = new InstancedMesh(shape, new MeshStandardNodeMaterial({ color: 0xd8480f, roughness: 0.6 }), CONES);
    this.#drawn.instanceMatrix.setUsage(DynamicDrawUsage);
    this.#drawn.castShadow = true;
    this.#drawn.frustumCulled = false;
    world.scene.add(this.#drawn);
    this.#cones = Array.from({ length: CONES }, (_, i) => new Cone(world.physics, new Vector3(0, 0, 50 - i * CONE_GAP)));
  }

  fixedUpdate(): void {
    for (const cone of this.#cones) cone.record(cone.body.translation(), cone.body.rotation());
  }

  update(_dt: number, alpha: number): void {
    this.#cones.forEach((cone, i) => {
      cone.apply(this.#at, alpha);
      this.#at.updateMatrix();
      this.#drawn?.setMatrixAt(i, this.#at.matrix);
    });
    if (this.#drawn) this.#drawn.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    for (const cone of this.#cones) cone.reset();
  }

  dispose(): void {
    // The page goes with it.
  }
}
