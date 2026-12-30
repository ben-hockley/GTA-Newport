import { Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { EntityId, System, Transform, Vec3, World } from '../../engine/contracts.ts';
import { people } from '../../engine/people.ts';
import { type RaceField, racing, type RacerPlan } from '../../engine/racing.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Suspect, type SuspectPlan, suspects } from '../../engine/suspects.ts';
import { gameState } from '../../engine/state.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { Cars } from '../crowd/cars.ts';
import { seeded } from '../crowd/random.ts';
import { perception } from '../perception/perception.ts';
import type { Around, Walker } from '../police/pilot.ts';
import type { Roads } from '../police/roads.ts';
import { createSpot } from '../traffic/network.ts';
import type { LaneFile } from '../../../tools/roads/types.ts';
import type { Motorist } from './motorist.ts';
import { Rival } from './rival.ts';
import { Runaway } from './runaway.ts';

/** Metres around the player in which they look at other vehicles, and at people. */
const [LOOK, PEOPLE] = [170, 110];
/** Metres within which a driver is drawn. */
const SEEN = 50;
/** After a race, metres from the camera at which a car goes, or behind it, and seconds after which it goes anyway. */
const [GONE, BEHIND, LINGER] = [110, 22, 20];

/** Metres from the player at which a suspect comes on to the road, and the least of them. */
const [COMES, AT_LEAST] = [190, 110];

/** Clean and bright, so that nobody takes a rival or a suspect for one of the traffic: blue, yellow, white and orange. */
const PAINTS = [0x1246b8, 0xe0b400, 0xe6e6e0, 0xd2560a] as const;

function paint<T extends Motorist>(rival: T, place: number): T {
  // Its number plate stays as it is.
  vehicles.painter?.write(rival.vehicle, { colour: PAINTS[place % PAINTS.length] ?? 0, metallic: 0, dirt: 0, plate: -1, smashed: [] });
  return rival;
}

/** Those who race the player, and those who flee from them. docs/activities.md explains them. */
class Racing implements System {
  #world: World | undefined;
  readonly #cars = new Cars();
  readonly #walkers: Walker[] = [];
  #walking = 0;
  #odd = false;
  #number = 0;
  #field: Field | undefined;
  readonly #runaways: Runaway[] = [];
  /** Undefined until somebody has to flee. */
  #roads: Roads | undefined;
  #loading = false;
  readonly #random = seeded(5353);
  readonly #spot = createSpot();
  /** Of races and chases that are over. */
  readonly #late: { readonly rival: Motorist; seconds: number }[] = [];
  readonly #view = new Vector3();
  readonly #here = new Vector3();
  readonly #around: Around;
  #stop: (() => void) | undefined;

  constructor() {
    const [cars, walkers, walking] = [this.#cars, this.#walkers, (): number => this.#walking];
    this.#around = {
      get cars() { return cars.near; },
      walkers,
      get walking() { return walking(); },
      blocked: (from, to) => !perception.clear(from, to),
    };
  }

  init(world: World): void {
    this.#world = world;
    racing.provide({ enter: (line, plans) => this.#enter(world, line, plans) });
    suspects.provide({ send: (plan) => this.#send(world, plan) });
    // Another game is loaded.
    this.#stop = gameState.onChange((state) => { if (state === 'loading') this.#clear(); });
  }

  #enter(world: World, line: readonly Readonly<Vec3>[], plans: readonly RacerPlan[]): RaceField {
    this.#field?.end();
    const field = new Field(plans.map((plan, i) => paint(new Rival(world, line, plan, ++this.#number), i)), (rivals) => {
      for (const rival of rivals) this.#late.push({ rival, seconds: 0 });
      if (this.#field === field) this.#field = undefined;
    });
    this.#field = field;
    return field;
  }

  #send(world: World, plan: SuspectPlan): Suspect | undefined {
    const roads = this.#roads;
    if (!roads) {
      this.#load();
      return undefined;
    }
    const { x, y, z } = plan.near;
    const angle = this.#random() * Math.PI * 2;
    const place = roads.nearest({ x: x + Math.cos(angle) * COMES, y, z: z + Math.sin(angle) * COMES }, Math.cos(angle), Math.sin(angle), 60);
    const spot = place?.track.at(place.s, this.#spot);
    if (!spot || Math.hypot(spot.x - x, spot.z - z) < AT_LEAST || this.#seen(world, spot)) return undefined;
    // On top of nobody.
    this.#cars.look(world, spot, 12);
    if (this.#cars.near.some((car) => Math.hypot(car.x - spot.x, car.z - spot.z) < 9)) return undefined;
    const vehicle = vehicles.spawn(plan.model, { x: spot.x, y: spot.y, z: spot.z }, Math.atan2(spot.tx, -spot.tz));
    const runaway = paint(new Runaway(world, vehicle, ++this.#number, roads, this.#random, plan), this.#number);
    this.#runaways.push(runaway);
    return runaway;
  }

  #load(): void {
    if (this.#loading) return;
    this.#loading = true;
    Promise.all([import('../../../data/generated/nav/lanes.json'), import('../../../data/map/roads.json'), import('../traffic/network.ts'), import('../police/roads.ts')]).then(([lanes, roads, network, { Roads }]) => {
      const { roads: all } = roads.default as unknown as { roads: readonly { id: string; centralReserve?: number }[] };
      const reserves = new Set(all.filter((road) => (road.centralReserve ?? 0) > 0).map(({ id }) => id));
      this.#roads = new Roads(new network.Network(lanes.default as unknown as LaneFile, reserves));
    }).catch(console.error);
  }

  fixedUpdate(dt: number): void {
    const [world, field] = [this.#world, this.#field];
    if (!world || (!field && this.#late.length === 0 && this.#runaways.length === 0)) return;
    const here = world.get(world.player, 'transform')?.position ?? world.camera.camera.position;
    this.#here.copy(here);
    this.#cars.look(world, here, LOOK);
    this.#odd = !this.#odd;
    if (this.#odd) {
      this.#walking = 0;
      world.each('transform', this.#addPerson);
    }
    if (field) {
      this.#seat(field.racers);
      for (const rival of field.racers) this.#step(rival, dt, field.lead, here);
    }
    if (this.#roads) this.#roads.free = true;
    this.#seat(this.#runaways);
    for (let i = this.#runaways.length - 1; i >= 0; i--) {
      const runaway = this.#runaways[i];
      if (!runaway) continue;
      this.#step(runaway, dt, 0, here);
      if (!runaway.released) continue;
      this.#runaways.splice(i, 1);
      this.#late.push({ rival: runaway, seconds: 0 });
    }
    for (let i = this.#late.length - 1; i >= 0; i--) {
      const late = this.#late[i];
      if (!late) continue;
      late.seconds += dt;
      if (this.#seen(world, late.rival.vehicle.position) && late.seconds < LINGER) this.#step(late.rival, dt, 0, here);
      else {
        late.rival.remove(world.player);
        this.#late.splice(i, 1);
      }
    }
  }

  #step(rival: Motorist, dt: number, lead: number, here: Readonly<Vec3>): void {
    const { x, z } = rival.vehicle.position;
    const away = Math.hypot(x - here.x, z - here.z);
    if (rival.person) rival.person.visible = away < SEEN;
    rival.step(dt, this.#around, lead, away);
  }

  /** At most one in a step, because dressing somebody takes a millisecond. */
  #seat(drivers: readonly Motorist[]): void {
    if (!people.ready) return;
    const rival = drivers.find((each) => !each.seated && !each.out);
    rival?.sit(people.create({ seed: 5300 + ++this.#number, role: this.#number % 3 === 0 ? 'student' : 'civilian' }));
  }

  /** Whether the camera could show a car there. */
  #seen(world: World, { x, y, z }: Readonly<Vec3>): boolean {
    const { camera } = world.camera;
    const away = camera.position.distanceTo(this.#view.set(x, y, z));
    if (away > GONE) return false;
    camera.getWorldDirection(this.#view);
    const ahead = (x - camera.position.x) * this.#view.x + (y - camera.position.y) * this.#view.y + (z - camera.position.z) * this.#view.z;
    return ahead > 0 || away < BEHIND;
  }

  /** People on foot, whom the cars go round. */
  readonly #addPerson = (_: Transform, entity: EntityId): void => {
    const actor = actors.of(entity);
    if (!actor || actor.held) return;
    const { feet, animator: { velocity } } = actor;
    if (Math.abs(feet.x - this.#here.x) > PEOPLE || Math.abs(feet.z - this.#here.z) > PEOPLE) return;
    let walker = this.#walkers[this.#walking];
    if (!walker) this.#walkers.push((walker = { entity, x: 0, y: 0, z: 0, vx: 0, vz: 0 }));
    this.#walking++;
    walker.entity = entity;
    [walker.x, walker.y, walker.z, walker.vx, walker.vz] = [feet.x, feet.y, feet.z, velocity.x, velocity.z];
  };

  #clear(): void {
    const world = this.#world;
    this.#field?.end();
    if (world) for (const rival of [...this.#runaways, ...this.#late.map((late) => late.rival)]) rival.remove(world.player);
    this.#runaways.length = 0;
    this.#late.length = 0;
  }

  dispose(): void {
    this.#stop?.();
    this.#clear();
    racing.provide(undefined);
    suspects.provide(undefined);
  }
}

class Field implements RaceField {
  readonly racers: readonly Rival[];
  lead = 0;
  readonly #left: (rivals: readonly Rival[]) => void;
  #over = false;

  constructor(racers: readonly Rival[], left: (rivals: readonly Rival[]) => void) {
    this.racers = racers;
    this.#left = left;
  }

  go(): void {
    for (const rival of this.racers) rival.going = true;
  }

  end(): void {
    if (this.#over) return;
    this.#over = true;
    this.#left(this.racers);
  }
}

systems.register({ id: 'ai/racing', order: SystemOrder.ai + 40, create: () => new Racing() });
