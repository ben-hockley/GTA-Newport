import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import type { System, World } from '../../../engine/contracts.ts';
import { type Lamp, lamps } from '../../../engine/lamps.ts';
import { collisionGroups } from '../../../engine/layers.ts';
import { SystemOrder, systems } from '../../../engine/registry.ts';
import { river } from '../../water/index.ts';
import { Landmark } from './landmark.ts';
import { loadModel, type Model } from './load.ts';
import { Looks } from './looks.ts';
import { type LandmarkPlace, PLACES, turnOf } from './places.ts';
import { lanterns } from './shapes.ts';

const UP = new Vector3(0, 1, 0);

/** The buildings and structures of the centre that everybody knows. See docs/centre.md. */
class Landmarks implements System {
  #world: World | undefined;
  #looks: Looks | undefined;
  /** Draws nothing itself, but still casts a shadow. */
  readonly #unseen = new MeshBasicNodeMaterial({ name: 'landmark-shadow', colorWrite: false, depthWrite: false });
  readonly #shown: Landmark[] = [];
  readonly #bodies: RigidBody[] = [];
  readonly #lamps: Lamp[] = [];
  readonly #undo: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const looks = new Looks();
    this.#looks = looks;
    this.#undo.push(world.events.on('timeChanged', ({ hours }) => {
      looks.dark.value = Math.min(1, Math.max(0, hours < 12 ? 8 - hours : hours - 16.5));
    }));
    await Promise.all(PLACES.map(async (place) => {
      const model = await loadModel(place.id);
      this.#makeSolid(world, place, model.solid);
      this.#light(place, model);
      for (const pier of place.piers ?? []) {
        const { x, z } = onto(place, pier.x, 0, pier.z);
        this.#undo.push(river.addPier({ ...pier, x, z }));
      }
      const landmark = await Landmark.make(place, model.levels, looks, this.#unseen);
      this.#shown.push(landmark);
      world.scene.add(landmark.object);
    }));
  }

  update(): void {
    const eye = this.#world?.camera.camera.position;
    if (eye) for (const landmark of this.#shown) landmark.update(eye);
  }

  #makeSolid({ physics }: World, { at: [x, y, z], faces, surface }: LandmarkPlace, { points, index }: Model['solid']): void {
    const half = turnOf(faces) / 2;
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }));
    body.userData = { surface };
    physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
    this.#bodies.push(body);
  }

  #light(place: LandmarkPlace, { levels: [first = []] }: Model): void {
    if (!place.lamp) return;
    for (const [x, y, z] of lanterns(first)) {
      const at = onto(place, x, y - 0.25, z);
      this.#lamps.push(lamps.add({ position: [at.x, at.y, at.z], shadows: false, angle: 1.35, ...place.lamp }));
    }
  }

  dispose(): void {
    for (const undo of this.#undo) undo();
    for (const lamp of this.#lamps) lamps.remove(lamp);
    for (const body of this.#bodies) this.#world?.physics.removeRigidBody(body);
    for (const landmark of this.#shown) landmark.dispose();
    this.#unseen.dispose();
    this.#looks?.dispose();
  }
}

/** From a model's own metres to the world's. */
const onto = ({ at, faces }: LandmarkPlace, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyAxisAngle(UP, turnOf(faces)).add(new Vector3(...at));

systems.register({ id: 'world/landmarks/centre', order: SystemOrder.world + 55, create: () => new Landmarks() });
