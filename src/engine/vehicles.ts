import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { Object3D } from 'three/webgpu';
import type { Drivable, EntityId, Quat, Transform, Vec3 } from './contracts.ts';

/**
 * How any folder makes a vehicle, or finds out more about one than `Drivable` says:
 *
 *     const car = vehicles.spawn('hatchback', { x: 0, y: 7, z: 0 }, 0);
 *     vehicles.of(entity)?.engine.rpm;
 *
 * `src/vehicles/physics/` supplies them. The names live here because feature folders may import only
 * from `src/engine/`. docs/vehicles.md explains the rest.
 */

/** What a wheel can roll on. `ground` is open country; `other` is anything else, such as a car's roof. */
export type WheelSurface = 'asphalt' | 'paving' | 'concrete' | 'grass' | 'ground' | 'other';

/** Order: front left, front right, rear left, rear right. */
export interface WheelState {
  readonly grounded: boolean;
  readonly surface: WheelSurface;
  /** Where it touches the ground, in the world. Only right while `grounded`. */
  readonly contact: Readonly<Vec3>;
  /** How fast the tyre slides over the ground, in m/s. Above about 2 it squeals, smokes and leaves marks. */
  readonly slip: number;
  /** What it carries, in newtons. */
  readonly load: number;
  /** Radians, positive to the right. */
  readonly steer: number;
  /** Turning speed in radians per second, positive forwards. */
  readonly spin: number;
}

export interface EngineState {
  readonly rpm: number;
  readonly redline: number;
  /** How hard it works, 0 to 1. */
  readonly load: number;
  /** -1 is reverse, 1 the lowest forward gear. */
  readonly gear: number;
  /** Between two gears, when it does not pull. */
  readonly shifting: boolean;
}

export interface VehicleLights {
  /** Set these three. */
  head: boolean;
  indicators: 'off' | 'left' | 'right' | 'hazard';
  /** The flashing blue lamps of the emergency services. Other vehicles have none, so there it does nothing. */
  beacons: boolean;
  /** These follow the pedals and the gear. */
  readonly brake: boolean;
  readonly reverse: boolean;
}

export interface Vehicle extends Drivable, Transform {
  readonly entity: EntityId;
  /** The name of its file in `data/handling/`. */
  readonly model: string;
  /** Only for reading and for pushing it. Its `userData.entity` is `entity`. */
  readonly body: RigidBody;
  /** Metres per second, in the world. */
  readonly velocity: Readonly<Vec3>;
  readonly wheels: readonly WheelState[];
  readonly engine: EngineState;
  readonly lights: VehicleLights;
  /**
   * The other half of an articulated lorry. The trailer is a vehicle of its own without seats. It comes, goes, follows and
   * is placed with whatever pulls it, so leave all that to the front half.
   */
  readonly trailer: Vehicle | undefined;
  readonly pulledBy: Vehicle | undefined;
  /** How far a motorbike leans, in radians to the left. Others do not, so theirs is 0. `applyBody` has it in it. */
  readonly lean: number;
  /** A motorbike that lies on its side. Whoever wants to ride it has to pick it up. */
  readonly fallen: boolean;
  /** Throws a motorbike on its left or right side, and picks it up again. Others stay as they are. */
  topple(side: 1 | -1): void;
  raise(): void;
  locked: boolean;
  readonly occupants: (EntityId | null)[];
  /** Multiplies engine power. For damage: 0 is a dead engine. */
  power: number;
  /** Tyres without air, in the order of the wheels. For damage: they lose grip, and drag. */
  readonly flat: boolean[];
  /** How far bent steering pulls it to the right by itself, in radians. For damage. */
  bend: number;
  /** Burnt out. It will not start again, and nobody gets in. For damage. */
  wrecked: boolean;

  /** True while it follows `follow` and costs almost nothing. Others bounce off it like a wall. */
  readonly kinematic: boolean;
  /**
   * Switches between full physics and following. Speed, height and wheels carry on, so it can be
   * done in view. Go back to full physics before anything can hit it.
   */
  setKinematic(kinematic: boolean): void;
  /**
   * Kinematic only, once per fixed step: moves it to a point on the road below its middle, facing
   * `forward`, a unit vector that also gives the slope.
   */
  follow(road: Readonly<Vec3>, forward: Readonly<Vec3>): void;

  /** Puts it somewhere else, standing still on its wheels. `heading` is in radians, clockwise from north. */
  place(road: Readonly<Vec3>, heading: number): void;
  /** For drawing: where the body is in this frame. Its origin is on the ground, midway between the axles. */
  applyBody(object: Object3D, alpha: number): void;
  /** For drawing: where a wheel is, relative to the body. The wheel's axle is its x axis. */
  applyWheel(index: number, object: Object3D, alpha: number): void;
}

