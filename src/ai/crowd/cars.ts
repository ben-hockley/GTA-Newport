/** Vehicles as people on foot see them: boxes that may be coming their way. */
import type { Drivable, EntityId, Vec3, World } from '../../engine/contracts.ts';
import { vehicles } from '../../engine/vehicles.ts';

const HANDLING = import.meta.glob<{ size: { length: number; width: number; height: number }; shift?: number }>('../../../data/handling/*.json', { eager: true, import: 'default' });
const SIZES = new Map(Object.entries(HANDLING).map(([path, { size, shift = 0 }]) => [path.replace(/^.*\/|\.json$/g, ''), { ...size, shift }]));

export interface Car {
  entity: EntityId;
  x: number;
  y: number;
  z: number;
  /** Its front, as a unit vector along the ground. */
  ax: number;
  az: number;
  vx: number;
  vz: number;
  speed: number;
  halfLength: number;
  halfWidth: number;
  /** Whoever drives it. */
  driver: EntityId | null;
}

export class Cars {
  readonly #pool: Car[] = [];
  /** Those near the player. */
  readonly near: Car[] = [];
  #x = 0;
  #z = 0;
  #range = 0;

  /** Looks at every vehicle again. Once per fixed step. */
  look(world: World, { x, z }: Readonly<Vec3>, range: number): void {
    this.near.length = 0;
    [this.#x, this.#z, this.#range] = [x, z, range];
    world.each('drivable', this.#visit);
  }

  readonly #visit = (_: Drivable, entity: EntityId): void => {
    const vehicle = vehicles.of(entity);
    if (!vehicle) return;
    const { position, rotation: q, velocity } = vehicle;
    if (Math.abs(position.x - this.#x) > this.#range || Math.abs(position.z - this.#z) > this.#range) return;
    const slot = this.near.length;
    let car = this.#pool[slot];
    if (!car) {
      car = { entity, x: 0, y: 0, z: 0, ax: 0, az: -1, vx: 0, vz: 0, speed: 0, halfLength: 2, halfWidth: 0.9, driver: null };
      this.#pool.push(car);
    }
    const size = SIZES.get(vehicle.model);
    car.entity = entity;
    // Minus z, turned.
    const [ax, az] = [-2 * (q.x * q.z + q.w * q.y), -(1 - 2 * (q.x * q.x + q.y * q.y))];
    const long = Math.sqrt(ax * ax + az * az) || 1;
    [car.ax, car.az, car.vx, car.vz] = [ax / long, az / long, velocity.x, velocity.z];
    // The body of a trailer is not midway between its axles.
    const shift = size?.shift ?? 0;
    [car.x, car.y, car.z] = [position.x - car.ax * shift, position.y, position.z - car.az * shift];
    car.speed = Math.sqrt(velocity.x * velocity.x + velocity.z * velocity.z);
    car.halfLength = (size?.length ?? 4.4) / 2;
    car.halfWidth = (size?.width ?? 1.8) / 2;
    car.driver = vehicle.occupants[0] ?? null;
    this.near.push(car);
  };

  /**
   * How long someone who stands at a place has until a vehicle is there, in seconds: Infinity if none is coming.
   * `room` is how far beside the vehicle still counts.
   */
  until(at: Readonly<Vec3>, room: number, within: number, not?: EntityId): { seconds: number; car: Car | undefined } {
    answer.seconds = Infinity;
    answer.car = undefined;
    for (const car of this.near) {
      if (car.speed < 1.5 || car.entity === not || Math.abs(car.y - at.y) > 3) continue;
      const [dx, dz] = [at.x - car.x, at.z - car.z];
      const [ux, uz] = [car.vx / car.speed, car.vz / car.speed];
      const ahead = dx * ux + dz * uz;
      const reach = Math.abs(ux * car.ax + uz * car.az) > 0.7 ? car.halfLength : car.halfWidth;
      if (ahead < -reach) continue;
      const beside = Math.abs(dx * uz - dz * ux);
      const half = Math.abs(ux * car.ax + uz * car.az) > 0.7 ? car.halfWidth : car.halfLength;
      if (beside > half + room) continue;
      const seconds = Math.max(0, ahead - reach) / car.speed;
      if (seconds < within && seconds < answer.seconds) [answer.seconds, answer.car] = [seconds, car];
    }
    return answer;
  }

  /** The vehicle that someone at a place touches. `out` gets the way out of it, along the ground. */
  touching(at: Readonly<Vec3>, radius: number, out: { x: number; z: number }): Car | undefined {
    for (const car of this.near) {
      const [dx, dz] = [at.x - car.x, at.z - car.z];
      if (dx * dx + dz * dz > (car.halfLength + 2) ** 2 || at.y - car.y > 1.5 || car.y - at.y > 2) continue;
      const along = dx * car.ax + dz * car.az;
      const across = dx * -car.az + dz * car.ax;
      const [deepAlong, deepAcross] = [car.halfLength + radius - Math.abs(along), car.halfWidth + radius - Math.abs(across)];
      if (deepAlong <= 0 || deepAcross <= 0) continue;
      if (deepAcross < deepAlong) {
        const push = deepAcross * (across < 0 ? -1 : 1);
        [out.x, out.z] = [-car.az * push, car.ax * push];
      } else {
        const push = deepAlong * (along < 0 ? -1 : 1);
        [out.x, out.z] = [car.ax * push, car.az * push];
      }
      return car;
    }
    return undefined;
  }
}

const answer: { seconds: number; car: Car | undefined } = { seconds: Infinity, car: undefined };
