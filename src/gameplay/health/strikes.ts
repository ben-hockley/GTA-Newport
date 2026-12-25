/** Vehicles that hit people. The physics lets them drive through, so this looks a moment ahead. */
import type { Collider } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three/webgpu';
import { type Actor, actors } from '../../engine/actors.ts';
import type { BodyPart, DamageHit, Drivable, EntityId, World } from '../../engine/contracts.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { sounds } from '../../engine/sounds.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import type { Vitals } from './vitals.ts';

/** Metres a second at which the two meet. Below the first nothing happens, and 15, 30 and 60 km/h are one of each. */
export const SPEEDS = { stumble: 2.2, fall: 5.8, thrown: 12 } as const;
/** Fixed steps to look ahead, so that nobody goes limp inside a bonnet. */
const AHEAD = 2 / 60;
const RADIUS = 0.26;
/** Someone who lies on the road. */
const THIN = 0.1;
/** Seconds before anyone can be hit again. */
const SPARED = 0.9;
/** Seconds in which running over someone again is the same crime. */
const WRONGED = 6;
const NEAR = 9;

export type StrikeKind = 'stumble' | 'fall' | 'thrown';
export const kindOf = (speed: number): StrikeKind | undefined => (speed < SPEEDS.stumble ? undefined : speed < SPEEDS.fall ? 'stumble' : speed < SPEEDS.thrown ? 'fall' : 'thrown');
/** Health points. 15 km/h costs about 5, 30 km/h about 32, and 60 km/h more than anyone but the player has. */
export const strikeDamage = (speed: number): number => 1.2 * Math.max(0, speed - 2) ** 1.75;

interface Box {
  readonly wide: number;
  readonly long: number;
  readonly low: number;
  readonly high: number;
  /** How far the middle is behind that of the vehicle. */
  readonly back: number;
}

const [local, moving, normal, flow, place, launch, aside] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [turn, unturn] = [new Quaternion(), new Quaternion()];
const LEG: BodyPart = 'leg';
type Writable<T> = { -readonly [K in keyof T]: T[K] };

export class Strikes {
  readonly #world: World;
  readonly #boxes = new Map<string, Box>();
  readonly #moving: Vehicle[] = [];
  readonly #still = new Vector3();
  readonly #hit: Writable<DamageHit> = { amount: 0, type: 'collision', source: null, point: place, impulse: this.#still, bodyPart: LEG };
  readonly #crime: { type: 'hitAndRun'; offender: EntityId; victim: EntityId; position: Vector3 };

  constructor(world: World) {
    this.#world = world;
    this.#crime = { type: 'hitAndRun', offender: world.player, victim: world.player, position: place };
  }

