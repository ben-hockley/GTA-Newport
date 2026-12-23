/** A box on a straight course through some street furniture, to see it break. */
import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three/webgpu';
import type { CameraRig, Drivable, InputState, Transform } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { createPhysicsWorld } from '../../engine/physics.ts';
import { settings } from '../../engine/settings.ts';
import { GameWorld } from '../../engine/world.ts';
import { Breakables } from '../../world/props/breakables.ts';
import type { PropField } from '../../world/props/field.ts';

const SIZE = { x: 0.9, y: 0.6, z: 2.1 };

export interface Crash {
  car: Mesh;
  step: () => void;
  world: GameWorld;
  breakables: Breakables;
}

/** Sends a 1.3 tonne box from `from` along -z at `speed` metres per second. */
export async function crash(field: PropField, from: Vector3, speed: number): Promise<Crash> {
  const physics = await createPhysicsWorld();
  const world = new GameWorld({ physics, scene: new Scene(), settings, camera: { camera: new PerspectiveCamera() } as unknown as CameraRig, input: {} as InputState });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(300, 1, 300).setTranslation(0, from.y - 1, 0).setCollisionGroups(collisionGroups('static')));
  const breakables = new Breakables(world, field);

  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(from.x, from.y + SIZE.y + 0.02, from.z).setLinvel(0, 0, -speed).enabledRotations(false, true, false));
  physics.createCollider(RAPIER.ColliderDesc.cuboid(SIZE.x, SIZE.y, SIZE.z).setMass(1300).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(collisionGroups('vehicles')), body);
  const place = { position: new Vector3(), rotation: new Quaternion() } satisfies Transform;
  const entity = world.createEntity();
  const drivable: Drivable = {
    get speed() {
      return -body.linvel().z;
    },
    locked: false,
    occupants: [world.player],
    setControls: () => undefined,
  };
  world.attach(entity, 'transform', place);
  world.attach(entity, 'drivable', drivable);

  const car = new Mesh(new BoxGeometry(SIZE.x * 2, SIZE.y * 2, SIZE.z * 2), new MeshStandardMaterial({ color: 0x23456b, roughness: 0.35 }));
  car.castShadow = true;
  const step = (): void => {
    place.position.copy(body.translation());
    place.rotation.copy(body.rotation());
    breakables.fixedUpdate(physics.timestep, place.position);
    physics.step();
    car.position.copy(body.translation());
    car.quaternion.copy(body.rotation());
  };
  return { car, step, world, breakables };
}
