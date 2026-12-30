/** Newport without a page: its ground, roads, walls and traffic, the real police and the real wanted system. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import RAPIER from '@dimforge/rapier3d-compat';
import { BufferGeometry, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { vi } from 'vitest';
import '../../../src/ai/perception/perception.system.ts';
import '../../../src/ai/police/police.system.ts';
import '../../../src/ai/traffic/traffic.system.ts';
import '../../../src/gameplay/crime/crime.system.ts';
import { seeded } from '../../../src/ai/crowd/random.ts';
import { Pilot } from '../../../src/ai/police/pilot.ts';
import { Roads, Route } from '../../../src/ai/police/roads.ts';
import { Cars } from '../../../src/ai/crowd/cars.ts';
import { createSpot } from '../../../src/ai/traffic/network.ts';
import { type Actor, actors, type Landing } from '../../../src/engine/actors.ts';
import type { CameraRig, EntityId, InputState, Settings, System, Vec3 } from '../../../src/engine/contracts.ts';
import type { WantedLevel } from '../../../src/engine/events.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { people, type Person, type PersonClip, type PersonOptions } from '../../../src/engine/people.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { police } from '../../../src/engine/police.ts';
import { ragdolls } from '../../../src/engine/ragdolls.ts';
import { systems } from '../../../src/engine/registry.ts';
import { gameState } from '../../../src/engine/state.ts';
import { type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import { armoury } from '../../../src/engine/weapons.ts';
import { Vitals } from '../../../src/gameplay/health/vitals.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import type { Plot } from '../../../src/world/buildings/plot.ts';
import { createNetwork } from '../traffic/town.ts';

/** Files on their way. */
let loading = 0;
/** Waits for them, so that every computer sees the same chase. */
async function loaded(): Promise<void> {
  do await new Promise((resolve) => setTimeout(resolve, 2));
  while (loading > 0);
}

const REPO = path.resolve(import.meta.dirname, '../../..');
const PLOTS = import.meta.glob<readonly Plot[]>('../../../data/districts/*/buildings.json', { eager: true, import: 'default' });

async function build(physics: RAPIER.World): Promise<void> {
  const { mesh, terrain } = await import('../../world/roads/data.ts');
  addGround(physics, terrain, new BufferGeometry()).userData = { surface: 'grass' };
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  body.userData = { surface: 'asphalt' };
  const groups = collisionGroups('static');
  for (const layer of mesh.layers.keys()) {
    const { positions, index } = mesh.shape(layer);
    physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(positions), Uint32Array.from(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(groups), body);
  }
  // Boxes will do for houses.
  for (const { x, y, z, turn, width, depth, storeys = 2 } of Object.values(PLOTS).flat()) {
    const high = storeys * 1.6 + 1.5;
    physics.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, high, depth / 2)
      .setTranslation(x + (Math.sin(turn) * depth) / 2, y + high - 1, z + (Math.cos(turn) * depth) / 2)
      .setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }).setCollisionGroups(groups), body);
  }
  physics.step();
}

/** Someone without a body. */
class Dummy implements Person {
  readonly entity: EntityId;
  readonly role;
  readonly woman = false;
  readonly position = new Vector3();
  readonly rotation = { x: 0, y: 0, z: 0, w: 1 };
  readonly velocity = new Vector3();
  heading = 0;
  held = false;
  solid = false;
  visible = true;
  ready = false;
  led = undefined;
  onRelease: Person['onRelease'];
  readonly actor: Actor;
  readonly animator: Person['animator'];
  readonly played: PersonClip[] = [];
  readonly #world: GameWorld;
  readonly #forget: () => void;

  constructor(world: GameWorld, { role = 'civilian' }: Readonly<PersonOptions>, entity = world.createEntity()) {
    this.#world = world;
    this.entity = entity;
    this.role = role;
    const socket = { add: () => undefined, remove: () => undefined, removeFromParent: () => undefined };
    this.animator = {
      velocity: this.velocity, stance: 'none', aim: { active: false, yaw: 0, pitch: 0 }, crouched: false, grasps: false, mode: 'ground',
      play: (name: PersonClip) => { this.played.push(name); }, stop: () => undefined, ease: () => undefined, isPlaying: () => false, grip: () => socket, socket: () => socket,
    } as unknown as Person['animator'];
    this.actor = {
      entity, animator: this.animator, feet: this.position, object: { children: [] },
      hold: () => { this.held = true; },
      release: (landing: Readonly<Landing>) => {
        this.held = false;
        this.place(landing.feet, landing.heading);
        this.onRelease?.(landing);
      },
      fits: () => true,
      get ready() { return true; },
    } as unknown as Actor;
    this.#forget = actors.add(this.actor);
    world.attach(entity, 'transform', this);
    world.attach(entity, 'damageable', new Vitals(world, entity, 0, () => undefined));
  }

