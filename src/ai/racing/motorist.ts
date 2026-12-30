/** Someone at the wheel of a car that is theirs until the player, a crash or a bullet takes it from them. */
import type { EntityId, World } from '../../engine/contracts.ts';
import { people, type Person } from '../../engine/people.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { type Around, Pilot } from '../police/pilot.ts';

export abstract class Motorist {
  readonly vehicle: Vehicle;
  readonly pilot: Pilot;
  person: Person | undefined;
  protected readonly world: World;
  #out = false;
  /** Whether anyone has ever sat at the wheel. */
  #seated = false;

  constructor(world: World, vehicle: Vehicle, number: number) {
    this.world = world;
    this.vehicle = vehicle;
    this.pilot = new Pilot(vehicle, number);
  }

  get seated(): boolean {
    return this.#seated;
  }

  /** Nobody drives it any more. */
  get out(): boolean {
    return this.#out;
  }

  sit(person: Person): void {
    this.person = person;
    this.#seated = true;
    person.solid = false;
    this.vehicle.occupants[0] = person.entity;
    person.actor.hold();
    // Pulled out or thrown off, they are one of the crowd.
    person.onRelease = () => {
      this.person = undefined;
      people.adopt(person);
      if (this.world.get(person.entity, 'damageable')?.health === 0) ragdolls.drop(person.entity, { stays: true });
    };
  }

  /** Whether someone other than its driver has the car, or nobody can drive it any more. */
  get #lost(): boolean {
    const { vehicle, person } = this;
    if (vehicle.wrecked || vehicle.power <= 0) return true;
    if (!person) return vehicle.occupants[0] != null || this.#seated;
    return vehicle.occupants[0] !== person.entity || this.world.get(person.entity, 'damageable')?.health === 0;
  }

  /** `lead` is where the player is along a race, and `away` how many metres they are from here. */
  step(dt: number, around: Around, lead: number, away: number): void {
    if (!this.#out && this.#lost) this.leave();
    if (this.#out) return;
    this.pilot.feel();
    this.drive(dt, around, lead, away);
  }

  protected abstract drive(dt: number, around: Around, lead: number, away: number): void;

  /** The car stands wherever it rolls to. */
  protected leave(): void {
    this.#out = true;
    if (this.vehicle.kinematic) this.vehicle.setKinematic(false);
    if (this.vehicle.occupants[0] !== this.world.player) this.pilot.stop();
  }

  /** Off the road, slowly back to where it was left. */
  protected comeBack(dt: number, around: Around, speed: number): void {
    const { route } = this.pilot;
    const point = this.pilot.lost ? route.points[Math.min(route.count - 1, route.at + 2)] : undefined;
    if (point) this.pilot.aim(dt, around, point.x, point.z, speed);
  }

  /** The car goes, and its driver with it, unless somebody else has it now. */
  remove(player: EntityId): void {
    const { vehicle, person } = this;
    if (person && vehicle.occupants[0] === person.entity) {
      vehicle.occupants[0] = null;
      this.person = undefined;
      person.dispose();
    }
    if (vehicle.occupants.includes(player)) return;
    vehicles.remove(vehicle.entity);
  }
}
