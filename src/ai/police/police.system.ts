import { Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { EntityId, System, Transform, Vec3, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { people, type Person } from '../../engine/people.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { Cars } from '../crowd/cars.ts';
import type { Navigation } from '../crowd/navigation.ts';
import { type Random, seeded } from '../crowd/random.ts';
import { perception } from '../perception/perception.ts';
import type { LaneFile } from '../../../tools/roads/types.ts';
import type { Barriers } from './barriers.ts';
import type { Blocks } from './blocks.ts';
import type { Helicopter } from './helicopter.ts';
import { Intel } from './intel.ts';
import { type Beat, type Officer, THOUGHT } from './officer.ts';
import type { Around, Walker } from './pilot.ts';
import { ROLES } from './pursuit.ts';
import type { Roads } from './roads.ts';
import { RESPONSES, SPAWN } from './rules.ts';
import { Sight } from './sight.ts';
import { site } from './sites.ts';
import type { Unit } from './unit.ts';

/** Most officers at once, in cars and on foot. Each is a person with all their bones. */
const MOST = 18;
/** Seconds from the first star to the first car. */
const FIRST = 1.5;
/** Seconds for which the player counts as dangerous after a shot or a blow. */
const VIOLENT = 18;
/** Metres around the player in which the police look at other vehicles, and at people. */
const [LOOK, PEOPLE] = [330, 160];
/** Seconds for which a body stays while nobody looks. */
const BURIED = 25;
/** Metres beyond which an officer is not drawn. */
const DRAWN = 150;
/** The same for those who sit in a car. */
const SEATED = 55;
/** Metres from the player beyond which nobody misses a car that is stuck in traffic, and seconds before another comes for it. */
const [STUCK, QUEUE] = [60, 6];
/** What patrols drive. */
const MODEL = 'police-car';
const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };

/** What is loaded only when the game has people and roads. */
interface Parts {
  readonly Officer: typeof Officer;
  readonly Unit: typeof Unit;
  readonly Helicopter: typeof Helicopter;
}

/** Sends the police after the player, as many as the stars ask for. docs/police.md explains it. */
class Police implements System {
  #world: World | undefined;
  #parts: Parts | undefined;
  #roads: Roads | undefined;
  #navigation: Navigation | undefined;
  #barriers: Barriers | undefined;
  #blocks: Blocks | undefined;
  #sight: Sight | undefined;
  #beat: Beat | undefined;
  #helicopter: Helicopter | undefined;
  readonly #random: Random = seeded(20_361);
  readonly #intel = new Intel();
  readonly #cars = new Cars();
  readonly #officers: Officer[] = [];
  readonly #units: Unit[] = [];
  /** Vehicles of the police, which know where the spikes are. */
  readonly #fleet = new Set<EntityId>();
  /** Cars that the police have left behind, or lost. */
  readonly #left: Vehicle[] = [];
  readonly #walkers: Walker[] = [];
  #walking = 0;
  #level = 0;
  #next = FIRST;
  /** Cars of the first wave, which come one right after the other. */
  #wave = 0;
  #number = 0;
  #odd = false;
  #recruited = false;
  #steps = 0;
  #hours = 12;
  /** Seconds until another helicopter can come. */
  #refuel = 0;
  #loading = false;
  #stop: (() => void)[] = [];
  readonly #hit = new CastHit();
  readonly #from = { x: 0, y: 0, z: 0 };
  readonly #around: Around;

  constructor() {
    const [cars, walkers, walking] = [this.#cars, this.#walkers, (): number => this.#walking];
    this.#around = {
      get cars() { return cars.near; },
      walkers,
      get walking() { return walking(); },
      blocked: (from, to) => !perception.clear(from, to),
    };
  }

  async init(world: World): Promise<void> {
    // Pages without people or vehicles have no use for the police.
    const others = new Set(systems.list().map(({ id }) => id));
    if (!others.has('characters/people') || !others.has('vehicles/physics')) return;
    this.#world = world;
    // Loaded here so that importing this file stays quick.
    const [lanes, roads, network, routes, { Navigation }, { Officer }, { Unit }, { Barriers }, { Blocks }, { Helicopter }] = await Promise.all([
      import('../../../data/generated/nav/lanes.json'), import('../../../data/map/roads.json'), import('../traffic/network.ts'), import('./roads.ts'),
      import('../crowd/navigation.ts'), import('./officer.ts'), import('./unit.ts'), import('./barriers.ts'), import('./blocks.ts'), import('./helicopter.ts'),
    ]);
    const { roads: all } = roads.default as unknown as { roads: readonly { id: string; centralReserve?: number; crossing?: string }[] };
    const reserves = new Set(all.filter((road) => (road.centralReserve ?? 0) > 0).map(({ id }) => id));
    // The JSON's strings and pairs are wider than the types, which the tests of the roads check.
    this.#roads = new routes.Roads(new network.Network(lanes.default as unknown as LaneFile, reserves));
    this.#navigation = await Navigation.load(MOST + 4);
    this.#parts = { Officer, Unit, Helicopter };
    this.#sight = new Sight(world);
    this.#barriers = new Barriers(world.physics, this.#ground);
    world.scene.add(this.#barriers.object);
    this.#blocks = new Blocks(this.#roads, all.flatMap(({ id, crossing }) => (crossing ? [id] : [])), this.#barriers, this.#random, {
      recruit: (at, heading, armed) => {
        const officer = this.#recruit(armed);
        officer?.place({ x: at.x, y: this.#ground(at.x, at.y, at.z) ?? at.y, z: at.z }, heading);
        return officer;
      },
      spawn: (road, heading) => this.#spawn(road, heading),
    }, this.#fleet);
    this.#beat = { world, navigation: this.#navigation, intel: this.#intel, traffic: this.#cars, officers: this.#officers, ground: this.#ground, seconds: 0, stunned: -Infinity };
    this.#listen(world);
  }

  #listen(world: World): void {
    const { events } = world;
    this.#stop = [
      events.on('timeChanged', ({ hours }) => { this.#hours = hours; }),
      events.on('shotFired', ({ shooter }) => { if (shooter === world.player) this.#intel.violent = VIOLENT; }),
      events.on('explosion', ({ source }) => { if (source === world.player) this.#intel.violent = VIOLENT; }),
      events.on('damage', ({ target, hit }) => {
        if (hit.source === world.player && this.#officers.some(({ entity }) => entity === target)) this.#intel.violent = VIOLENT;
      }),
      events.on('death', ({ entity: who }) => { this.#officers.find(({ entity }) => entity === who)?.die(); }),
    ];
  }

  readonly #ground = (x: number, y: number, z: number): number | undefined => {
    const world = this.#world;
    if (!world) return undefined;
    [this.#from.x, this.#from.y, this.#from.z] = [x, y + 1.1, z];
    return castRay(world.physics, this.#from, DOWN, 3.5, GROUND, this.#hit) ? this.#hit.point.y : undefined;
  };

  #spawn(road: Readonly<Vec3>, heading: number): Vehicle {
    const vehicle = vehicles.spawn(MODEL, road, heading);
    this.#fleet.add(vehicle.entity);
    this.#world?.attach(vehicle.entity, 'mapMarker', { kind: 'police', label: 'Police', position: vehicle.position });
    return vehicle;
  }

  /** At most one in a step, because dressing somebody takes a millisecond. */
  #recruit(armed: boolean): Officer | undefined {
    const [world, parts] = [this.#world, this.#parts];
    if (!world || !parts || this.#recruited || !people.ready || this.#officers.length >= MOST) return undefined;
    this.#recruited = true;
    const seed = 500 + ++this.#number;
    const person: Person = people.create({ seed, role: armed ? 'armedPolice' : 'police' });
    const officer = new parts.Officer(world, person, armed, seed);
    this.#officers.push(officer);
    return officer;
  }

  fixedUpdate(dt: number): void {
    const [world, beat, sight, blocks, barriers, navigation] = [this.#world, this.#beat, this.#sight, this.#blocks, this.#barriers, this.#navigation];
    if (!world || !beat || !sight || !blocks || !barriers || !navigation || !this.#intel.update(world, dt)) return;
    const intel = this.#intel;
    this.#steps++;
    this.#recruited = false;
    if (intel.level !== this.#level) {
      if (this.#level === 0) {
        this.#next = Math.min(this.#next, FIRST);
        this.#wave = 2;
        blocks.reset();
        for (const unit of this.#units) unit.recall();
      }
      this.#level = intel.level;
    }
    // Most of the time nobody is after anyone.
    if (intel.level === 0 && this.#units.length === 0 && blocks.all.length === 0 && this.#left.length === 0 && !this.#helicopter && this.#officers.length === 0) return;

    const { truth } = intel;
    if (this.#roads) this.#roads.free = true;
    const response = RESPONSES[intel.level];
    beat.seconds += dt;
    sight.look();
    this.#cars.look(world, truth, LOOK);
    this.#odd = !this.#odd;
    const thinks = this.#odd;
    if (thinks) {
      this.#walking = 0;
      world.each('transform', this.#addPerson);
      navigation.step(THOUGHT);
    }
    if (this.#steps % 60 === 1 && !this.#loading) {
      this.#loading = true;
      navigation.follow(truth.x, truth.z).catch(console.error).finally(() => { this.#loading = false; });
    }
    if (this.#steps % 20 === 0) this.#rank();

    this.#dispatch(dt, intel, sight);
    for (const unit of this.#units) {
      if (unit.crew.length < 2 && unit.mode === 'drive') {
        const officer = this.#recruit(unit.armed);
        if (officer) {
          officer.sit(unit.vehicle, unit.crew.length);
          unit.crew.push(officer);
        }
        if (unit.crew.length === 0) continue;
      }
      unit.step(dt, beat, this.#around, response, thinks);
    }
    blocks.step(dt, beat, intel.over ? undefined : response.blocks, response.bridges && !intel.over, intel.level >= 4, sight.visible, thinks);
    barriers.step(this.#cars.near, this.#fleet);
    for (const officer of this.#officers) officer.step(dt);
    this.#fly(dt, world, intel, response.helicopter && !intel.over);
    if (this.#steps % 15 === 0) this.#sweep(intel, sight);
  }

  /** People on foot, whom the cars go round. */
  readonly #addPerson = (_: Transform, entity: EntityId): void => {
    const actor = actors.of(entity);
    if (!actor || actor.held) return;
    const { feet, animator: { velocity } } = actor;
    const { truth } = this.#intel;
    if (Math.abs(feet.x - truth.x) > PEOPLE || Math.abs(feet.z - truth.z) > PEOPLE) return;
    let walker = this.#walkers[this.#walking];
    if (!walker) this.#walkers.push((walker = { entity, x: 0, y: 0, z: 0, vx: 0, vz: 0 }));
    this.#walking++;
    walker.entity = entity;
    [walker.x, walker.y, walker.z, walker.vx, walker.vz] = [feet.x, feet.y, feet.z, velocity.x, velocity.z];
  };

  readonly #near = (a: Officer, b: Officer): number => a.position.distanceToSquared(this.#intel.truth) - b.position.distanceToSquared(this.#intel.truth);
  readonly #closer = (a: Unit, b: Unit): number => a.pursuit.away - b.pursuit.away;

  /** Who does what depends on who is closest. */
  #rank(): void {
    this.#officers.sort(this.#near);
    let rank = 0;
    for (const officer of this.#officers) if (officer.ready) officer.rank = rank++;
    this.#units.sort(this.#closer);
    let role = 0;
    for (const unit of this.#units) if (unit.mode === 'drive') unit.pursuit.role = ROLES[role++] ?? 'spare';
  }

  /** Another car, if there are too few. */
  #dispatch(dt: number, intel: Intel, sight: Sight): void {
    const [world, parts, roads] = [this.#world, this.#parts, this.#roads];
    this.#next -= dt;
    if (!world || !parts || !roads || this.#next > 0 || intel.level === 0 || intel.over) return;
    const response = RESPONSES[intel.level];
    let [active, armed] = [0, 0];
    for (const unit of this.#units) {
      if (unit.lost ? unit.living === 0 : unit.mode === 'leave') continue;
      active++;
      if (unit.armed) armed++;
    }
    if (active >= response.cars || this.#officers.length + 2 > MOST) return;
    // Nobody knows where they are, so more would only stand about.
    const from = intel.unseen < 20 ? intel.truth : intel.centre;
    const at = site(roads, from, intel.unseen < 20 ? intel.velocity : STILL, { visible: sight.visible, cars: this.#cars.near }, this.#random);
    if (!at) {
      this.#next = 0.25;
      return;
    }
    this.#next = this.#wave-- > 1 ? FIRST : response.every;
    const vehicle = this.#spawn({ x: at.x, y: this.#ground(at.x, at.y, at.z) ?? at.y, z: at.z }, at.heading);
    this.#units.push(new parts.Unit(world, vehicle, this.#units.length, roads, seeded(900 + this.#number), armed < response.armed));
  }

  #fly(dt: number, world: World, intel: Intel, wanted: boolean): void {
    this.#refuel -= dt;
    if (!this.#helicopter && wanted && this.#refuel <= 0 && this.#parts) {
      // From behind the player's back, and too far away to be seen anyway.
      world.camera.camera.getWorldDirection(forwards);
      this.#helicopter = new this.#parts.Helicopter(world, world.physics, intel, Math.atan2(-forwards.z, -forwards.x), world.scene);
    }
    const flying = this.#helicopter;
    if (!flying) return;
    flying.step(dt, intel, wanted, this.#hours < 6.5 || this.#hours > 18 ? 1 : 0);
    if (!flying.done) return;
    this.#refuel = flying.health <= 0 ? 90 : 10;
    flying.dispose();
    this.#helicopter = undefined;
  }

  /** Takes away whoever is not needed any more, unless somebody would see it. */
  #sweep({ truth, level }: Intel, { visible }: Sight): void {
    for (let i = this.#units.length - 1; i >= 0; i--) {
      const unit = this.#units[i];
      if (!unit) continue;
      const { vehicle, crew } = unit;
      for (let k = crew.length - 1; k >= 0; k--) {
        const officer = crew[k];
        if (!officer?.dead || officer.gone < BURIED || visible(officer.position.x, officer.position.y, officer.position.z)) continue;
        officer.dispose();
        crew.splice(k, 1);
      }
      const { x, y, z } = vehicle.position;
      const away = Math.hypot(x - truth.x, z - truth.z);
      const jammed = unit.mode === 'drive' && away > STUCK && (unit.slow > QUEUE || unit.pursuit.pilot.tries >= 3);
      const needless = unit.mode === 'leave' ? away > SPAWN.spare : unit.lost ? unit.living === 0 || level === 0 : unit.living === 0 ? crew.length > 0 || unit.time > 5 : jammed;
      if (!needless && away < SPAWN.gone) continue;
      if ((!unit.lost && visible(x, y, z)) || crew.some(({ onFoot, position }) => onFoot && visible(position.x, position.y, position.z))) continue;
      if (jammed) this.#next = Math.min(this.#next, 0.25);
      unit.dispose();
      this.#units.splice(i, 1);
      this.#left.push(vehicle);
    }
    // Their cars go when nobody sees it, unless the player has taken one.
    for (let i = this.#left.length - 1; i >= 0; i--) {
      const vehicle = this.#left[i];
      if (!vehicle) continue;
      const { x, y, z } = vehicle.position;
      const there = vehicles.of(vehicle.entity) === vehicle;
      if (there && (vehicle.occupants.some((occupant) => occupant !== null && occupant === this.#world?.player) || Math.hypot(x - truth.x, z - truth.z) < SPAWN.spare || visible(x, y, z))) continue;
      this.#fleet.delete(vehicle.entity);
      if (there) vehicles.remove(vehicle.entity);
      this.#left.splice(i, 1);
    }
    for (let i = this.#officers.length - 1; i >= 0; i--) if (this.#officers[i]?.disposed) this.#officers.splice(i, 1);
  }

  update(dt: number, alpha: number): void {
    for (const unit of this.#units) unit.update(dt);
    const { truth } = this.#intel;
    for (const officer of this.#officers) {
      officer.update(dt);
      const { x, z } = officer.position;
      const { person, onFoot } = officer;
      person.visible = Math.hypot(x - truth.x, z - truth.z) < (onFoot ? DRAWN : SEATED);
      // The roof's shadow hides that of whoever sits below, and each costs up to three draw calls. Every level of detail is another object.
      for (const part of person.actor.object.children) if ('isSkinnedMesh' in part) part.castShadow = onFoot;
    }
    this.#helicopter?.update(dt, alpha);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#helicopter?.dispose();
    this.#blocks?.dispose();
    for (const unit of this.#units.splice(0)) unit.dispose();
    this.#barriers?.dispose();
    this.#navigation?.dispose();
  }
}

const STILL = { x: 0, y: 0, z: 0 };
const forwards = new Vector3();

// After the traffic and the crowd, whose cars and people they go round.
systems.register({ id: 'ai/police', order: SystemOrder.ai + 40, create: () => new Police() });