  move(feet: Readonly<Vec3>, heading: number, velocity: Readonly<Vec3>): void {
    if (this.held) return;
    this.position.copy(feet);
    this.velocity.copy(velocity);
    this.heading = heading;
  }

  place(feet: Readonly<Vec3>, heading: number): void {
    this.move(feet, heading, { x: 0, y: 0, z: 0 });
  }

  clip(): never {
    throw new Error('Nobody here has clips');
  }

  dispose(): void {
    this.#forget();
    this.#world.destroyEntity(this.entity);
  }
}

export class PoliceTown {
  readonly world: GameWorld;
  readonly roads: Roads;
  readonly camera: PerspectiveCamera;
  /** The player: a body on foot, or a car. */
  readonly player: Dummy;
  car: Vehicle | undefined;
  readonly fleet: Fleet;
  time = 0;
  /** Whoever came into the world in front of the player's eyes. */
  readonly popped: string[] = [];
  /** Who has fired. */
  readonly fired: EntityId[] = [];
  /** Milliseconds that the police took in each step. */
  readonly costs: number[] = [];
  /** What the player holds down. */
  pushes: 'accelerate' | 'moveY' | undefined;
  /** Who lies on the ground. */
  readonly down = new Set<EntityId>();
  readonly #systems: { readonly id: string; readonly system: System }[] = [];
  readonly #known = new Set<EntityId>();
  /** Which way the camera looks from the player, clockwise from north. */
  look = 0;

  private constructor(world: GameWorld, camera: PerspectiveCamera, fleet: Fleet) {
    this.world = world;
    this.camera = camera;
    this.fleet = fleet;
    this.roads = new Roads(createNetwork());
    this.player = new Dummy(world, { seed: 0 }, world.player);
  }

