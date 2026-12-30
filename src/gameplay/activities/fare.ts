/** One passenger of the taxi: waits on the pavement, gets in, and out again. */
import { Vector3 } from 'three/webgpu';
import type { World } from '../../engine/contracts.ts';
import { people, type Person, type PersonRole } from '../../engine/people.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { sounds } from '../../engine/sounds.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import data from '../../../data/activities/stops.json';

export interface Stop {
  readonly id: string;
  readonly place: string;
  /** Where people stand, and the road beside them. */
  readonly at: readonly [x: number, y: number, z: number];
  readonly road: readonly [x: number, y: number, z: number];
}

export const STOPS = data as readonly unknown[] as readonly Stop[];

const ROLES: readonly PersonRole[] = ['civilian', 'civilian', 'pensioner', 'student', 'shopWorker', 'dockWorker'];
/** Metres a second, and metres from the door at which they get in. */
const [WALK, HANDLE] = [2.2, 0.5];
/** Seconds after which they get in from wherever they have got to. */
const PATIENCE = 9;
/** Metres from the middle of a car to someone beside its rear door: to the side, and backwards. */
const [SIDE, BACK] = [1.45, 0.75];

export class Fare {
  readonly from: Stop;
  readonly to: Stop;
  readonly person: Person;
  #vehicle: Vehicle | undefined;
  #walked = 0;
  readonly #feet = new Vector3();
  readonly #door = new Vector3();
  readonly #velocity = new Vector3();
  #heading = 0;

  constructor(from: Stop, to: Stop, seed: number) {
    this.from = from;
    this.to = to;
    this.person = people.create({ seed, role: ROLES[seed % ROLES.length] ?? 'civilian' });
    this.#feet.set(...from.at);
    // They look out for the taxi.
    this.#heading = Math.atan2(-(from.road[0] - from.at[0]), -(from.road[2] - from.at[2]));
    this.person.place(this.#feet, this.#heading);
    this.person.solid = true;
    // Knocked over, and up again.
    this.person.onRelease = ({ feet, heading }) => {
      this.#feet.copy(feet);
      this.#heading = heading;
    };
  }

  /** Alive, and still with the taxi once they are in it. */
  well(world: World): boolean {
    const [{ person }, vehicle] = [this, this.#vehicle];
    return world.get(person.entity, 'damageable')?.health !== 0 && (!vehicle || vehicle.occupants[seatOf(vehicle)] === person.entity);
  }

  get inside(): boolean {
    return this.#vehicle !== undefined;
  }

  /** To the car, as long as it stands. Returns whether they are in it. */
  board(dt: number, vehicle: Vehicle, stands: boolean): boolean {
    const { person } = this;
    if (this.#vehicle) return true;
    if (!stands || person.held) {
      this.#velocity.set(0, 0, 0);
      person.move(this.#feet, this.#heading, this.#velocity);
      this.#walked = 0;
      return false;
    }
    this.#walked += dt;
    // The side that is closer to them.
    const side = beside(vehicle, -1, this.#door).distanceToSquared(this.#feet) < beside(vehicle, 1, this.#velocity).distanceToSquared(this.#feet) ? -1 : 1;
    const way = this.#velocity.copy(beside(vehicle, side, this.#door)).sub(this.#feet);
    const far = Math.hypot(way.x, way.z);
    if (far < HANDLE || this.#walked > PATIENCE) {
      this.#sit(vehicle);
      return true;
    }
    way.multiplyScalar(WALK / Math.max(far, 0.01));
    this.#feet.addScaledVector(way, dt);
    this.#heading = Math.atan2(-way.x, -way.z);
    person.move(this.#feet, this.#heading, way);
    return false;
  }

  #sit(vehicle: Vehicle): void {
    const { person } = this;
    this.#vehicle = vehicle;
    person.solid = false;
    vehicle.occupants[seatOf(vehicle)] = person.entity;
    person.actor.hold();
    sounds.play('car-door-close', { at: vehicle.position, volume: 0.8 });
  }

  /** Back on the pavement, and off about their own business. */
  leave(world: World): void {
    const [{ person }, vehicle] = [this, this.#vehicle];
    this.#vehicle = undefined;
    if (!vehicle) {
      this.#adopt(world);
      return;
    }
    const seat = seatOf(vehicle);
    if (vehicle.occupants[seat] === person.entity) vehicle.occupants[seat] = null;
    if (person.held) {
      const [left, right] = [beside(vehicle, -1, this.#door), beside(vehicle, 1, this.#feet)];
      const feet = person.actor.fits(left) || !person.actor.fits(right) ? left : right;
      person.actor.release({ feet, heading: Math.atan2(vehicle.position.x - feet.x, vehicle.position.z - feet.z) });
      world.events.emit('vehicleExited', { vehicle: vehicle.entity, occupant: person.entity, seat });
      sounds.play('car-door-open', { at: feet, volume: 0.8 });
    }
    this.#adopt(world);
  }

  #adopt(world: World): void {
    const { person } = this;
    person.onRelease = undefined;
    people.adopt(person);
    if (!person.held && world.get(person.entity, 'damageable')?.health === 0) ragdolls.drop(person.entity, { stays: true });
  }

  /** Gone at once, such as when another game is loaded. */
  dispose(): void {
    const vehicle = this.#vehicle;
    if (vehicle) vehicle.occupants[seatOf(vehicle)] = null;
    this.#vehicle = undefined;
    this.person.dispose();
  }
}

/** In the back, if there is one. */
const seatOf = ({ occupants }: Vehicle): number => (occupants.length > 2 ? 2 : 1);

/** The ground beside a rear door: -1 is on the left. */
function beside({ position, rotation: { x, y, z, w } }: Vehicle, side: 1 | -1, out: Vector3): Vector3 {
  const [rx, rz] = [1 - 2 * (y * y + z * z), 2 * (x * z - w * y)];
  // Right, turned a quarter to the left, is ahead.
  return out.set(position.x + rx * side * SIDE - rz * BACK, position.y + 0.04, position.z + rz * side * SIDE + rx * BACK);
}

/** Pounds for a ride of so many metres, and seconds that it may take. */
export const fareFor = (metres: number): number => Math.round(8 + metres / 14);
export const timeFor = (metres: number): number => Math.round(22 + metres / 8.5);
/** Of what is left of the time, this much of the fare comes on top. */
export const TIP = 0.6;

/** Two places for the next ride: one close to the taxi, and one that is worth the drive. */
export function ride(x: number, z: number, random: () => number, last?: Stop): [Stop, Stop] | undefined {
  const far = ({ road }: Stop, ax: number, az: number): number => Math.hypot(road[0] - ax, road[2] - az);
  const near = STOPS.filter((stop) => stop !== last && far(stop, x, z) > 50).toSorted((a, b) => far(a, x, z) - far(b, x, z)).slice(0, 5);
  const from = near[Math.floor(random() * near.length)];
  if (!from) return undefined;
  const goals = STOPS.filter((stop) => far(stop, from.road[0], from.road[2]) > 300 && far(stop, from.road[0], from.road[2]) < 1300);
  const to = goals[Math.floor(random() * goals.length)];
  return to && [from, to];
}
