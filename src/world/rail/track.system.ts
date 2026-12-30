import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicNodeMaterial, SphereGeometry } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { type MaterialName, materials } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import type { StepSurface } from '../../engine/sounds.ts';
import { createLineMaterial, createLines } from '../landmarks/transporter/lines.ts';
import { loadTerrain } from '../terrain/load.ts';
import { river } from '../water/index.ts';
import { BRIDGES, buildBridge } from './bridges.ts';
import { Builder, type Frame } from './builder.ts';
import { geometryOf, looks, solidOf } from './kit.ts';
import { buildHalt, HALTS, lightsOf } from './halts.ts';
import type { Railway } from './line.ts';
import { loadRailway } from './load.ts';
import { aspectsOf, occupied } from './signals.ts';
import { buildSidings, sidingSleepers } from './sidings.ts';
import { buildTrack, buildTrackSolid, sleeper, sleeperFrames } from './track.ts';
import { buildTunnel, mouths } from './tunnel.ts';
import { buildMasts, buildSignal, signalsOf, type Signal, supportsOf, wireLines } from './wires.ts';

/** Length of one piece of the railway. */
const TILE = 300;
/** Pieces of it, for the sleepers. */
const PARTS = 8;
/** Metres from which nothing of each kind is drawn. */
const SEEN = { track: 1500, masts: 900, wires: 420, sleepers: 50, shadow: 110, large: 1100, halts: 600 };
const ASPECTS = { red: '#ff2a16', yellow: '#ffa51f', green: '#23e07a' } as const;

interface Shown {
  readonly object: Mesh;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly reach: number;
  readonly shadow: boolean;
}

/** The main line without its trains: track, bridges, tunnel, wires and signals. See docs/railway.md. */
class Track implements System {
  readonly #group = new Group();
  readonly #shown: Shown[] = [];
  readonly #bodies: RigidBody[] = [];
  readonly #undo: (() => void)[] = [];
  readonly #lamps: Lamp[] = [];
  readonly #own: { dispose(): void }[] = [];
  readonly #colour = new Color();
  readonly #matrix = new Matrix4();
  #world: World | undefined;
  #railway: Railway | undefined;
  #signals: Signal[] = [];
  #lenses: InstancedMesh | undefined;
  #untilSignals = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    const [railway, { near }] = await Promise.all([loadRailway(), loadTerrain()]);
    this.#railway = railway;
    this.#group.name = 'railway';
    const { kit, dark } = looks();
    const bed = await looks().bed();
    const wires = createLineMaterial();
    this.#own.push(wires);
    const supports = supportsOf(railway);
    const tie = geometryOf(sleeper().layers.get('kit') ?? empty());
    this.#own.push(tie);
    this.#signals = signalsOf(railway);