  /** `city` is one that has all its walls already. */
  static async open(x: number, z: number, traffic = true, city?: RAPIER.World): Promise<PoliceTown> {
    vi.stubGlobal('fetch', async (url: string) => {
      loading++;
      try {
        return new Response(await readFile(path.join(REPO, url)));
      } finally {
        loading--;
      }
    });
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 2000);
    const input = { axis: (name: string) => (town.pushes === name ? 1 : 0), held: () => false, pressed: () => false } as unknown as InputState;
    const world = new GameWorld({ input, camera: { camera } as unknown as CameraRig, settings: { graphics: { preset: 'medium' } } as unknown as Settings, scene: new Scene(), physics: city ?? await createPhysicsWorld() });
    if (!city) await build(world.physics);
    const fleet = new Fleet(world);
    vehicles.provide(fleet);
    armoury.provide({ shoot: (shot) => { town.fired.push(shot.shooter); }, give: () => undefined, take: () => undefined, hold: () => undefined, carried: () => [] });
    people.provide({ create: (options) => new Dummy(world, options) });
    const town = new PoliceTown(world, camera, fleet);
    const { player, down } = town;
    ragdolls.provide({
      drop: (entity) => !player.held && down.add(entity).size > 0,
      stumble: () => false, limp: (entity) => down.has(entity), wet: () => false, release: (entity) => { down.delete(entity); },
    });
    vehicles.eject = () => { town.leave(); };
    town.walk(town.ground(x, 60, z));
    gameState.set('loading');
    gameState.set('playing');
    // The people and vehicles are here, though not their systems.
    const list = systems.list();
    vi.spyOn(systems, 'list').mockReturnValue([...list, ...['characters/people', 'vehicles/physics'].map((id) => ({ id, order: 0, create: (): System => ({ init: () => undefined, dispose: () => undefined }) }))]);
    for (const { id, create } of list) {
      if (!traffic && id === 'ai/traffic') continue;
      const system = create();
      await system.init(world);
      town.#systems.push({ id, system });
    }
    world.events.emit('timeChanged', { hours: 13, day: 0 });
    // The navigation mesh comes with the first steps.
    return town;
  }

  ground(x: number, y: number, z: number): Vec3 {
    const hit = this.world.physics.castRay(new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 200, true);
    return { x, y: y - (hit?.timeOfImpact ?? y), z };
  }

  walk(at: Readonly<Vec3>): void {
    this.player.place(at, 0);
  }

  /** Puts the player into a car on the road nearest to a place, and returns someone to drive it. */
  drive(x: number, z: number, model = 'saloon'): Pilot {
    const place = this.roads.nearest({ x, y: 5, z });
    if (!place) throw new Error('There is no road');
    const at = place.track.at(place.s, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 });
    const car = this.fleet.spawn(model, { x: at.x, y: at.y + 0.05, z: at.z }, Math.atan2(at.tx, -at.tz));
    this.car = car;
    this.board(car);
    return new Pilot(car, 1);
  }

  board(car: Vehicle): void {
    car.occupants[0] = this.world.player;
    this.player.held = true;
    this.world.attach(this.world.player, 'transform', car);
    this.world.events.emit('vehicleEntered', { vehicle: car.entity, occupant: this.world.player, seat: 0 });
  }

  leave(): void {
    if (!this.car) return;
    this.car.occupants[0] = null;
    this.player.held = false;
    this.walk(this.car.position);
    this.world.attach(this.world.player, 'transform', this.player);
    this.world.events.emit('vehicleExited', { vehicle: this.car.entity, occupant: this.world.player, seat: 0 });
    this.car = undefined;
  }

  /** Makes the player wanted, and waits for the streets that officers walk on. */
  async raise(level: WantedLevel): Promise<void> {
    police.raise(level);
    for (let i = 0; i < 62; i++) this.step();
    await loaded();
  }

  /**
   * Goes on for so many seconds, or until `ends` says so, and calls `each` before every step. Returns the seconds it took,
   * or Infinity if the time was up.
   */
  async run(seconds: number, ends: () => boolean, each?: (step: number) => void): Promise<number> {
    const steps = Math.round(seconds / FIXED_STEP);
    for (let i = 0; i < steps; i++) {
      // More of the streets that officers walk on come in between the steps.
      if (i % 60 === 0) await loaded();
      each?.(i);
      this.step();
      if (ends()) return (i + 1) * FIXED_STEP;
    }
    return Infinity;
  }

  get at(): Readonly<Vec3> {
    return this.world.get(this.world.player, 'transform')?.position ?? this.player.position;
  }

  /** Police on the road: vehicles that the map shows, and officers. */
  get cars(): Vehicle[] {
    const found: Vehicle[] = [];
    this.world.each('mapMarker', ({ kind }, entity) => {
      const vehicle = vehicles.of(entity);
      if (kind === 'police' && vehicle) found.push(vehicle);
    });
    return found;
  }

  step(): void {
    this.time += FIXED_STEP;
    const { x, y, z } = this.at;
    const back = this.car ? 6.5 : 3.2;
    this.camera.position.set(x - Math.sin(this.look) * back, y + 2.2, z + Math.cos(this.look) * back);
    this.camera.lookAt(x, y + 1.4, z);
    this.camera.updateMatrixWorld();
    for (const { id, system } of this.#systems) {
      const began = performance.now();
      system.fixedUpdate?.(FIXED_STEP);
      if (id === 'ai/police') this.costs.push(performance.now() - began);
      if (id === 'ai/police') this.#watch();
    }
    this.fleet.step(FIXED_STEP);
    this.world.physics.step();
    this.fleet.settle();
    for (const { system } of this.#systems) system.update?.(FIXED_STEP, 1);
  }

  /** Whether a place is in the picture, and nothing hides all of a person there. */
  inView({ x, y, z }: Readonly<Vec3>, high: number): boolean {
    const at = new Vector3(x, y + high, z).project(this.camera);
    if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || at.z > 1) return false;
    const way = new Vector3(x, y + high, z).sub(this.camera.position);
    const far = way.length();
    return this.world.physics.castRay(new RAPIER.Ray(this.camera.position, way.divideScalar(far)), far - 0.4, true, undefined, (0xffff << 16) | 1) === null;
  }

  #watch(): void {
    for (const car of this.cars) {
      if (this.#known.has(car.entity)) continue;
      this.#known.add(car.entity);
      if ([0.6, 1.4].some((high) => this.inView(car.position, high))) this.popped.push(`car at ${this.time.toFixed(1)} s, ${Math.hypot(car.position.x - this.at.x, car.position.z - this.at.z).toFixed(0)} m away`);
    }
    for (const officer of police.officers) {
      if (this.#known.has(officer.entity)) continue;
      this.#known.add(officer.entity);
      if (officer.onFoot && [0.9, 1.7].some((high) => this.inView(officer.position, high))) this.popped.push(`officer at ${this.time.toFixed(1)} s`);
    }
  }

  close(): void {
    for (const { system } of [...this.#systems].reverse()) system.dispose();
    armoury.provide(undefined);
    people.provide(undefined);
    vehicles.provide(undefined);
    ragdolls.provide(undefined);
    vehicles.eject = () => undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    gameState.set('loading');
    this.world.physics.free();
  }
}

/** Somebody who runs along the roads, away from the police. */
export class Runner {
  readonly #town: PoliceTown;
  readonly #route = new Route();
  readonly #random: () => number;

  constructor(town: PoliceTown, seed: number) {
    this.#town = town;
    this.#random = seeded(seed);
  }

  step(speed: number): void {
    const { player, roads } = this.#town;
    this.#town.pushes = 'moveY';
    const { x, y, z } = player.position;
    const route = this.#route;
    if (route.count === 0 || route.left < 8) {
      const [vx, vz] = [player.velocity.x, player.velocity.z];
      for (let i = 0; i < 9 && route.left < 20; i++) {
        const angle = this.#random() * Math.PI * 2;
        const goal = roads.nearest({ x: x + Math.cos(angle) * 220, y, z: z + Math.sin(angle) * 220 }, 0, 0, 90);
        if (goal && Math.cos(angle) * vx + Math.sin(angle) * vz >= 0) roads.plan({ x, y, z }, vx, vz, goal.track.at(goal.s, createSpot()), route);
      }
    }
    while (route.at < route.count - 1 && Math.hypot((route.points[route.at]?.x ?? x) - x, (route.points[route.at]?.z ?? z) - z) < 1.6) route.at++;
    const to = route.points[route.at];
    if (!to) return;
    const far = Math.hypot(to.x - x, to.z - z) || 1;
    const velocity = { x: ((to.x - x) / far) * speed, y: 0, z: ((to.z - z) / far) * speed };
    player.move(this.#town.ground(x + velocity.x * FIXED_STEP, to.y + 1.5, z + velocity.z * FIXED_STEP), Math.atan2(-velocity.x, -velocity.z), velocity);
  }
}

/** A decent driver at the wheel, who looks where they go and keeps away from the police. */
export class Fugitive {
  readonly pilot: Pilot;
  readonly #town: PoliceTown;
  readonly #random: () => number;
  readonly #cars = new Cars();
  readonly #top: number;
  readonly #nerve: number;
  #wait = 0;

  /** `top` in metres a second, and `nerve` in m/s² to the side. */
  constructor(town: PoliceTown, x: number, z: number, seed: number, top = 27, nerve = 5.5) {
    this.#town = town;
    this.#random = seeded(seed);
    this.#top = top;
    this.#nerve = nerve;
    this.pilot = town.drive(x, z);
  }

  step(): void {
    const { pilot } = this;
    const town = this.#town;
    const { vehicle, route } = pilot;
    pilot.feel();
    town.look = Math.atan2(pilot.fx, -pilot.fz);
    town.pushes = 'accelerate';
    this.#cars.look(town.world, vehicle.position, 90);
    this.#wait -= FIXED_STEP;
    if ((pilot.left < 30 || pilot.lost || pilot.tries > 3) && this.#wait <= 0) {
      pilot.tries = 0;
      this.#wait = 1;
      const goal = this.#choose();
      if (goal) town.roads.plan(vehicle.position, pilot.fx, pilot.fz, goal, route);
      route.pace(this.#top, this.#nerve, 6);
    }
    pilot.follow(FIXED_STEP, { cars: this.#cars.near, walkers: [], walking: 0, blocked: () => false }, this.#top);
  }

  /** Away from the police, and rather straight on than back. */
  #choose(): Vec3 | undefined {
    const { pilot } = this;
    const { x, z } = pilot.vehicle.position;
    let [best, least]: [Vec3 | undefined, number] = [undefined, Infinity];
    for (let i = 0; i < 14; i++) {
      const angle = this.#random() * Math.PI * 2;
      const far = 350 + this.#random() * 350;
      const found = this.#town.roads.nearest({ x: Math.max(-1000, Math.min(1200, x + Math.cos(angle) * far)), y: 5, z: Math.max(-650, Math.min(1400, z + Math.sin(angle) * far)) }, 0, 0, 90);
      if (!found) continue;
      const to = found.track.at(found.s, createSpot());
      let cost = (Math.cos(angle) * pilot.fx + Math.sin(angle) * pilot.fz) * -160;
      for (const { position } of this.#town.cars) cost += 260 - Math.min(260, Math.hypot(position.x - to.x, position.z - to.z));
      if (cost < least) [best, least] = [to, cost];
    }
    return best;
  }
}
