import { Frustum, Matrix4, Sphere, Vector3 } from 'three/webgpu';
import type { MapData } from '../../../tools/map/types.ts';
import type { LaneFile, PlaceFile } from '../../../tools/roads/types.ts';
import { actors } from '../../engine/actors.ts';
import { barks } from '../../engine/barks.ts';
import type { Drivable, EntityId, System, Transform, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { racing } from '../../engine/racing.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { crossings, signals, signalState } from '../../engine/signals.ts';
import { type SoundHandle, sounds } from '../../engine/sounds.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import type { Car } from './car.ts';
import { Demand } from './demand.ts';
import { Drivers } from './drivers.ts';
import { roadModels, SIZES } from './models.ts';
import { Network } from './network.ts';
import { Parking } from './parking.ts';
import { Population, type View } from './population.ts';
import { Reactions } from './reactions.ts';
import { Simulation, type Surroundings } from './simulation.ts';
import type { Things } from './things.ts';

/** Vehicles that drive about, by the graphics setting. */
const LIMITS = { low: 18, medium: 30, high: 38 } as const;
const SOLID = queryGroups('static');
/** Metres from the camera within which drivers mind people. */
const PEOPLE_REACH = 110;
/** `MAX_CARS` in `src/vehicles/visual/renderer.ts`, with a few to spare. Vehicles beyond that would be there but not be drawn. */
const DRAWN = 126;
/** Places kept for the parked cars of the centre (`src/vehicles/interaction/bays.ts`), which come when their streets do. */
const [KEPT, CENTRE_Z, CENTRE_REACH] = [64, 150, 750];
/** The hours when cars have their lights on, and the visibility in metres below which they do too. */
const [DAWN, DUSK, MURK] = [7.4, 16.4, 900];

const middle = { x: 0, y: 0, z: 0 };

function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** What the camera shows. */
class Sight implements View {
  x = 0;
  z = 0;
  playerX = 0;
  playerZ = 0;
  speed = 0;
  /** Since the last step, to another part of town. */
  jumped = false;
  readonly #eye = new Vector3();
  readonly #way = new Vector3();
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #ball = new Sphere(new Vector3(), 3.5);
  readonly #hit = new CastHit();
  readonly #world: World;

  constructor(world: World) {
    this.#world = world;
  }

  look(): void {
    const { camera } = this.#world.camera;
    this.#eye.setFromMatrixPosition(camera.matrixWorld);
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    this.jumped = Math.hypot(this.#eye.x - this.x, this.#eye.z - this.z) > 50;
    this.x = this.#eye.x;
    this.z = this.#eye.z;
  }

  frames(x: number, y: number, z: number): boolean {
    this.#ball.center.set(x, y, z);
    return this.#frustum.intersectsSphere(this.#ball);
  }

  hides(x: number, y: number, z: number): boolean {
    // Its roof, and both ends of the longest one.
    for (const [dx, dz, up] of CORNERS) {
      const way = this.#way.set(x + dx, y + up, z + dz).sub(this.#eye);
      const length = way.length();
      if (length < 1 || !castRay(this.#world.physics, this.#eye, way.divideScalar(length), length - 0.5, SOLID, this.#hit)) return false;
    }
    return true;
  }
}
const CORNERS = [[0, 0, 1.9], [2.2, 2.2, 1], [-2.2, -2.2, 1], [2.2, -2.2, 1], [-2.2, 2.2, 1]] as const;

/** Everyone else on the roads. */
class Traffic implements System, Surroundings {
  #world: World | undefined;
  #simulation: Simulation | undefined;
  #population: Population | undefined;
  #parking: Parking | undefined;
  #drivers: Drivers | undefined;
  #reactions: Reactions | undefined;
  #sight: Sight | undefined;
  readonly #horns = new Map<Car, SoundHandle>();
  #stop: (() => void)[] = [];
  #hours = 12;
  #visibility = 10_000;
  #steps = 0;
  /** What `gather` needs while it goes through the vehicles. */
  #things: Things | undefined;
  #dt = 0;
  readonly #seated = new Set<EntityId>();
  #driven: EntityId | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    const [lanes, places, roads, districts, landmarks, river, rail] = await Promise.all([
      import('../../../data/generated/nav/lanes.json'), import('../../../data/generated/nav/places.json'), import('../../../data/map/roads.json'),
      import('../../../data/map/districts.json'), import('../../../data/map/landmarks.json'), import('../../../data/map/river.json'), import('../../../data/map/rail.json'),
    ]);
    // The JSON's strings and pairs are wider than the types, which the tests of those folders check.
    const map = { landmarks: landmarks.default.landmarks, river: river.default, districts: districts.default, roads: roads.default, rail: rail.default } as unknown as MapData;
    const reserves = new Set(map.roads.roads.filter((road) => (road.centralReserve ?? 0) > 0).map(({ id }) => id));
    const network = new Network(lanes.default as unknown as LaneFile, reserves);
    const random = randomFrom(20_260_730);
    const simulation = new Simulation(network, vehicles, this, random);
    const parking = new Parking(network, places.default as unknown as PlaceFile);
    simulation.parking = parking;
    const drivers = new Drivers(world, random);
    const reactions = new Reactions(simulation, drivers, {
      hears: (car) => Math.hypot(car.vehicle.position.x - (this.#sight?.x ?? 0), car.vehicle.position.z - (this.#sight?.z ?? 0)) < 28,
      // Those who are not drawn have no place of their own.
      say: (car, about) => { barks.say(drivers.personIn(car)?.entity ?? car.vehicle.entity, about); },
    }, random);
    this.#simulation = simulation;
    this.#parking = parking;
    this.#drivers = drivers;
    this.#reactions = reactions;
    this.#sight = new Sight(world);
    this.#population = new Population(simulation, new Demand(network, map), parking, [], random);
    simulation.hooks.horn = (car, seconds) => {
      this.#sound(car);
      if (seconds > 0.8 && car.reason === 'thing') reactions.shout(car, 'blocked');
    };
    simulation.hooks.gone = (car) => { this.#forget(car); };
    simulation.hooks.end = (car) => { simulation.remove(car); };
    simulation.hooks.crash = (car, strength) => { reactions.crash(car, strength, this.#isPlayerAt(car)); };
    this.#listen(world, simulation, drivers, reactions);
  }

  #listen(world: World, simulation: Simulation, drivers: Drivers, reactions: Reactions): void {
    const { events } = world;
    this.#stop = [
      events.on('timeChanged', ({ hours }) => {
        this.#hours = hours;
        if (this.#population) this.#population.hours = hours;
      }),
      events.on('weatherChanged', ({ roadGrip, visibility }) => {
        this.#visibility = visibility;
        // On a wet road and in fog people are a little more careful, but not as much as they should be.
        simulation.pace = Math.min(1 - (1 - roadGrip) * 0.45, visibility < 300 ? 0.7 + visibility / 1000 : 1);
        simulation.caution = 1 + (1 - roadGrip) * 1.2;
      }),
      events.on('shotFired', ({ origin, audibleRadius }) => { reactions.shot(origin, audibleRadius); }),
      events.on('explosion', ({ position, radius }) => { reactions.explosion(position, radius); }),
      events.on('vehicleExited', ({ vehicle, occupant }) => {
        const car = simulation.of(vehicle);
        if (!car || drivers.carOf(occupant) !== car) return;
        // Pulled out.
        drivers.left(car);
        simulation.giveUp(car);
        car.vehicle.lights.indicators = 'off';
      }),
      events.on('vehicleEntered', ({ vehicle, occupant, seat }) => {
        const car = simulation.of(vehicle);
        if (car && seat === 0 && drivers.carOf(occupant) !== car) simulation.forget(car);
      }),
      events.on('death', ({ entity }) => {
        // Shot through the window: the car rolls to a stop with them in it.
        const seat = drivers.carOf(entity);
        if (seat) simulation.giveUp(seat);
        const car = simulation.of(entity);
        if (!car) return;
        // Nobody survives that in the car.
        drivers.drop(car);
        simulation.giveUp(car);
      }),
      events.on('damage', ({ target, hit }) => {
        if (hit.type !== 'fire') return;
        const car = simulation.of(target);
        if (car && car.mood !== 'left') reactions.fire(car);
      }),
    ];
  }

  fixedUpdate(dt: number): void {
    const [world, simulation, population, sight, drivers, reactions] = [this.#world, this.#simulation, this.#population, this.#sight, this.#drivers, this.#reactions];
    if (!world || !simulation || !population || !sight || !drivers || !reactions) return;
    if (this.#steps++ === 0) {
      population.models = roadModels(vehicles.models);
      // Everything that stands about has to be known before the first car comes.
      simulation.things.begin();
      this.gather(simulation.things, 0);
      simulation.things.end();
    }
    sight.look();
    this.#findPlayer(world, sight);
    population.limit = LIMITS[world.settings.graphics.preset];
    population.share = racing.traffic;
    if (this.#steps % 60 === 1 || sight.jumped) population.room = this.#countRoom(world, sight);
    population.step(sight);
    if (this.#steps % 60 === 1) this.#checkBays(simulation);
    this.#listenToPlayer(world, reactions);
    reactions.step(dt);
    simulation.step(dt);
    drivers.step(simulation.cars, sight.x, sight.z);
    this.#switchLights(simulation);
    for (const [car, horn] of this.#horns) {
      if (car.horn > 0) horn.move(car.vehicle.position);
      else {
        horn.stop(0.06);
        this.#horns.delete(car);
      }
    }
  }

  // --- The player --------------------------------------------------------------------------------

  #findPlayer(world: World, sight: Sight): void {
    this.#driven = undefined;
    sight.speed = 0;
    const at = world.get(world.player, 'transform')?.position;
    // Pages without a player have a camera.
    sight.playerX = at?.x ?? sight.x;
    sight.playerZ = at?.z ?? sight.z;
    world.each('drivable', this.#findDriven);
    const car = this.#ownCar;
    if (!car) return;
    sight.playerX = car.position.x;
    sight.playerZ = car.position.z;
    sight.speed = Math.abs(car.speed);
  }

  get #ownCar(): Vehicle | undefined {
    return this.#driven === undefined ? undefined : vehicles.of(this.#driven);
  }

  readonly #findDriven = ({ occupants }: Drivable, entity: EntityId): void => {
    if (occupants[0] === this.#world?.player) this.#driven = entity;
  };

  #listenToPlayer(world: World, reactions: Reactions): void {
    const car = this.#ownCar;
    if (!car) {
      this.#walkUp(world);
      return;
    }
    if (!world.input.held('horn')) return;
    const { x, y, z, w } = car.rotation;
    reactions.horn(car.position, -2 * (x * z + w * y), -(1 - 2 * (x * x + y * y)));
  }

  /** Nobody drives off, or backs away, in the moment when the player walks up to a car that stands. */
  #walkUp(world: World): void {
    const feet = actors.of(world.player)?.feet;
    if (!feet) return;
    for (const car of this.#simulation?.cars ?? []) {
      const { x, y, z } = car.vehicle.position;
      if (car.v > 1.2 || car.panic > 0 || car.courage <= 0 || Math.hypot(x - feet.x, z - feet.z) > car.half + 1.6 || Math.abs(y - feet.y) > 2) continue;
      car.wary = 0.5;
    }
  }

  #isPlayerAt({ vehicle, half }: Car): boolean {
    const other = this.#ownCar;
    return other !== undefined && Math.hypot(other.position.x - vehicle.position.x, other.position.z - vehicle.position.z) < half + 4;
  }

  // --- What the drivers see ----------------------------------------------------------------------

  signal(signal: Parameters<Surroundings['signal']>[0]): ReturnType<Surroundings['signal']> {
    return signalState(signal, signals.seconds);
  }

  crossing(id: string): boolean {
    return crossings.busy(id);
  }

  gather(things: Things, dt: number): void {
    const world = this.#world;
    const sight = this.#sight;
    if (!world || !sight) return;
    this.#things = things;
    this.#dt = dt;
    this.#seated.clear();
    world.each('drivable', this.#addVehicle);
    world.each('transform', this.#addPerson);
  }

  /** Whoever is on foot. */
  readonly #addPerson = (_: Transform, entity: EntityId): void => {
    const actor = actors.of(entity);
    const [world, sight] = [this.#world, this.#sight];
    if (!actor || !world || !sight || this.#seated.has(entity)) return;
    const { feet, animator: { velocity } } = actor;
    if (Math.abs(feet.x - sight.x) > PEOPLE_REACH || Math.abs(feet.z - sight.z) > PEOPLE_REACH) return;
    this.#things?.add(entity, entity === world.player ? 'player' : 'person', feet, velocity.x, velocity.z, 0.3, 0.3, 0, -1, this.#dt);
  };

  readonly #addVehicle = ({ occupants }: Drivable, entity: EntityId): void => {
    for (const occupant of occupants) if (occupant !== null) this.#seated.add(occupant);
    const vehicle = vehicles.of(entity);
    const size = vehicle && SIZES.get(vehicle.model);
    if (!vehicle || !size || this.#simulation?.of(entity)) return;
    const puller = vehicle.pulledBy && this.#simulation?.of(vehicle.pulledBy.entity);
    // Drivers know the length of a lorry in its lane. Only a trailer that stands across the road counts by itself.
    if (puller && !puller.loose) return;
    const { position, rotation: { x, y, z, w }, velocity } = vehicle;
    const [ahead, across] = [-(1 - 2 * (x * x + y * y)), -2 * (x * z + w * y)];
    middle.x = position.x - across * size.shift;
    middle.y = position.y;
    middle.z = position.z - ahead * size.shift;
    this.#things?.add(entity, entity === this.#driven ? 'player' : 'vehicle', middle, velocity.x, velocity.z, size.length / 2, size.width / 2, across, ahead, this.#dt);
  };

  /** How many of the vehicles that can be drawn are left for the traffic. */
  #countRoom(world: World, { x, z }: Sight): number {
    this.#others = 0;
    world.each('drivable', this.#countOther);
    return Math.max(0, DRAWN - (Math.hypot(x, z - CENTRE_Z) < CENTRE_REACH ? Math.max(KEPT, this.#others) : this.#others));
  }
  #others = 0;
  readonly #countOther = (_: Drivable, entity: EntityId): void => {
    if (!this.#ofTraffic(entity)) this.#others++;
  };

  /** Cars that do not belong to the traffic stand in some bays. */
  #checkBays({ things }: Simulation): void {
    for (const bay of this.#parking?.bays ?? []) {
      bay.taken = false;
      for (let i = 0; i < things.count && !bay.taken; i++) {
        const thing = things.list[i];
        bay.taken = thing !== undefined && thing.kind !== 'person' && !this.#ofTraffic(thing.entity) && (thing.x - bay.x) ** 2 + (thing.z - bay.z) ** 2 < 9;
      }
    }
  }

  #ofTraffic(entity: EntityId | null): boolean {
    return entity !== null && this.#simulation?.of(entity) !== undefined;
  }

  // --- Lights and horns --------------------------------------------------------------------------

  #switchLights({ cars }: Simulation): void {
    for (const car of cars) {
      if (car.mood === 'parked' || car.mood === 'left') continue;
      // Not everybody at the same minute.
      const own = ((car.number * 7) % 10) / 14;
      car.vehicle.lights.head = this.#hours < DAWN - own || this.#hours > DUSK + own || this.#visibility < MURK * (0.6 + own);
    }
  }

  #sound(car: Car): void {
    this.#horns.get(car)?.stop(0.02);
    this.#horns.set(car, sounds.play('car-horn', { at: car.vehicle.position, rate: 0.9 + ((car.number * 13) % 20) / 100 }));
  }

  #forget(car: Car): void {
    this.#horns.get(car)?.stop(0.05);
    this.#horns.delete(car);
    this.#drivers?.drop(car);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    for (const horn of this.#horns.values()) horn.stop();
    this.#horns.clear();
    this.#drivers?.dispose();
  }
}

// After the signals and crossings have moved on.
systems.register({ id: 'ai/traffic', order: SystemOrder.ai, create: () => new Traffic() });
