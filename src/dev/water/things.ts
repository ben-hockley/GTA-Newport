/** Things to throw into the river, and stand-ins for bridge piers until the landmark bridges are built. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { BoxGeometry, type BufferGeometry, CapsuleGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardNodeMaterial, type Object3D, Shape } from 'three/webgpu';
import { collisionGroups, type LayerName } from '../../engine/layers.ts';
import { river } from '../../world/water/index.ts';

export interface Thing {
  readonly object: Object3D;
  readonly body: RigidBody;
}

export const KINDS = ['car', 'person', 'crate'] as const;
export type Kind = (typeof KINDS)[number];

const paint = new MeshStandardNodeMaterial({ color: 0x7c2a22, roughness: 0.35, metalness: 0.1 });
const inside = new MeshStandardNodeMaterial({ color: 0x3b3a38, roughness: 0.9 });
/** Nothing like the river's colour, so that a wet floor would show. */
const mat = new MeshStandardNodeMaterial({ color: 0x8a9a1e, roughness: 0.95 });
const rubber = new MeshStandardNodeMaterial({ color: 0x141414, roughness: 0.9 });
const cloth = new MeshStandardNodeMaterial({ color: 0x2f4256, roughness: 0.9 });
const wood = new MeshStandardNodeMaterial({ color: 0x8a7350, roughness: 0.85 });
const stone = new MeshStandardNodeMaterial({ color: 0x8a8272, roughness: 0.9 });

function part(object: Group, material: MeshStandardNodeMaterial, geometry: BufferGeometry, x = 0, y = 0, z = 0): void {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  object.add(mesh);
}

/** Open at the windows, so that water inside would show. */
function car(): Group {
  const object = new Group();
  part(object, mat, new BoxGeometry(1.66, 0.06, 4.1), 0, -0.45, 0);
  for (const side of [-0.85, 0.85]) part(object, paint, new BoxGeometry(0.08, 0.72, 4.2), side, -0.12, 0);
  part(object, paint, new BoxGeometry(1.74, 0.08, 1.15), 0, 0.22, -1.52);
  part(object, paint, new BoxGeometry(1.74, 0.08, 0.7), 0, 0.22, 1.75);
  for (const end of [-2.08, 2.08]) part(object, paint, new BoxGeometry(1.74, 0.66, 0.08), 0, -0.13, end);
  part(object, paint, new BoxGeometry(1.6, 0.05, 1.7), 0, 0.72, 0.25);
  for (const side of [-0.78, 0.78]) for (const z of [-0.85, 0.3, 1.3]) part(object, paint, new BoxGeometry(0.06, 0.56, 0.08), side, 0.46, z);
  for (const side of [-0.42, 0.42]) {
    part(object, inside, new BoxGeometry(0.55, 0.15, 0.55), side, -0.2, 0);
    part(object, inside, new BoxGeometry(0.55, 0.65, 0.12), side, 0.08, 0.32);
  }
  for (const side of [-0.82, 0.82]) for (const z of [-1.35, 1.35]) part(object, rubber, new CylinderGeometry(0.32, 0.32, 0.22, 20).rotateZ(Math.PI / 2), side, -0.42, z);
  return object;
}

export function drop(physics: PhysicsWorld, kind: Kind, at: { x: number; y: number; z: number }, velocity: { x: number; y: number; z: number }): Thing {
  const object = kind === 'car' ? car() : new Group();
  if (kind === 'person') part(object, cloth, new CapsuleGeometry(0.22, 1.25, 6, 14));
  if (kind === 'crate') part(object, wood, new BoxGeometry(0.8, 0.8, 0.8));
  const body = physics.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinvel(velocity.x, velocity.y, velocity.z).setAngvel({ x: 0.3, y: 0.2, z: 0.15 }).setCcdEnabled(true),
  );
  const [shape, mass, layer]: [RAPIER.ColliderDesc, number, LayerName] =
    kind === 'car'
      ? [RAPIER.ColliderDesc.cuboid(0.89, 0.6, 2.12).setTranslation(0, 0.12, 0), 1250, 'vehicles']
      : kind === 'person'
        ? [RAPIER.ColliderDesc.capsule(0.625, 0.22), 78, 'ragdolls']
        : [RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4), 210, 'projectiles'];
  physics.createCollider(shape.setMass(mass).setFriction(0.8).setCollisionGroups(collisionGroups(layer)), body);
  return { object, body };
}

/** Two rows of piers where Newport Bridge crosses. */
export function createPiers(): Group {
  const object = new Group();
  const [width, length] = [4, 15];
  const outline = new Shape();
  const [r, straight] = [width / 2, length / 2 - width / 2];
  outline.absarc(0, straight, r, 0, Math.PI, false);
  outline.absarc(0, -straight, r, Math.PI, 2 * Math.PI, false);
  for (const x of [80, 130]) {
    const geometry = new ExtrudeGeometry(outline, { depth: 15, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2);
    part(object, stone, geometry, x, -11.5, 0);
    river.addPier({ x, z: 0, width, length });
  }
  return object;
}