    const end = railway.middle.length;
    const tiles = Math.ceil(end / TILE);
    for (let i = 0; i < tiles; i++) {
      const [from, to] = [(end * i) / tiles, (end * (i + 1)) / tiles];
      const track = buildTrack(railway, from, to);
      if (i === Math.floor((railway.map.from + 3400) / (end / tiles))) track.add(buildSidings(railway), HERE);
      this.#show(new Mesh(geometryOf(track.layers.get('bed') ?? empty()), bed), SEEN.track, false);
      this.#show(new Mesh(geometryOf(track.layers.get('kit') ?? empty()), kit), SEEN.track, false);
      const masts = buildMasts(railway, supports, from, to);
      for (const signal of this.#signals) if (signal.along >= from && signal.along < to) masts.add(buildSignal(railway, signal), HERE);
      const steel = masts.layers.get('kit');
      if (steel) this.#show(new Mesh(geometryOf(steel), kit), SEEN.masts, true);
      const first = supports.findIndex(({ along }) => along >= from);
      const next = supports.findIndex(({ along }) => along >= to);
      if (first >= 0) {
        const lines = wireLines(railway, supports, first, next < 0 ? supports.length - 1 : next);
        if (lines.length > 0) {
          const mesh = createLines(lines, wires);
          this.#show(mesh, SEEN.wires, false);
        }
      }
      if (to < railway.map.from - 100 || from > railway.map.to + 100) continue;
      // Short pieces, so that only the nearest sleepers are drawn.
      for (let part = 0; part < PARTS; part++) {
        const [a, b] = [from + ((to - from) * part) / PARTS, from + ((to - from) * (part + 1)) / PARTS];
        this.#layTies(tie, kit, [...sleeperFrames(railway, a, b), ...sidingSleepers(railway, a, b)]);
      }
      this.#makeSolid(world, buildTrackSolid(railway, from, to), 'ground');
    }

    for (const bridge of BRIDGES) {
      await this.#stand(world, buildBridge(railway, bridge), buildBridge(railway, bridge, false), 'metal');
      for (const at of bridge.piers) {
        const { x, z } = railway.middle.at(railway.map.from + at, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
        this.#undo.push(river.addPier({ x, z, width: 4.2, length: 18 }));
      }
    }
    const hill = (x: number, z: number): number => near.heightAt(x, z);
    for (const halt of HALTS) {
      await this.#stand(world, buildHalt(railway, halt, hill), buildHalt(railway, halt, hill, true), 'concrete', SEEN.halts);
      for (const [along, right, up] of lightsOf(railway, halt)) {
        const { x, y, z, tx, tz } = railway.middle.at(railway.map.from + along, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
        this.#lamps.push(lamps.add({ position: [x - tz * right, y + up, z + tx * right], colour: '#ffe2b0', candela: 14, range: 14, shadows: false }));
      }
    }
    await this.#stand(world, buildTunnel(railway, hill), buildTunnel(railway, hill, false), 'ground');
    this.#light(railway);
    this.#makeSolid(world, buildSidings(railway, true), 'ground');

    const lens = new SphereGeometry(0.105, 10, 6);
    const glass = new MeshBasicNodeMaterial({ name: 'rail-signals' });
    this.#own.push(lens, glass);
    this.#lenses = new InstancedMesh(lens, glass, this.#signals.length);
    this.#lenses.frustumCulled = false;
    this.#lenses.name = 'rail signals';
    this.#group.add(this.#lenses);
    this.#showSignals();
    world.scene.add(this.#group);
    this.#group.traverse((object) => {
      object.updateMatrix();
      object.matrixAutoUpdate = false;
    });
    this.#undo.push(world.events.on('timeChanged', ({ hours }) => { dark.value = Math.min(1, Math.max(0, hours < 12 ? 8 - hours : hours - 16.5)); }));
  }

  update(dt: number): void {
    if (!this.#world) return;
    const { x, z } = this.#world.camera.camera.position;
    for (const one of this.#shown) {
      const away = Math.hypot(x - one.x, z - one.z) - one.radius;
      one.object.visible = away < one.reach;
      if (one.shadow) one.object.castShadow = away < SEEN.shadow;
    }
    this.#untilSignals -= dt;
    if (this.#untilSignals > 0) return;
    this.#untilSignals = 0.5;
    this.#showSignals();
  }

  dispose(): void {
    for (const undo of this.#undo) undo();
    for (const lamp of this.#lamps) lamps.remove(lamp);
    for (const body of this.#bodies) this.#world?.physics.removeRigidBody(body);
    for (const { object } of this.#shown) object.geometry.dispose();
    for (const one of this.#own) one.dispose();
    this.#group.removeFromParent();
  }

  #show(mesh: Mesh, reach: number, shadow: boolean): void {
    // Wires bring their own: their vertices alone do not say where they are.
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const { boundingSphere } = mesh.geometry;
    if (!boundingSphere) return;
    mesh.receiveShadow = true;
    this.#group.add(mesh);
    this.#shown.push({ object: mesh, x: boundingSphere.center.x, z: boundingSphere.center.z, radius: boundingSphere.radius, reach, shadow });
  }

  #layTies(tie: Mesh['geometry'], material: Material, frames: readonly Frame[]): void {
    if (frames.length === 0) return;
    const mesh = new InstancedMesh(tie, material, frames.length);
    let [low, high] = [[Infinity, Infinity], [-Infinity, -Infinity]];
    frames.forEach(({ x, y, z, tx, tz }, i) => {
      mesh.setMatrixAt(i, this.#matrix.set(-tz, 0, -tx, x, 0, 1, 0, y, tx, 0, -tz, z, 0, 0, 0, 1));
      low = [Math.min(low[0] ?? 0, x), Math.min(low[1] ?? 0, z)];
      high = [Math.max(high[0] ?? 0, x), Math.max(high[1] ?? 0, z)];
    });
    mesh.name = 'sleepers';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    this.#group.add(mesh);
    const [x0 = 0, z0 = 0, x1 = 0, z1 = 0] = [...low, ...high];
    this.#shown.push({ object: mesh, x: (x0 + x1) / 2, z: (z0 + z1) / 2, radius: Math.hypot(x1 - x0, z1 - z0) / 2, reach: SEEN.sleepers, shadow: false });
    this.#undo.push(() => { mesh.dispose(); });
  }

  /** Draws something large, and makes it solid. */
  async #stand(world: World, seen: Builder, solid: Builder, surface: StepSurface, reach: number = SEEN.large): Promise<void> {
    for (const [name, layer] of seen.layers) {
      const material = name === 'kit' ? looks().kit : name === 'glass' ? looks().glass : name === 'red-brick-old' ? await looks().lining(name) : await materials.get(name as MaterialName);
      // What lies flat throws no shadow that anyone sees.
      this.#show(new Mesh(geometryOf(layer), material), reach, name !== 'asphalt-footway' && name !== 'glass');
    }
    this.#makeSolid(world, solid, surface);
  }

  #makeSolid({ physics }: World, builder: Builder, surface: StepSurface): void {
    const { points, index } = solidOf(builder);
    if (index.length === 0) return;
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    body.userData = { surface };
    physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
    this.#bodies.push(body);
  }

  /** Dim lamps on the walls of the tunnel. */
  #light(railway: Railway): void {
    const [south, north] = mouths(railway);
    for (let along = south + 28, i = 0; along < north - 15; along += 34, i++) {
      const { x, y, z, tx, tz } = railway.middle.at(along, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
      const side = i % 2 === 0 ? 1 : -1;
      const right = side * 7.3;
      this.#lamps.push(lamps.add({ position: [x - tz * right, y + 3.4, z + tx * right], direction: [tz * side * 0.6, -0.8, -tx * side * 0.6], colour: '#ffb765', candela: 20, range: 19, shadows: false, always: true, angle: 1.4 }));
    }
  }

  #showSignals(): void {
    const railway = this.#railway;
    const lenses = this.#lenses;
    if (!railway || !lenses) return;
    aspectsOf(this.#signals, occupied).forEach((aspect, i) => {
      const signal = this.#signals[i];
      if (!signal) return;
      const { frame: { x, y, z, tx, tz }, high } = signal;
      const up = y + high + { red: -0.5, yellow: 0, green: 0.5 }[aspect];
      lenses.setMatrixAt(i, this.#matrix.makeTranslation(x - tx * 0.17, up, z - tz * 0.17));
      lenses.setColorAt(i, this.#colour.set(ASPECTS[aspect]).multiplyScalar(5));
    });
    lenses.instanceMatrix.needsUpdate = true;
    if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true;
  }
}

const HERE: Frame = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
const empty = (): never => { throw new Error('This part of the railway is empty'); };

systems.register({ id: 'world/rail/track', order: SystemOrder.world + 56, create: () => new Track() });
