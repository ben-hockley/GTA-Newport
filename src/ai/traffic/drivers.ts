/** The people at the wheel, or at the handlebars. Each car has someone in it, but only those close to the camera are drawn. */
import type { Object3D } from 'three/webgpu';
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { people, type Person, type PersonRole } from '../../engine/people.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import type { Car } from './car.ts';

/** Metres within which drivers can be seen through the glass, and beyond which they are not drawn any more. */
const [SHOWN, HIDDEN] = [38, 50];
/** Nothing hides the rider of a motorbike, or that there is none. They count as this many times closer than they are. */
const IN_THE_OPEN = 0.36;
const MOST = 10;
/** Frames between two new people, because each takes a millisecond. */
const PAUSE = 4;
/** Metres below the road where a new driver waits to be seated. */
const UNDER = 4;
/** Metres by which a car has to be closer than another to get its person. */
const CLOSER = 8;
const ROLES: readonly PersonRole[] = ['civilian', 'civilian', 'civilian', 'civilian', 'pensioner', 'student', 'shopWorker', 'dockWorker'];
const OWN_ROLE: Readonly<Record<string, PersonRole>> = { motorbike: 'motorcyclist', ambulance: 'paramedic' };

/** Metres from the camera, as far as seeing the driver goes. */
const distance = ({ model, position }: Car['vehicle'], x: number, z: number): number =>
  Math.hypot(position.x - x, position.z - z) * (model === 'motorbike' ? IN_THE_OPEN : 1);

interface Driver {
  /** Sits there while nobody is drawn. */
  readonly entity: EntityId;
  person: Person | undefined;
  /** Parts of the person whose shadow is off, because the car around them has one. Each is a draw call in every shadow map. */
  readonly dark: Set<Object3D>;
}

export class Drivers {
  readonly #world: Pick<World, 'createEntity' | 'destroyEntity' | 'events' | 'get'>;
  readonly #all = new Map<Car, Driver>();
  readonly #random: () => number;
  #shown = 0;
  #pause = 0;
  #next = 0;

  constructor(world: Pick<World, 'createEntity' | 'destroyEntity' | 'events' | 'get'>, random: () => number) {
    this.#world = world;
    this.#random = random;
  }

  get shown(): number {
    return this.#shown;
  }

