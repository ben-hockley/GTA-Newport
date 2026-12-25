/** A patrol car with its crew: they drive after the player, get out, and get back in. */
import type { Vec3, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { type SoundHandle, sounds } from '../../engine/sounds.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { Vector3 } from 'three/webgpu';
import type { Random } from '../crowd/random.ts';
import { createSpot } from '../traffic/network.ts';
import { type Beat, door, type Officer } from './officer.ts';
import type { Around } from './pilot.ts';
import { Pursuit } from './pursuit.ts';
import type { Roads } from './roads.ts';
import { FOOT, type Response } from './rules.ts';

export type Mode =
  /** After the player by car. */
  | 'drive'
  /** Stopping, to get out. */
  | 'halt'
  /** On foot. */
  | 'out'
  /** To the car and in again. */
  | 'back'
  /** It is over, and they drive away. */
  | 'leave';

/** Seconds that they take to stop and get out before they give that up, and to get back in. */
const [STOPPING, BOARDING] = [4, 22];
/** Seconds in a queue after which they walk to someone who does not move. */
const QUEUE = 4.5;
/** Seconds for which they look round on foot. */
const SEARCH = 28;
/** Seconds between two officers who get out. */
const NEXT = 0.35;
/** Metres from the door at which someone gets in. */
const HANDLE = 0.75;
/** Metres per second of someone in no hurry. */
const CALM = { top: 12, nerve: 2.6 } as const;
/** Blue lamps: candela, metres, and flashes a second. */
const BLUE = { candela: 46, range: 19, rate: 2.1 } as const;

const feet = new Vector3();
const spot = createSpot();

export class Unit {
  readonly vehicle: Vehicle;
  readonly pursuit: Pursuit;
  readonly crew: Officer[] = [];
  readonly armed: boolean;
  mode: Mode = 'drive';
  /** Seconds in this mode. */
  time = 0;
  /** Seconds for which they have got nowhere on their way to the player, such as in a queue. */
  slow = 0;
  /** Somebody else has their car, or it does not drive any more. */
  lost = false;
  readonly #world: World;
  readonly #roads: Roads;
  readonly #random: Random;
  readonly #lamp: Lamp;
  readonly #goal = { x: Infinity, y: 0, z: 0 };
  #siren: SoundHandle | undefined;
  /** Where they got to last. */
  readonly #mark = new Vector3(Infinity, 0, 0);
  #next = 0;
  #flash: number;

  constructor(world: World, vehicle: Vehicle, number: number, roads: Roads, random: Random, armed: boolean) {
    this.#world = world;
    this.vehicle = vehicle;
    this.armed = armed;
    this.#roads = roads;
    this.#random = random;
    this.pursuit = new Pursuit(vehicle, number, roads, random);
    this.#flash = random();
    const { x, y, z } = vehicle.position;
    this.#lamp = lamps.add({ position: [x, y + 1.7, z], direction: [0, -1, 0], colour: '#2b52ff', candela: BLUE.candela, range: BLUE.range, angle: 1.5, penumbra: 0.4, shadows: false });
    vehicle.lights.head = true;
  }

  get position(): Readonly<Vec3> {
    return this.vehicle.position;
  }

  /** Whether the blue lamps are on. */
  get urgent(): boolean {
    return !this.lost && this.mode !== 'leave';
  }

  /** Everyone who can still do something. */
  get living(): number {
    let count = 0;
    for (const officer of this.crew) if (!officer.dead) count++;
    return count;
  }

  #turn(mode: Mode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.time = this.slow = 0;
    this.#next = 0;
  }

  /** In every fixed step. `thinks` in every second one, after the navigation. */
  step(dt: number, beat: Beat, around: Around, response: Response, thinks: boolean): void {
    const { vehicle, crew } = this;
    const { intel } = beat;
    this.time += dt;
    if (!this.lost && (vehicle.wrecked || vehicle.power <= 0 || vehicle.occupants[0] === this.#world.player)) this.#lose();
    switch (this.mode) {
      case 'drive': this.#drive(dt, intel, around, response); break;
      case 'halt': this.#halt(dt); break;
      case 'leave': this.#leave(dt, around); break;
      default: if (!this.lost) this.pursuit.pilot.stop();
    }
    if (this.mode === 'out') this.#watch(beat);
    if (!thinks) return;
    if (this.mode === 'out') for (const officer of crew) {
      if (intel.level > 0 && !intel.over) officer.hunt(beat);
      // Without a car, there is nothing to go back to.
      else officer.walk(beat, this.#away(officer.position), false, 3);
    }
    else if (this.mode === 'back') this.#board(beat);
  }

  /** The car is not theirs any more. */
  #lose(): void {
    this.lost = true;
    this.#siren?.stop(0.2);
    this.#siren = undefined;
    this.#lamp.on = false;
    this.#turn('halt');
  }

  #drive(dt: number, intel: Beat['intel'], around: Around, response: Response): void {
    const { pilot } = this.pursuit;
    const [driver] = this.crew;
    if (intel.level === 0 || intel.over) {
      this.#turn('leave');
      return;
    }
    // Nobody at the wheel.
    if (!driver || driver.dead || driver.vehicle !== this.vehicle) {
      pilot.stop();
      this.#turn('halt');
      return;
    }
    if (this.#mark.distanceToSquared(this.vehicle.position) > 20 * 20) {
      this.#mark.copy(this.vehicle.position);
      this.slow = 0;
    } else this.slow += dt;
    const there = this.pursuit.chase(dt, intel, around, response) === 'there';
    const cornered = intel.seen && intel.vehicle !== undefined && intel.halted > 0.8 && this.pursuit.away < FOOT.leaveCar;
    // The rest is quicker on foot.
    const wedged = (pilot.tries >= 3 || (intel.speed < 1.5 && this.slow > QUEUE)) && this.pursuit.away < FOOT.giveUp;
    if ((there && this.pursuit.away < FOOT.giveUp && (!intel.vehicle || intel.halted > 0.8)) || cornered || wedged) this.#turn('halt');
  }

  #halt(dt: number): void {
    if (!this.lost) this.pursuit.pilot.stop();
    this.#next -= dt;
    if (Math.abs(this.vehicle.speed) < 1.2 && this.#next <= 0) {
      const sitting = this.crew.find((officer) => officer.vehicle && !officer.dead);
      if (!sitting) {
        this.#turn('out');
        return;
      }
      this.#next = NEXT;
      sitting.getOut();
    }
    if (this.time < STOPPING) return;
    // Whoever cannot get out stays in.
    this.pursuit.pilot.tries = 0;
    this.#turn(this.crew.some((officer) => officer.onFoot) || this.lost ? 'out' : 'drive');
  }

  /** On foot, until the player is too far away for that. */
  #watch({ intel }: Beat): void {
    if (this.lost || this.time < 2) return;
    if (intel.level === 0 || intel.over) {
      this.#turn('back');
      return;
    }
    const { x, z } = this.vehicle.position;
    const away = Math.hypot(intel.here.x - x, intel.here.z - z);
    if ((intel.vehicle && intel.speed > 5 && away > 14) || away > FOOT.giveUp + 12 || (intel.unseen > 12 && this.time > SEARCH)) this.#turn('back');
  }

  #board(beat: Beat): void {
    const { crew, vehicle } = this;
    const { intel } = beat;
    let [waits, seat] = [false, 0];
    for (const officer of crew) {
      if (officer.dead) continue;
      const own = seat++;
      if (officer.vehicle) {
        // The driver is dead, so the other one moves over.
        if (officer.seat !== own && vehicle.occupants[own] == null) {
          vehicle.occupants[officer.seat] = null;
          officer.sit(vehicle, own);
        }
        continue;
      }
      waits = true;
      // A body at the wheel, or somebody else.
      if (vehicle.occupants[own] != null) this.lost = true;
      door(vehicle, own, own % 2 === 0 ? 1 : -1, feet);
      if (officer.walk(beat, feet, intel.level > 0, HANDLE) && !officer.person.held) {
        officer.sit(vehicle, own);
        sounds.play('car-door-close', { at: vehicle.position, volume: 0.8 });
      }
    }
    if (seat === 0) return;
    if (!waits) {
      this.#turn(intel.level > 0 && !intel.over ? 'drive' : 'leave');
      return;
    }
    const near = intel.seen && !intel.vehicle && Math.hypot(intel.at.x - vehicle.position.x, intel.at.z - vehicle.position.z) < 25;
    if (this.lost || near || this.time > BOARDING) this.#turn('out');
  }

  #leave(dt: number, around: Around): void {
    const [driver] = this.crew;
    this.#still();
    if (!driver || driver.dead || driver.vehicle !== this.vehicle) {
      this.#turn('halt');
      return;
    }
    this.pursuit.drive(dt, this.#away(this.vehicle.position), around, CALM.top, CALM.nerve);
  }

  /** Some place further along, for those who have nothing left to do here. */
  #away({ x, y, z }: Readonly<Vec3>): Readonly<Vec3> {
    const goal = this.#goal;
    if (Math.hypot(goal.x - x, goal.z - z) < 25 || goal.x === Infinity) {
      const angle = this.#random() * Math.PI * 2;
      const place = this.#roads.nearest({ x: x + Math.cos(angle) * 420, y, z: z + Math.sin(angle) * 420 }, 0, 0, 200);
      if (place) {
        place.track.at(place.s, spot);
        Object.assign(goal, { x: spot.x, y: spot.y, z: spot.z });
      } else Object.assign(goal, { x: x + Math.cos(angle) * 60, y, z: z + Math.sin(angle) * 60 });
    }
    return goal;
  }

  #still(): void {
    this.#siren?.stop(0.4);
    this.#siren = undefined;
  }

  /** The player is wanted again, so they turn round. */
  recall(): void {
    if (this.mode === 'leave') this.#turn('drive');
  }

  /** Once a frame. */
  update(dt: number): void {
    const { vehicle } = this;
    const { x, y, z } = vehicle.position;
    this.#flash = (this.#flash + dt * BLUE.rate) % 1;
    // Two quick ones, and a pause.
    this.#lamp.on = this.urgent && (this.#flash < 0.16 || (this.#flash > 0.28 && this.#flash < 0.44));
    this.#lamp.position.set(x, y + 1.75, z);
    // Newer models have lamps of their own on the roof.
    if ('beacons' in vehicle.lights) (vehicle.lights as { beacons: boolean }).beacons = this.urgent;
    if (this.urgent && (this.mode === 'drive' || this.mode === 'halt')) {
      this.#siren ??= sounds.play('siren', { at: vehicle.position, volume: 0.8 });
      this.#siren.move(vehicle.position);
      if (!this.#siren.playing) this.#siren = undefined;
    } else this.#still();
  }

  /** Lets go of everything but the vehicle. */
  dispose(): void {
    this.#siren?.stop(0.3);
    lamps.remove(this.#lamp);
    for (const officer of this.crew) officer.dispose();
  }
}