  readonly #collect = (_: Drivable, entity: EntityId): void => {
    const vehicle = vehicles.of(entity);
    if (!vehicle) return;
    const { x, y, z } = vehicle.velocity;
    if (x * x + y * y + z * z > SPEEDS.stumble ** 2) this.#moving.push(vehicle);
  };

  /** After the vehicles have moved. */
  fixedUpdate(everyone: Iterable<Vitals>): void {
    this.#moving.length = 0;
    this.#world.each('drivable', this.#collect);
    if (this.#moving.length === 0) return;
    for (const vitals of everyone) {
      if (vitals.spared > 0 || vitals.health <= 0) continue;
      const actor = actors.of(vitals.entity);
      if (!actor) continue;
      const limp = ragdolls.limp(vitals.entity);
      // In a car, or getting up.
      if ((actor.held ?? false) && !limp) continue;
      const at = limp ? actor.object.position : actor.feet;
      for (const vehicle of this.#moving) {
        const { position } = vehicle;
        if (Math.abs(position.x - at.x) > NEAR || Math.abs(position.z - at.z) > NEAR) continue;
        if (limp ? this.#runOver(vehicle, vitals, actor) : this.#strike(vehicle, vitals, actor)) break;
      }
    }
  }

  /** From the colliders of its body, without the wheels. */
  #boxOf(vehicle: Vehicle): Box {
    let box = this.#boxes.get(vehicle.model);
    if (box) return box;
    const { body } = vehicle;
    let [wide, front, rear, low, high] = [0, 0, 0, Infinity, 0];
    const origin = body.translation();
    unturn.copy(body.rotation()).invert();
    for (let i = 0; i < body.numColliders(); i++) {
      const collider = body.collider(i);
      const half = halfOf(collider);
      if (!half) continue;
      local.copy(collider.translation()).sub(origin).applyQuaternion(unturn);
      wide = Math.max(wide, half.x + Math.abs(local.x));
      front = Math.min(front, local.z - half.z);
      rear = Math.max(rear, local.z + half.z);
      low = Math.min(low, local.y - half.y);
      high = Math.max(high, local.y + half.y);
    }
    box = { wide, long: (rear - front) / 2, low, high, back: (rear + front) / 2 };
    this.#boxes.set(vehicle.model, box);
    return box;
  }

  /** Writes where someone is in the space of the vehicle, with the middle of the box at 0. */
  #see(vehicle: Vehicle, box: Box, at: Readonly<{ x: number; y: number; z: number }>): void {
    turn.copy(vehicle.rotation);
    unturn.copy(turn).invert();
    local.copy(at).sub(vehicle.position).applyQuaternion(unturn);
    local.z -= box.back;
  }

  #strike(vehicle: Vehicle, vitals: Vitals, actor: Actor): boolean {
    const box = this.#boxOf(vehicle);
    this.#see(vehicle, box, actor.feet);
    // On the roof, or on a bridge above.
    if (local.y > box.high - 0.35 || local.y < box.low - 1.75) return false;
    // How they come closer, as the vehicle sees it. It also turns.
    const spin = vehicle.body.angvel();
    flow.set(spin.x, spin.y, spin.z).cross(moving.copy(actor.feet).sub(vehicle.position)).add(vehicle.velocity);
    moving.copy(actor.animator.velocity).sub(flow).setY(0).applyQuaternion(unturn);
    const [wide, long] = [box.wide + RADIUS, box.long + RADIUS];
    const [x, z] = [local.x + moving.x * AHEAD, local.z + moving.z * AHEAD];
    if (Math.abs(x) >= wide || Math.abs(z) >= long) return false;
    // Through the side that they are the least behind.
    const [deepX, deepZ] = [wide - Math.abs(local.x), long - Math.abs(local.z)];
    if (deepX < deepZ) normal.set(Math.sign(local.x) || 1, 0, 0);
    else normal.set(0, 0, Math.sign(local.z) || 1);
    const speed = -moving.dot(normal);
    const kind = kindOf(speed);
    if (!kind) return false;
    normal.applyQuaternion(turn).setY(0).normalize();
    vitals.spared = SPARED;
    place.copy(actor.feet).addScaledVector(normal, -RADIUS).y += 0.5;
    this.#send(vehicle, vitals, actor, kind, speed, deepX >= deepZ);
    this.#blame(vehicle, vitals, speed);
    return true;
  }

  #send(vehicle: Vehicle, vitals: Vitals, actor: Actor, kind: StrikeKind, speed: number, front: boolean): void {
    const { entity } = vitals;
    const box = this.#boxOf(vehicle);
    if (kind === 'stumble') {
      // Ahead of the vehicle for a moment, and out of its way.
      launch.copy(normal).multiplyScalar(speed * 1.3);
      if (front) launch.addScaledVector(aside.set(Math.sign(local.x) || 1, 0, 0).applyQuaternion(turn), Math.min(3, (box.wide + RADIUS - Math.abs(local.x)) / 0.35));
      if (!ragdolls.stumble(entity, launch)) return;
    } else {
      // The bumper sweeps the legs away. The rest comes after, and meets the bonnet and the windscreen by itself.
      launch.copy(actor.animator.velocity).multiplyScalar(0.3).addScaledVector(normal, speed * (kind === 'fall' ? 0.45 : 0.3));
      launch.y = kind === 'fall' ? 0.5 : 1.2 + speed * 0.07;
      ragdolls.drop(entity, { velocity: launch, impulse: flow.copy(normal).multiplyScalar(speed * (kind === 'fall' ? 7 : 10)), point: place, part: LEG });
    }
    const { body } = vehicle;
    if (kind !== 'stumble' && !vehicle.kinematic) body.applyImpulseAtPoint(flow.copy(normal).multiplyScalar(-speed * 45), place, true);
  }

  /** The body meets the underside and the wheels by itself. */
  #runOver(vehicle: Vehicle, vitals: Vitals, actor: Actor): boolean {
    const box = this.#boxOf(vehicle);
    this.#see(vehicle, box, actor.object.position);
    if (Math.abs(local.x) > box.wide + THIN || Math.abs(local.z) > box.long + THIN || local.y > 0.4 || local.y < -2) return false;
    const { x, z } = vehicle.velocity;
    const speed = Math.hypot(x, z);
    if (speed < SPEEDS.stumble) return false;
    vitals.spared = SPARED;
    place.copy(actor.object.position).setY(vehicle.position.y + 0.2);
    this.#blame(vehicle, vitals, speed);
    return true;
  }

  #blame(vehicle: Vehicle, vitals: Vitals, speed: number): void {
    const hit = this.#hit;
    const driver = vehicle.occupants[0] ?? null;
    hit.amount = strikeDamage(speed);
    hit.source = driver;
    sounds.play(speed < SPEEDS.fall ? 'punch' : 'crash-light', { at: place, volume: Math.min(1, 0.35 + speed / 25), rate: 0.75 });
    vitals.applyDamage(hit);
    // Pushing someone along the road is one crime.
    if (driver === null || driver === vitals.entity || vitals.wronged > 0) return;
    vitals.wronged = WRONGED;
    this.#crime.offender = driver;
    this.#crime.victim = vitals.entity;
    this.#world.events.emit('crime', this.#crime);
  }
}

function halfOf(collider: Collider): { x: number; y: number; z: number } | undefined {
  const half = collider.halfExtents() as { x: number; y: number; z: number } | null | undefined;
  if (!half) return undefined;
  // The rounding comes on top of it.
  const round = (collider.roundRadius() as number | undefined) ?? 0;
  return { x: half.x + round, y: half.y + round, z: half.z + round };
}