  /** Whether this is the driver of a car in the traffic. */
  carOf(occupant: EntityId): Car | undefined {
    for (const [car, { entity, person }] of this.#all) if (entity === occupant || person?.entity === occupant) return car;
    return undefined;
  }

  /** Who is drawn at the wheel. */
  personIn(car: Car): Person | undefined {
    return this.#all.get(car)?.person;
  }

  /** Once per fixed step, with everyone who is on the road. */
  step(cars: readonly Car[], x: number, z: number): void {
    this.#pause--;
    // All of them at the start, and then a few in each step.
    const count = this.#all.size === 0 ? cars.length : 4;
    for (let i = 0; i < count && cars.length > 0; i++) {
      this.#next = (this.#next + 1) % cars.length;
      const car = cars[this.#next];
      if (car) this.#check(car, x, z);
    }
    if (this.#pause <= 0 && people.ready) this.#show(x, z);
  }

  #check(car: Car, x: number, z: number): void {
    const { vehicle } = car;
    let driver = this.#all.get(car);
    if (car.mood === 'left' || car.scenery) return;
    if (!driver) {
      // Someone else has it.
      if (vehicle.occupants[0] != null) return;
      driver = { entity: this.#world.createEntity(), person: undefined, dark: new Set() };
      this.#all.set(car, driver);
      vehicle.occupants[0] = driver.entity;
    }
    const away = distance(vehicle, x, z);
    if (driver.person) {
      // Every level of detail is another object.
      for (const part of driver.person.actor.object.children) if (part.castShadow) {
        part.castShadow = false;
        driver.dark.add(part);
      }
      if (away > HIDDEN && vehicle.occupants[0] === driver.person.entity) this.#hide(car, driver);
    }
  }

  /** Someone for the closest car that seems to be empty. If there are enough people, the car furthest away loses its own. */
  #show(x: number, z: number): void {
    let [car, last]: [Car | undefined, Car | undefined] = [undefined, undefined];
    let [least, most] = [SHOWN, 0];
    for (const [each, { entity, person }] of this.#all) {
      const { occupants } = each.vehicle;
      const away = distance(each.vehicle, x, z);
      if (!person && away < least && occupants[0] === entity) [car, least] = [each, away];
      if (person && away > most && occupants[0] === person.entity) [last, most] = [each, away];
    }
    const driver = car && this.#all.get(car);
    if (!car || !driver) return;
    if (this.#shown >= MOST) {
      const other = last && this.#all.get(last);
      if (!last || !other || most < least + CLOSER) return;
      this.#hide(last, other);
    }
    this.#pause = PAUSE;
    const role = OWN_ROLE[car.vehicle.model] ?? ROLES[Math.floor(this.#random() * ROLES.length)] ?? 'civilian';
    const person = people.create({ seed: Math.floor(this.#random() * 2 ** 31), role });
    // Whoever seats them does so in the next frame. Until then they are under the road, or the car would run them over.
    const { x: atX, y, z: atZ } = car.vehicle.position;
    [feet.x, feet.y, feet.z] = [atX, y - UNDER, atZ];
    person.place(feet, 0);
    car.vehicle.occupants[0] = person.entity;
    driver.person = person;
    this.#shown++;
  }

  #hide(car: Car, driver: Driver): void {
    car.vehicle.occupants[0] = driver.entity;
    driver.person?.dispose();
    driver.person = undefined;
    driver.dark.clear();
    this.#shown--;
  }

  /** The driver is out of the car, whatever took them out. Returns whether anyone was in it. */
  left(car: Car): boolean {
    const driver = this.#all.get(car);
    if (!driver) return false;
    this.#all.delete(car);
    const { person } = driver;
    this.#world.destroyEntity(driver.entity);
    if (!person) return true;
    this.#shown--;
    light(driver);
    // Not before they are on their feet again.
    if (person.held) {
      person.onRelease = () => {
        people.adopt(person);
        // They were shot at the wheel.
        if (this.#world.get(person.entity, 'damageable')?.health === 0) ragdolls.drop(person.entity, { stays: true });
      };
    }
    else people.adopt(person);
    return true;
  }

  /** Opens the door and runs, if there is room beside the car. */
  getOut(car: Car): boolean {
    const driver = this.#all.get(car);
    const person = driver?.person;
    const { vehicle } = car;
    if (!driver || !person?.held || Math.abs(vehicle.speed) > 1) return false;
    const { x, y, z, w } = vehicle.rotation;
    // To the right of the car, where the driver sits, and otherwise to the left.
    const [rx, rz] = [1 - 2 * (y * y + z * z), 2 * (x * z - w * y)];
    for (const side of [1, -1]) {
      const out = side * (car.size.width / 2 + 0.55);
      feet.x = vehicle.position.x + rx * out;
      feet.y = vehicle.position.y + 0.04;
      feet.z = vehicle.position.z + rz * out;
      if (!person.actor.fits(feet)) continue;
      vehicle.occupants[0] = null;
      this.#all.delete(car);
      this.#shown--;
      light(driver);
      this.#world.destroyEntity(driver.entity);
      person.actor.release({ feet, heading: Math.atan2(-rx * side, -rz * side) });
      this.#world.events.emit('vehicleExited', { vehicle: vehicle.entity, occupant: person.entity, seat: 0 });
      people.adopt(person);
      return true;
    }
    return false;
  }

  /** The car goes, and the driver with it. Call it before the vehicle is removed. */
  drop(car: Car): void {
    const driver = this.#all.get(car);
    if (!driver) return;
    if (driver.person) this.#hide(car, driver);
    this.#all.delete(car);
    car.vehicle.occupants[0] = null;
    this.#world.destroyEntity(driver.entity);
  }

  dispose(): void {
    for (const car of [...this.#all.keys()]) this.drop(car);
  }
}

function light({ dark }: Driver): void {
  for (const part of dark) part.castShadow = true;
  dark.clear();
}

const feet: { -readonly [K in keyof Vec3]: Vec3[K] } = { x: 0, y: 0, z: 0 };
