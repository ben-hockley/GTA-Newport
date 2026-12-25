import type { RigidBody } from '@dimforge/rapier3d-compat';
import { attribute, uniform, vec3 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, type Material, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import type { StreamedChunk, System, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { type MaterialName, materials } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { Chosen, type Range } from '../landmarks/chosen.ts';
import { type Area, chunkIndex } from '../streaming/grid.ts';
import { streaming, type Unload } from '../streaming/index.ts';
import { type Far, type Near, readFar, readNear, type Shape } from './built.ts';
import { loadBuilt, loadPlots, PLANNED } from './files.ts';
import { Nearby } from './nearby.ts';
import { addSolids } from './solid.ts';
import { type AnyMesh, discard, Stage } from './stage.ts';
import { Warm } from './warm.ts';
import type { Finish } from './works.ts';

/** Small things and flat things throw no shadow worth a draw call. */
const NO_SHADOW: readonly Finish[] = ['clear-glass', 'light-tube', 'lit-sign', 'render #b9b6a8', 'asphalt-worn'];

const dark = uniform(0);

function geometryOf({ position, normal, uv, index }: Shape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

const sample = (): BufferGeometry => geometryOf({ position: new Float32Array(9), normal: new Int16Array(12), uv: new Float32Array(6), index: new Uint32Array(3) });

/** The materials of ground and structures, each made once for all districts. */
class Finishes {
  readonly #own = new Map<Finish, Material>();

  async get(finish: Finish): Promise<Material> {
    if (finish !== 'clear-glass' && finish !== 'light-tube' && finish !== 'lit-sign') {
      const [name, color] = finish.split(' ');
      return materials.get(name as MaterialName, color === undefined ? undefined : { color });
    }
    const material = this.#own.get(finish) ?? make(finish);
    this.#own.set(finish, material);
    return material;
  }

  dispose(): void {
    // The others belong to the library.
    for (const material of this.#own.values()) material.dispose();
  }
}

function make(finish: 'clear-glass' | 'light-tube' | 'lit-sign'): Material {
  if (finish === 'clear-glass') {
    return new MeshStandardNodeMaterial({ name: 'district-glass', color: '#a9bcbc', transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.12, side: DoubleSide });
  }
  const material = new MeshStandardNodeMaterial({ name: `district-${finish}`, color: '#d8d8cc', roughness: 0.6 });
  const glow = new Color(finish === 'light-tube' ? '#fff3da' : '#f2ead2');
  material.emissiveNode = vec3(glow.r, glow.g, glow.b).mul(dark.mul(finish === 'light-tube' ? 2.6 : 1.7).add(finish === 'light-tube' ? 0.6 : 0.15));
  return material;
}

/** What is loaded of a district while someone is near it. */
interface Loaded {
  near: Near;
  meshes: AnyMesh[];
  lamps: Lamp[];
  /** Its meshes are on the graphics card. */
  shown: boolean;
  callOff: () => void;
}

/** The buildings of every district, the ground between them, and what is built nowhere else. See docs/districts.md. */
class Districts implements System {
  readonly #finishes = new Finishes();
  readonly #stage = new Stage();
  readonly #warm = new Warm();
  readonly #farMaterial = new MeshStandardNodeMaterial({ name: 'district-far', roughness: 0.92 });
  #world: World | undefined;
  #nearby: Nearby<Loaded> | undefined;
  readonly #far: Chosen[] = [];
  /** Which districts `#far` showed last. */
  #showing = '';
  #unsubscribe: (() => void) | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    const [plots, far] = await Promise.all([
      Promise.all(PLANNED.map(loadPlots)),
      Promise.all(PLANNED.map(async (id) => readFar(await loadBuilt(id, 'far')))),
    ]);
    for (const own of plots) streaming.addBuildings(own);
    this.#farMaterial.colorNode = attribute<'vec3'>('colour', 'vec3');
    await this.#makeFar(world, far);
    await this.#prepare(world, far);

    const nearby = new Nearby<Loaded>(PLANNED.map((id, i) => ({
      area: far[i]?.meta.area as Area,
      load: () => this.#load(world, id),
      drop: (loaded) => { this.#drop(loaded); },
    })));
    this.#nearby = nearby;
    const arrive = async (x: number, z: number): Promise<void> => {
      await nearby.arrive(x, z);
      this.#stage.rush();
    };
    streaming.addArrival(arrive);
    streaming.addSource({ load: (chunk) => this.#makeSolid(world, chunk, far) });
    this.#unsubscribe = world.events.on('timeChanged', ({ hours }) => {
      dark.value = Math.min(1, Math.max(0, hours < 12 ? 8 - hours : hours - 16.5));
    });
    const { x, z } = world.camera.camera.position;
    await arrive(x, z);
  }

  /** Everything that any district is made of, before play starts. */
  async #prepare(world: World, far: readonly Far[]): Promise<void> {
    const pavings = new Set(far.flatMap(({ meta }) => meta.pavings));
    const finishes = new Set(far.flatMap(({ meta }) => meta.finishes));
    await Promise.all([
      ...[...pavings].map(async (paving) => { this.#warm.add(await materials.get(paving), sample(), false); }),
      ...[...finishes].map(async (finish) => { this.#warm.add(await this.#finishes.get(finish), sample(), !NO_SHADOW.includes(finish)); }),
    ]);
    world.scene.add(this.#warm.group);
  }

  /** The light copies of all districts: one mesh in flat colours, and one for each kind of glass and light. */
  async #makeFar(world: World, far: readonly Far[]): Promise<void> {
    for (const finish of new Set(far.flatMap(({ parts }) => parts.map((part) => part.finish)))) {
      const own = far.map(({ parts }) => parts.find((part) => part.finish === finish));
      const corners = own.reduce((sum, part) => sum + (part?.position.length ?? 0) / 3, 0);
      const [position, normal] = [new Float32Array(corners * 3), new Int16Array(corners * 4)];
      const colour = finish === undefined ? new Float32Array(corners * 3) : undefined;
      const index = new Uint32Array(own.reduce((sum, part) => sum + (part?.index.length ?? 0), 0));
      const ranges = new Map<string, Range>();
      let [v, k] = [0, 0];
      own.forEach((part, i) => {
        if (!part) return;
        position.set(part.position, v * 3);
        normal.set(part.normal, v * 4);
        if (part.colour) colour?.set(part.colour, v * 3);
        part.index.forEach((corner, n) => { index[k + n] = corner + v; });
        ranges.set(PLANNED[i] ?? '', { start: k, count: part.index.length });
        v += part.position.length / 3;
        k += part.index.length;
      });
      if (k === 0) continue;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(position, 3));
      geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
      if (colour) geometry.setAttribute('colour', new BufferAttribute(colour, 3));
      const mesh = new Mesh<BufferGeometry, Material>(geometry, finish === undefined ? this.#farMaterial : await this.#finishes.get(finish));
      mesh.name = `districts far ${finish ?? 'flat'}`;
      this.#far.push(new Chosen(mesh, index, ranges));
      world.scene.add(mesh);
    }
  }

  async #load(world: World, id: string): Promise<Loaded> {
    const near = readNear(await loadBuilt(id, 'near'));
    const meshes = await Promise.all([
      ...near.ground.map(async (own) => this.#mesh(own, await materials.get(own.paving), `${id} ground ${own.paving}`, false)),
      ...near.works.map(async (own) => this.#mesh(own, await this.#finishes.get(own.finish), `${id} ${own.finish}`, !NO_SHADOW.includes(own.finish))),
    ]);
    const loaded: Loaded = { near, meshes, lamps: near.lamps.map((lamp) => lamps.add(lamp)), shown: false, callOff: () => undefined };
    if (meshes.length > 0) world.scene.add(...meshes);
    loaded.callOff = this.#stage.add(meshes, () => {
      for (const mesh of meshes) mesh.visible = true;
      loaded.shown = true;
    });
    return loaded;
  }

  #mesh(shape: Shape, material: Material, name: string, castShadow: boolean): AnyMesh {
    const mesh = new Mesh<BufferGeometry, Material>(geometryOf(shape), material);
    Object.assign(mesh, { name, castShadow, receiveShadow: true, matrixAutoUpdate: false });
    return mesh;
  }

  #drop({ meshes, lamps: own, callOff }: Loaded): void {
    callOff();
    for (const mesh of meshes) discard(mesh);
    for (const lamp of own) lamps.remove(lamp);
  }

  async #makeSolid(world: World, { minX, minZ, size }: StreamedChunk, far: readonly Far[]): Promise<Unload | undefined> {
    const nearby = this.#nearby;
    const here = far.flatMap(({ meta: { area } }, i) => (area.maxX > minX && area.minX < minX + size && area.maxZ > minZ && area.minZ < minZ + size ? [i] : []));
    if (!nearby || here.length === 0) return undefined;
    const bodies: RigidBody[] = [];
    const chunk = chunkIndex(minX + size / 2, minZ + size / 2);
    for (const loaded of await Promise.all(here.map((i) => nearby.hold(i)))) if (loaded) bodies.push(...addSolids(world.physics, loaded.near, chunk));
    return () => {
      for (const body of bodies) world.physics.removeRigidBody(body);
      for (const i of here) nearby.release(i);
    };
  }

  update(): void {
    const [world, nearby] = [this.#world, this.#nearby];
    if (!world || !nearby) return;
    const { position } = world.camera.camera;
    nearby.update(position, world.get(world.player, 'transform')?.position ?? position);
    this.#stage.update();
    this.#warm.update();
    let showing = '';
    for (let i = 0; i < PLANNED.length; i++) if (!nearby.get(i)?.shown) showing += `${String(i)} `;
    if (showing === this.#showing) return;
    this.#showing = showing;
    const away = PLANNED.filter((_, i) => !nearby.get(i)?.shown);
    for (const chosen of this.#far) chosen.choose(away);
  }

  dispose(): void {
    this.#unsubscribe?.();
    this.#nearby?.dispose();
    this.#warm.dispose();
    for (const { mesh } of this.#far) discard(mesh);
    this.#farMaterial.dispose();
    this.#finishes.dispose();
  }
}

systems.register({ id: 'world/districts', order: SystemOrder.world + 50, create: () => new Districts() });
