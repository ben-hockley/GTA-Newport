import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { type Material, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import type { StreamedChunk, System, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type LandmarksMeta, readLandmarks } from '../districts/built.ts';
import { loadBuilt, loadPlaces, WITH_LANDMARKS } from '../districts/files.ts';
import { Nearby } from '../districts/nearby.ts';
import { release, Stage } from '../districts/stage.ts';
import { Warm } from '../districts/warm.ts';
import type { Area } from '../streaming/grid.ts';
import { streaming, type Unload } from '../streaming/index.ts';
import { river } from '../water/index.ts';
import { type Built, gather, limits, type District, type Point } from './gather.ts';
import { geometryOf, Landmarks } from './landmark.ts';
import { Looks } from './looks.ts';
import { type LandmarkPlace, toWorld, turnOf } from './places.ts';
import type { Solid } from './read.ts';
import { batches, type Part } from './shapes.ts';
import { drawn, keyOf } from './slots.ts';
import { prepareLandmarks } from './workshop.ts';

const UP = new Vector3(0, 1, 0);

/** The landmarks of a district while someone is near it. */
interface Loaded {
  landmarks: Landmarks;
  solids: { solid: Solid; area: Area; /** Chunks that need it. */ users: number; body: RigidBody | undefined }[];
  lamps: Lamp[];
  /** Its meshes are on the graphics card. */
  shown: boolean;
  callOff: () => void;
}

/** A district's landmarks as they are always in memory. */
interface Known {
  id: string;
  places: readonly LandmarkPlace[];
  area: Area;
}

/** The buildings and structures that everybody knows. See docs/districts.md. */
class DistrictLandmarks implements System {
  readonly #looks = new Looks();
  /** Draws nothing itself, but still casts a shadow. */
  readonly #unseen = new MeshBasicNodeMaterial({ name: 'landmark-shadow', colorWrite: false, depthWrite: false });
  readonly #stage = new Stage();
  readonly #warm = new Warm();
  #world: World | undefined;
  #known: Known[] = [];
  #nearby: Nearby<Loaded> | undefined;
  /** The simplest level of every landmark. */
  #far: Landmarks | undefined;
  /** The district of each landmark in `#far`. */
  #owner: number[] = [];
  readonly #hidden = (landmark: number): boolean => this.#nearby?.get(this.#owner[landmark] ?? -1)?.shown ?? false;
  readonly #undo: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const looks = this.#looks;
    this.#undo.push(world.events.on('timeChanged', ({ hours }) => {
      looks.dark.value = Math.min(1, Math.max(0, hours < 12 ? 8 - hours : hours - 16.5));
    }));
    const files = await Promise.all(WITH_LANDMARKS.map(async (id) => ({ id, places: await loadPlaces(id), file: await loadBuilt(id, 'landmarks') })));
    const built: Built[] = [];
    const slots = new Set<string>();
    files.forEach(({ id, places, file }, i) => {
      const { area, models } = file.meta as LandmarksMeta;
      this.#known.push({ id, places, area });
      for (const own of models) for (const slot of own.slots) slots.add(slot);
      const simplest = readLandmarks(file);
      for (const place of places) {
        built.push({ place, levels: [simplest.get(place.model) ?? []] });
        this.#owner.push(i);
        for (const pier of place.piers ?? []) {
          const { x, z } = onto(place, pier.x, 0, pier.z);
          this.#undo.push(river.addPier({ ...pier, x, z }));
        }
      }
    });
    if (built.length > 0) {
      this.#far = await Landmarks.make(gather(built, true), looks, this.#unseen);
      world.scene.add(this.#far.object);
    }
    await this.#prepare(world, slots);

    const nearby = new Nearby<Loaded>(this.#known.map((known) => ({
      area: known.area,
      load: () => this.#load(world, known),
      drop: (loaded) => { this.#drop(loaded); },
    })));
    this.#nearby = nearby;
    const arrive = async (x: number, z: number): Promise<void> => {
      await nearby.arrive(x, z);
      this.#stage.rush();
    };
    streaming.addArrival(arrive);
    streaming.addSource({ load: (chunk) => this.#makeSolid(world, chunk) });
    const { x, z } = world.camera.camera.position;
    await arrive(x, z);
  }

  /** Every material that a landmark uses, before play starts. Murals have large pictures, so they come with their district. */
  async #prepare(world: World, slots: ReadonlySet<string>): Promise<void> {
    const wanted = new Map([...slots].flatMap((slot) => [0, 1, 2].map((level) => [keyOf(drawn(slot, level)), { slot, level }] as const)));
    await Promise.all([...wanted.values()].map(async ({ slot, level }) => {
      const look = drawn(slot, level);
      if (look.kind === 'mural') return;
      const part: Part = { slot, position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6), index: new Uint32Array(3) };
      const material: Material = await this.#looks.get(look);
      for (const { batch } of batches([part], level).values()) this.#warm.add(material, geometryOf(batch, true), false);
    }));
    world.scene.add(this.#warm.group);
  }

  async #load(world: World, { id, places }: Known): Promise<Loaded> {
    const district = await prepareLandmarks(places);
    const landmarks = await Landmarks.make(district.gathered, this.#looks, this.#unseen);
    landmarks.object.name = `landmarks ${id}`;
    const { meshes } = landmarks;
    world.scene.add(landmarks.object);
    const loaded: Loaded = { landmarks, lamps: this.#light(places, district), solids: district.solids.map((solid, i) => ({ solid, area: areaOf(solid, places[i]), users: 0, body: undefined })), shown: false, callOff: () => undefined };
    loaded.callOff = this.#stage.add(meshes, () => {
      for (const mesh of meshes) release(mesh);
      loaded.shown = true;
    });
    return loaded;
  }

  #light(places: readonly LandmarkPlace[], { lanterns }: District): Lamp[] {
    return places.flatMap((place, i) => {
      const { lamp } = place;
      return lamp ? (lanterns[i] ?? []).map(([x, y, z]: Point) => lamps.add({ position: onto(place, x, y - 0.25, z).toArray(), shadows: false, angle: 1.35, ...lamp })) : [];
    });
  }

  #drop({ landmarks, solids, lamps: own, callOff }: Loaded): void {
    callOff();
    landmarks.dispose();
    for (const lamp of own) lamps.remove(lamp);
    for (const { body } of solids) if (body) this.#world?.physics.removeRigidBody(body);
  }

  /** A landmark is solid while one of the chunks that it reaches into is loaded. */
  async #makeSolid(world: World, { minX, minZ, size }: StreamedChunk): Promise<Unload | undefined> {
    const nearby = this.#nearby;
    const touches = ({ minX: x0, minZ: z0, maxX: x1, maxZ: z1 }: Area): boolean => x1 > minX && x0 < minX + size && z1 > minZ && z0 < minZ + size;
    const here = this.#known.flatMap(({ area }, i) => (touches(area) ? [i] : []));
    if (!nearby || here.length === 0) return undefined;
    const used: Loaded['solids'] = [];
    const loaded = await Promise.all(here.map((i) => nearby.hold(i)));
    loaded.forEach((district, k) => {
      district?.solids.forEach((own, i) => {
        const place = this.#known[here[k] ?? 0]?.places[i];
        if (!place || !touches(own.area)) return;
        own.users++;
        own.body ??= bodyOf(world, place, own.solid);
        used.push(own);
      });
    });
    return () => {
      for (const own of used) {
        if (--own.users > 0 || !own.body) continue;
        world.physics.removeRigidBody(own.body);
        own.body = undefined;
      }
      for (const i of here) nearby.release(i);
    };
  }

  update(): void {
    const [world, nearby] = [this.#world, this.#nearby];
    if (!world || !nearby) return;
    const { camera } = world.camera;
    nearby.update(camera.position, world.get(world.player, 'transform')?.position ?? camera.position);
    this.#stage.update();
    this.#warm.update();
    this.#far?.update(camera, this.#hidden);
    for (let i = 0; i < this.#known.length; i++) {
      const loaded = nearby.get(i);
      if (loaded?.shown) loaded.landmarks.update(camera);
    }
  }

  dispose(): void {
    for (const undo of this.#undo) undo();
    this.#nearby?.dispose();
    this.#far?.dispose();
    this.#warm.dispose();
    this.#unseen.dispose();
    this.#looks.dispose();
  }
}

function bodyOf({ physics }: World, { at: [x, y, z], faces, surface }: LandmarkPlace, { points, index }: Solid): RigidBody {
  const half = turnOf(faces) / 2;
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }));
  body.userData = { surface };
  physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
  return body;
}

function areaOf({ points }: Solid, place: LandmarkPlace | undefined): Area {
  const [low, high] = limits(place ? toWorld({ position: points.slice() }, place).position : points);
  return { minX: low[0], minZ: low[2], maxX: high[0], maxZ: high[2] };
}

/** From a model's own metres to the world's. */
const onto = ({ at, faces }: LandmarkPlace, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyAxisAngle(UP, turnOf(faces)).add(new Vector3(...at));

systems.register({ id: 'world/landmarks', order: SystemOrder.world + 55, create: () => new DistrictLandmarks() });