/** How a vehicle is painted, as plain data. */
export interface VehiclePaint {
  /** An sRGB hex number. */
  readonly colour: number;
  /** 0 is a plain colour and 1 a metallic one. */
  readonly metallic: number;
  /** 0 is freshly washed and 1 has not been washed for months. */
  readonly dirt: number;
  /** Which number plate it has. */
  readonly plate: number;
  /** Front doors whose window was broken to get in or to shoot. */
  readonly smashed: readonly string[];
}

/** What has happened to a vehicle, as plain data. */
export interface VehicleWear {
  /** 0 to 1000. */
  readonly health: number;
  readonly soot: number;
  /** Millimetres that each point of its metal has moved. Empty if none has. */
  readonly dents: readonly number[];
  /** 1 is cracked and 2 gone. */
  readonly panes: Readonly<Record<string, number>>;
  /** Broken ones. */
  readonly lamps: readonly boolean[];
  readonly flat: readonly boolean[];
  readonly bend: number;
  /** Doors, lids and bumpers that have come off, and those that do not shut any more. */
  readonly lost: readonly string[];
  readonly loose: readonly string[];
}

/** All that is needed to make the same vehicle again. It can be saved. */
export interface VehicleState {
  readonly model: string;
  readonly paint: VehiclePaint | undefined;
  readonly wear: VehicleWear | undefined;
}

/** Health at which a vehicle burns, and will soon explode. */
export const BURNS_BELOW = 100;

/** Reads and writes one side of a vehicle's state. A new vehicle may be written to at once. */
export interface VehicleRecorder<T> {
  read(vehicle: Vehicle): T | undefined;
  write(vehicle: Vehicle, state: T): void;
}

export interface VehicleSource {
  /** Every model there is. */
  readonly models: readonly string[];
  /** Makes an entity with a `transform` and a `drivable`, standing on `road`. */
  spawn(model: string, road: Readonly<Vec3>, heading: number): Vehicle;
  /** Destroys the entity too. */
  remove(entity: EntityId): void;
  of(entity: EntityId): Vehicle | undefined;
}

/**
 * Breaks the glass of a front door, if it is still there, and writes the middle of the window in the vehicle's space.
 * `side` is 1 for the driver's door, on the right, and -1 for the other. Where there is no door, only the place is written.
 * Returns false if nobody can lean out there.
 */
export type WindowBreaker = (vehicle: Vehicle, side: 1 | -1, out: Vec3) => boolean;

class Vehicles implements VehicleSource {
  #source: VehicleSource | undefined;
  /** Set by `src/vehicles/interaction/`. */
  breakWindow: WindowBreaker = () => false;
  /**
   * Set by `src/vehicles/interaction/`. Takes the player out of any vehicle at once, without a door or a clip, such as
   * before they wake up somewhere else.
   */
  eject: () => void = () => undefined;
  /**
   * Set by `src/vehicles/damage/`. Puts a vehicle back in the state in which it was built: health, metal, glass, tyres and
   * lost parts. For garages.
   */
  repair: (vehicle: Vehicle) => void = () => undefined;

  /** Set by `src/vehicles/visual/`. */
  painter: VehicleRecorder<VehiclePaint> | undefined;
  /** Set by `src/vehicles/damage/`. */
  recorder: VehicleRecorder<VehicleWear> | undefined;

  /**
   * Set by `src/vehicles/interaction/`. Throws whoever rides a motorbike off it with this velocity, in m/s, and lets the
   * bike fall. Does nothing to vehicles that people sit inside.
   */
  unseat: (vehicle: Vehicle, velocity: Readonly<Vec3>) => void = () => undefined;

  /** Called by `src/vehicles/physics/`. */
  provide(source: VehicleSource | undefined): void {
    this.#source = source;
  }

  get models(): readonly string[] {
    return this.#provided().models;
  }

  spawn(model: string, road: Readonly<Vec3>, heading: number): Vehicle {
    return this.#provided().spawn(model, road, heading);
  }

  remove(entity: EntityId): void {
    this.#provided().remove(entity);
  }

  of(entity: EntityId): Vehicle | undefined {
    return this.#source?.of(entity);
  }

  /** Its model, colour and damage, for a garage or a saved game. */
  describe(vehicle: Vehicle): VehicleState {
    return { model: vehicle.model, paint: this.painter?.read(vehicle), wear: this.recorder?.read(vehicle) };
  }

  /** Makes a vehicle as `describe` found it. */
  recreate({ model, paint, wear }: VehicleState, road: Readonly<Vec3>, heading: number): Vehicle {
    const vehicle = this.spawn(model, road, heading);
    if (paint) this.painter?.write(vehicle, paint);
    if (wear) this.recorder?.write(vehicle, wear);
    return vehicle;
  }

  #provided(): VehicleSource {
    if (!this.#source) throw new Error('Vehicles are not ready. Make them after the game has started.');
    return this.#source;
  }
}

export const vehicles = new Vehicles();

/** A rotation about the vertical. `heading` is in radians, clockwise from north. */
export function headingRotation(heading: number, out: Quat): Quat {
  out.x = 0;
  out.y = Math.sin(-heading / 2);
  out.z = 0;
  out.w = Math.cos(heading / 2);
  return out;
}
