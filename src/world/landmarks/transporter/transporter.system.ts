import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { Group, type Mesh, Object3D, Vector3 } from 'three/webgpu';
import type { EntityId, Interactable, System, World } from '../../../engine/contracts.ts';
import type { Weather } from '../../../engine/events.ts';
import { InterpolatedTransform } from '../../../engine/interpolation.ts';
import { type Lamp, lamps } from '../../../engine/lamps.ts';
import { collisionGroups } from '../../../engine/layers.ts';
import { SystemOrder, systems } from '../../../engine/registry.ts';
import { type SoundHandle, sounds, type StepSurface } from '../../../engine/sounds.ts';
import { river } from '../../water/index.ts';
import { loadModel } from '../load.ts';
import type { Model } from '../read.ts';
import { lanterns, type Part } from '../shapes.ts';
import { bridgeLines, gondolaLines } from './cables.ts';
import { type Bank, Crossing } from './crossing.ts';
import { AT, CALLS, DECK, DESK, END, GIRDER, KERB, LONG, ROAD, STOP, TOWER, WALK, WIDE } from './frame.ts';
import { GondolaBody } from './gondola-body.ts';
import { createLines } from './lines.ts';
import { BridgeLooks } from './looks.ts';
import { Copies, Piece } from './piece.ts';

const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
const BANKS = [-1, 1] as const;
/** Gates are not drawn further away than this. */
const GATES_SEEN = 170;
/** How hard the wind shakes the high walkway, 0 to 1. */
const GUSTS: Record<Weather, number> = { clear: 0.02, brokenCloud: 0.03, overcast: 0.035, drizzle: 0.035, heavyRain: 0.06, fog: 0.01, storm: 0.11 };
/** The bell is a church bell, struck small and once. */
const BELL = { rate: 2.6, volume: 0.35, seconds: 1.1 };

/** The Transporter Bridge, with its gondola, landings and visitor centre. See docs/transporter.md. */
class TransporterBridge implements System {
  readonly #crossing = new Crossing();
  readonly #place = new InterpolatedTransform();
  readonly #at = new Vector3();
  readonly #bridge = new Group();
  readonly #gondola = new Group();
  readonly #pieces: Piece[] = [];
  readonly #bodies: RigidBody[] = [];
  readonly #lamps: Lamp[] = [];
  /** The lamps that travel, and where they hang on the gondola. */
  readonly #carried: { lamp: Lamp; at: Vector3 }[] = [];
  readonly #posts: EntityId[] = [];
  readonly #undo: (() => void)[] = [];
  readonly #leaf = new Object3D();
  #world: World | undefined;
  #looks: BridgeLooks | undefined;
  #body: GondolaBody | undefined;
  #gates: Copies | undefined;
  #lines: Mesh[] = [];
  #desk: Interactable | undefined;
  /** What the gates showed last: how far open and at which bank. */
  #shown = -1;
  #bell: { sound: SoundHandle; left: number } | undefined;
  #gust = 0;
  #untilGust = 3;

  async init(world: World): Promise<void> {
    this.#world = world;
    const looks = new BridgeLooks();
    this.#looks = looks;
    const [tower, boom, gondola, gate, west, east] = await Promise.all((['tower', 'boom', 'gondola', 'gate', 'west', 'east'] as const).map((name) => loadModel(`transporter/${name}`))) as [Model, Model, Model, Model, Model, Model];
    this.#bridge.name = 'transporter bridge';
    this.#bridge.position.set(...AT);
    const stand = async (name: string, model: Model, surface: StepSurface, x = 0, turned = false): Promise<void> => {
      const piece = await Piece.make(name, model.levels, looks);
      piece.object.position.x = x;
      if (turned) piece.object.rotation.y = Math.PI;
      this.#bridge.add(piece.object);
      this.#pieces.push(piece);
      this.#makeSolid(world, model, surface, x, turned);
    };
    const [riding, gates] = await Promise.all([
      Piece.make('gondola', gondola.levels, looks),
      Copies.make(gate.levels[0] ?? [], BANKS.length * 4, looks),
      stand('tower west', tower, 'metal', -TOWER),
      stand('tower east', tower, 'metal', TOWER, true),
      stand('boom', boom, 'metal'),
      stand('west bank', west, 'asphalt'),
      stand('east bank', east, 'asphalt'),
    ]);
    this.#pieces.push(riding);
    this.#gates = gates;
    this.#gondola.add(riding.object);
    const still = createLines(bridgeLines(), looks.lines);
    const moving = createLines(gondolaLines(), looks.lines);
    this.#lines = [still, moving];
    this.#bridge.add(still, gates.object);
    this.#gondola.add(moving);
    this.#bridge.updateMatrixWorld(true);
    this.#bridge.traverse((object) => { object.matrixAutoUpdate = false; });
    world.scene.add(this.#bridge, this.#gondola);

    this.#light(west.levels[0], { candela: 14, range: 20 });
    this.#light(east.levels[0], { candela: 14, range: 20 });
    this.#light(boom.levels[0], { candela: 5, range: 9 });
    this.#lightGondola(gondola.levels[0] ?? []);
    for (const x of [-TOWER, TOWER]) {
      for (const [dx, dz] of [[-6.3, -10.5], [6.3, -10.5], [-6.3, 10.5], [6.3, 10.5]] as const) this.#undo.push(river.addPier({ x: AT[0] + x + dx, z: AT[2] + dz, width: 6, length: 6 }));
    }

    this.#body = new GondolaBody(world.physics, this.#crossing.x);
    this.#place.snap(this.#where(), LEVEL);
    this.#addPosts(world);
    this.#undo.push(
      world.events.on('timeChanged', ({ hours }) => {
        looks.dark = Math.min(1, Math.max(0, hours < 12 ? 8 - hours : hours - 16.5));
        this.#crossing.hours = hours;
      }),
      world.events.on('weatherChanged', ({ weather }) => { this.#gust = GUSTS[weather]; }),
    );
    this.#crossing.onBell = () => { this.#ring(); };
  }

  fixedUpdate(dt: number): void {
    const { player } = this.#world ?? {};
    const body = this.#body;
    if (!this.#world || player === undefined || !body) return;
    const crossing = this.#crossing;
    const at = this.#world.get(player, 'transform')?.position;
    crossing.step(dt, { aboard: !!at && this.#carries(at), blocked: crossing.docked && crossing.gate > 0 && body.blocked(crossing.bank) });
    // Gates count as shut from the moment they begin to close, once nobody is between them.
    body.update(crossing.x, crossing.docked && !crossing.leaving ? crossing.bank : 0);
    this.#place.record(this.#where(), LEVEL);
    if (at) this.#blow(at, dt);
  }

  update(dt: number, alpha: number): void {
    if (!this.#world) return;
    this.#place.apply(this.#gondola, alpha);
    this.#gondola.updateMatrixWorld();
    const eye = this.#world.camera.camera.position;
    for (const piece of this.#pieces) piece.update(eye);
    for (const { lamp, at } of this.#carried) lamp.position.addVectors(this.#gondola.position, at);
    if (this.#desk) (this.#desk.position as Vector3).set(DESK[0], 1, DESK[1] + 0.6).add(this.#gondola.position);
    this.#showGates(eye);
    if (this.#bell) {
      this.#bell.sound.move(this.#gondola.position);
      this.#bell.left -= dt;
      if (this.#bell.left <= 0) {
        this.#bell.sound.stop(0.9);
        this.#bell = undefined;
      }
    }
  }

  dispose(): void {
    for (const undo of this.#undo) undo();
    for (const lamp of this.#lamps) lamps.remove(lamp);
    for (const { lamp } of this.#carried) lamps.remove(lamp);
    for (const post of this.#posts) this.#world?.destroyEntity(post);
    for (const body of this.#bodies) this.#world?.physics.removeRigidBody(body);
    this.#body?.dispose();
    this.#bell?.sound.stop();
    for (const piece of this.#pieces) piece.dispose();
    for (const { geometry } of this.#lines) geometry.dispose();
    this.#gates?.dispose();
    this.#bridge.removeFromParent();
    this.#gondola.removeFromParent();
    this.#looks?.dispose();
  }

  #where(): Vector3 {
    return this.#at.set(AT[0] + this.#crossing.x, AT[1] + DECK, AT[2]);
  }

  #carries({ x, y, z }: Readonly<{ x: number; y: number; z: number }>): boolean {
    const { position } = this.#place;
    return Math.abs(x - position.x) < LONG && Math.abs(z - position.z) < WIDE && y > position.y - 0.5 && y < position.y + 5;
  }

  /** On the high walkway the steel trembles in every gust. */
  #blow({ x, y, z }: Readonly<{ x: number; y: number; z: number }>, dt: number): void {
    if (y < WALK - 1.5 || y > WALK + 3 || Math.abs(x - AT[0]) > END || Math.abs(z - AT[2]) > GIRDER + 4) return;
    this.#untilGust -= dt;
    if (this.#untilGust > 0) return;
    const strength = 0.4 + Math.random() * 0.6;
    this.#untilGust = 1.5 + Math.random() * 4;
    // The middle, furthest from both towers, moves most.
    const middle = 1 - 0.6 * Math.min(1, Math.abs(x - AT[0]) / TOWER);
    this.#world?.camera.shake(this.#gust * strength * middle, 1 + strength);
  }

  #ring(): void {
    this.#bell?.sound.stop(0.2);
    this.#bell = { sound: sounds.play('church-bells', { at: this.#gondola.position, rate: BELL.rate, volume: BELL.volume }), left: BELL.seconds };
  }

  #makeSolid({ physics }: World, { solid: { points, index } }: Model, surface: StepSurface, x: number, turned: boolean): void {
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(AT[0] + x, AT[1], AT[2]).setRotation(turned ? { x: 0, y: 1, z: 0, w: 0 } : LEVEL));
    body.userData = { surface };
    physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
    this.#bodies.push(body);
  }

  #light(parts: readonly Part[] = [], light: { candela: number; range: number }): void {
    for (const [x, y, z] of lanterns(parts)) this.#lamps.push(lamps.add({ position: [AT[0] + x, AT[1] + y - 0.25, AT[2] + z], colour: '#ffdcae', shadows: false, angle: 1.35, ...light }));
  }

  #lightGondola(parts: readonly Part[]): void {
    for (const [x, y, z] of lanterns(parts)) {
      const at = new Vector3(x, y - 0.15, z);
      this.#carried.push({ at, lamp: lamps.add({ position: [0, 0, 0], colour: '#ffe0b4', shadows: false, angle: 1.4, candela: 9, range: 12 }) });
    }
  }

  // --- Things to use --------------------------------------------------------------------------------------

  #addPosts(world: World): void {
    const crossing = this.#crossing;
    const add = (thing: Interactable): void => {
      const post = world.createEntity();
      world.attach(post, 'interactable', thing);
      this.#posts.push(post);
    };
    for (const [i, [x, z]] of CALLS.entries()) {
      const bank: Bank = i === 0 ? -1 : 1;
      add({
        position: new Vector3(AT[0] + x, AT[1] + DECK + KERB + 1, AT[2] + z),
        radius: 2,
        prompt: 'Ring for the gondola',
        canInteract: () => crossing.canCall(bank),
        interact: () => { crossing.call(bank); },
      });
    }
    this.#desk = {
      position: new Vector3(),
      radius: 1.5,
      get prompt() {
        if (crossing.docked) return 'Cross the river';
        return crossing.halted ? 'Go on' : 'Stop the gondola';
      },
      canInteract: () => !crossing.leaving || !crossing.docked,
      interact: () => { crossing.pull(); },
    };
    add(this.#desk);
  }

  // --- Gates ----------------------------------------------------------------------------------------------

  #showGates(eye: Readonly<Vector3>): void {
    const gates = this.#gates;
    if (!gates) return;
    gates.object.visible = Math.abs(eye.x - AT[0]) < STOP + GATES_SEEN && Math.abs(eye.z - AT[2]) < GATES_SEEN;
    if (!gates.object.visible) return;
    const { docked, bank, gate } = this.#crossing;
    const x = this.#gondola.position.x - AT[0];
    // Changes whenever anything below would.
    const now = x * 10 + gate + bank * 5000;
    if (now === this.#shown) return;
    this.#shown = now;
    const { position, rotation } = this.#leaf;
    let i = 0;
    for (const end of BANKS) {
      const open = (docked && bank === end ? gate * gate * (3 - 2 * gate) : 0) * (Math.PI / 2);
      for (const side of BANKS) {
        // On the landing they swing towards the land, and on board towards the middle.
        for (const [at, inwards] of [[end * (STOP + 0.22), end], [x + end * (LONG - 0.12), -end]] as const) {
          position.set(at, DECK, side * (ROAD - 0.07));
          rotation.y = side * (Math.PI / 2 - inwards * open);
          gates.set(i++, this.#leaf);
        }
      }
    }
  }
}

systems.register({ id: 'world/landmarks/transporter', order: SystemOrder.world + 55, create: () => new TransporterBridge() });
