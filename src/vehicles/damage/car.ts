/** Everything that has happened to one vehicle, and what comes of it. */
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Damageable, DamageHit, EntityId, Vec3, World } from '../../engine/contracts.ts';
import { effects, type Plume } from '../../engine/effects.ts';
import { sounds, type SoundHandle } from '../../engine/sounds.ts';
import { CABINS } from '../interaction/cabins.ts';
import type { VehicleWear } from '../../engine/vehicles.ts';
import type { RoadVehicle } from '../physics/vehicle.ts';
import { isModel, LOOKS, type Pane, PANES } from '../visual/catalogue.ts';
import { Crush } from '../visual/crush.ts';
import { BLAST, BURNING, crashLoss, dentDepth, endsOf, FULL, HARSH, JOLT, powerAt, pullAt, STAGES } from './rules.ts';
import type { Fittings } from './fittings.ts';

type Writable<T> = { -readonly [K in keyof T]: T[K] };

/** A blow that has just happened, in the vehicle's space. */
export interface Crash {
  readonly low: Readonly<Vec3>;
  readonly high: Readonly<Vec3>;
  /** Which way it was pushed, as a unit vector. */
  readonly way: Readonly<Vec3>;
  /** In m/s. */
  readonly change: number;
}

/** Metres that the metal at a lamp, a window or a wheel has to move before that breaks. */
const [LAMP, CRACK, SHATTER, PUNCTURE] = [0.07, 0.05, 0.13, 0.33];
/** Of a hit on a side window or a wheel: how far from its middle, in metres. */
const HEAD = 0.27;
/** Seconds that a wreck burns, and then smoulders. */
const [BLAZE, SMOULDER] = [22, 20];
/** Seconds between two times that its own fire hurts it. */
const LICK = 0.5;
/** Seconds within which someone who shoots at a car commits one crime. */
const ONCE = 2;
const NO_PUSH: Readonly<Vec3> = { x: 0, y: 0, z: 0 };

const [local, way, place, moved, about, push] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const turn = new Quaternion();
const low = { x: 0, y: 0, z: 0 };
const high = { x: 0, y: 0, z: 0 };

const clamp = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));

export class DamagedCar implements Damageable {
  readonly vehicle: RoadVehicle;
  readonly maxHealth = FULL;
  health = FULL;
  readonly crush: Crush;
  readonly panes: Partial<Record<Pane, 0 | 1 | 2>> = {};
  /** Front left, front right, rear left and rear right. */
  readonly lamps: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  /** 0 is clean and 1 burnt out. */
  soot = 0;
  /** Its doors, lids and bumpers. */
  readonly fittings: Fittings;
  /** Goes up whenever it looks different. */
  version = 0;
  /** Seconds since it exploded, and until it does. */
  burnt = -1;
  #fuse = Infinity;

  readonly #world: World;
  readonly #random: () => number;
  /** Who has set it on fire, or who has hurt it last. */
  #blame: EntityId | null = null;
  #lick = 0;
  #stutter = 0;
  #hurtAt = -Infinity;
  #time = 0;
  #plume: Plume | undefined;
  #crackle: SoundHandle | undefined;
  readonly #hits = new Map<Pane, number>();
  readonly #burn: Writable<DamageHit> = { amount: 0, type: 'fire', source: null, point: new Vector3(), impulse: NO_PUSH };

  constructor(world: World, vehicle: RoadVehicle, fittings: Fittings, random: () => number) {
    this.#world = world;
    this.vehicle = vehicle;
    this.fittings = fittings;
    this.#random = random;
    const { size, cabin } = vehicle.handling;
    // The grid lies evenly round the axles, so for a trailer it goes past the tail.
    const [front, rear] = endsOf(vehicle.handling);
    this.crush = new Crush({ width: size.width, height: size.height, length: Math.max(-front, rear) * 2, cabin }, vehicle.entity);
  }

  get burns(): boolean {
    return this.health > 0 && this.health <= STAGES.burns;
  }

  /** From the world into the vehicle's space. */
  toLocal(point: Readonly<Vec3>, out: Vector3): Vector3 {
    return out.copy(point).sub(this.vehicle.position).applyQuaternion(turn.copy(this.vehicle.rotation).invert());
  }

  toWorld(point: Readonly<Vec3>, out: Vector3): Vector3 {
    return out.copy(point).applyQuaternion(this.vehicle.rotation).add(this.vehicle.position);
  }

  // --- Harm -----------------------------------------------------------------------------------------------------

  applyDamage(hit: Readonly<DamageHit>): void {
    const { amount, type, source, point, impulse } = hit;
    const { body } = this.vehicle;
    if ((impulse.x !== 0 || impulse.y !== 0 || impulse.z !== 0) && body.isDynamic()) body.applyImpulseAtPoint(impulse, point, true);
    this.toLocal(point, local);
    way.copy(impulse).applyQuaternion(turn.copy(this.vehicle.rotation).invert());
    if (way.lengthSq() < 1e-6) way.set(0, 0, 0);
    else way.normalize();
    // What is left of a wreck still loses its glass, but no more health.
    if (type === 'bullet') this.#shoot(local, way, hit);
    if (this.health <= 0 || !(amount > 0)) return;
    let harm = amount;
    if (type === 'bullet') harm *= this.#isEngine(local) ? HARSH.engine : HARSH.bullet;
    else if (type === 'melee') {
      harm *= HARSH.melee;
      this.#knock(local, way);
    } else if (type === 'fire') harm *= HARSH.fire;
    else if (type === 'explosion') {
      harm *= HARSH.explosion;
      this.#blowIn(local, way, amount);
    }
    if (source !== null && source === this.#world.player && (type === 'bullet' || type === 'melee')) this.#wrong(source, point);
    this.lose(harm, hit);
  }

  /** Takes health away, and does what follows from that. `hit` is what the events say about it. */
  lose(harm: number, hit: Readonly<DamageHit>): void {
    if (this.health <= 0 || harm <= 0) return;
    const { type, source } = hit;
    if (source !== null || type === 'explosion') this.#blame = source;
    // A crash or a bullet sets it on fire, and only the fire blows it up. Everyone has a moment to get out.
    // A trailer has nothing that burns.
    const least = this.vehicle.pulledBy ? Math.min(this.health, STAGES.smokes) : type === 'fire' || type === 'explosion' ? 0 : Math.min(this.health, STAGES.burns * 0.99);
    const before = this.health;
    this.health = Math.max(least, before - harm);
    if (this.health < 0.5) this.health = 0;
    this.#misalign();
    const { events } = this.#world;
    events.emit('damage', { target: this.vehicle.entity, hit, healthLost: before - this.health });
    if (this.health > 0) return;
    // The next car in a row does not go up at the same time, but a moment later.
    this.#fuse = type === 'explosion' ? 0.22 + this.#random() * 0.6 : 0;
    events.emit('death', { entity: this.vehicle.entity, killer: this.#blame, cause: type, position: this.vehicle.position });
  }

  /** Shooting at a car is a crime if somebody else sits in it or owns it, but not once for every bullet. */
  #wrong(offender: EntityId, position: Readonly<Vec3>): void {
    if (this.vehicle.occupants.includes(offender) || this.#time - this.#hurtAt < ONCE) return;
    this.#hurtAt = this.#time;
    this.#world.events.emit('crime', { type: 'propertyDamage', offender, victim: this.vehicle.occupants[0] ?? null, position });
  }

  #isEngine({ y, z }: Readonly<Vec3>): boolean {
    const { cabin } = this.vehicle.handling;
    return !this.vehicle.pulledBy && z < cabin.front + 0.1 && y < cabin.base + 0.12;
  }

  /** Metal, glass, lamps and tyres of a crash. */
  crash({ low: from, high: to, way: into, change }: Crash, source: EntityId | null): void {
    const across = Math.max(to.x - from.x, to.z - from.z);
    const depth = dentDepth(change, across);
    if (depth <= 0) return;
    this.crush.hit({ low: from, high: to, way: into, depth, reach: 0.5 + depth * 1.1 + Math.min(0.35, across * 0.2) });
    const middle = place.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    const [front, rear] = endsOf(this.vehicle.handling);
    const point = this.toWorld(middle, new Vector3());
    this.lose(crashLoss(change, (middle.z * 2 - front - rear) / (rear - front)), { amount: change, type: 'collision', source, point, impulse: NO_PUSH });
    // After the loss of health, which decides whether a tyre bursts.
    this.#follow(change);
    if (change < JOLT) return;
    for (const occupant of this.vehicle.occupants) {
      if (occupant === null) continue;
      this.#world.get(occupant, 'damageable')?.applyDamage({ amount: (change - JOLT) * 6, type: 'collision', source, point, impulse: NO_PUSH });
    }
  }

  /** What the dents have done to everything that is mounted on the metal. */
  #follow(change: number): void {
    const { crush, vehicle } = this;
    const worn = this.health < STAGES.smokes;
    const { size, wheelbase, track } = vehicle.handling;
    const bent = (x: number, y: number, z: number): number => crush.at(about.set(x, y, z), moved).length();
    const side = size.width / 2;
    const [front, rear] = endsOf(vehicle.handling);
    for (let i = 0; i < 4; i++) {
      const left = i % 2 === 0 ? -1 : 1;
      if (!this.lamps[i] && bent(left * side * 0.75, 0.68, i < 2 ? front : rear) > LAMP) {
        this.lamps[i] = true;
        this.#scatter(place.set(left * side * 0.75, 0.68, i < 2 ? front : rear), 7);
      }
      const gauge = (i < 2 ? track.front : track.rear) / 2;
      if (worn && !vehicle.flat[i] && bent(left * gauge, 0.3, (i < 2 ? -wheelbase : wheelbase) / 2) > PUNCTURE) this.puncture(i);
    }
    for (const pane of PANES) {
      const at = this.#paneAt(pane, place);
      const far = bent(at.x, at.y, at.z);
      // Only the windscreen holds together when it breaks.
      if (far > SHATTER || (pane !== 'windscreen' && far > CRACK) || (pane !== 'windscreen' && change > 17)) this.breakPane(pane, 2);
      else if (far > CRACK || change > 9) if (pane === 'windscreen') this.breakPane(pane, 1);
    }
    this.#misalign();
    this.#shorten();
    this.fittings.strain(crush, vehicle, this.#random);
    this.version++;
  }

  /** Wheels that have been pushed back on one side pull the car to that side, once it is in a bad way. */
  #misalign(): void {
    const { crush, vehicle } = this;
    const share = pullAt(this.health);
    if (share === 0) {
      vehicle.bend = 0;
      return;
    }
    const { wheelbase, track } = vehicle.handling;
    const right = crush.at(about.set(track.front / 2, 0.3, -wheelbase / 2), moved).z;
    const left = crush.at(about.set(-track.front / 2, 0.3, -wheelbase / 2), moved).z;
    vehicle.bend = clamp((right - left) * 0.32, -0.075, 0.075) * share;
  }

  /** What others bump into ends where the metal does. */
  #shorten(): void {
    const { handling } = this.vehicle;
    const [front, rear] = endsOf(handling);
    this.vehicle.crumple(this.#pushedIn(front, handling.cabin.base), this.#pushedIn(rear, handling.cabin.base));
  }

  /** How much shorter it is at one end, in metres. */
  #pushedIn(end: number, height: number): number {
    const { width } = this.vehicle.handling.size;
    let [sum, most] = [0, 0];
    for (let i = 0; i < 5; i++) {
      this.crush.at(place.set((i / 4 - 0.5) * width * 0.9, height * 0.6, end), moved);
      const inwards = Math.max(0, moved.z * -Math.sign(end));
      sum += inwards / 5;
      most = Math.max(most, inwards);
    }
    return clamp((sum + most) / 2, 0, 0.5);
  }

  /** Roughly the middle of a window. */
  #paneAt(pane: Pane, out: Vector3): Vector3 {
    const { size, cabin } = this.vehicle.handling;
    const y = (cabin.base + size.height) / 2;
    if (pane === 'windscreen') return out.set(0, y, cabin.front + 0.3);
    if (pane === 'rear') return out.set(0, y, cabin.rear - 0.15);
    const middle = (cabin.front + cabin.rear) / 2;
    return out.set((pane.endsWith('right') ? 1 : -1) * (size.width / 2 - 0.1), y, middle + (pane.startsWith('front') ? -0.45 : 0.6));
  }

  #has(pane: Pane): boolean {
    const { model } = this.vehicle;
    return !isModel(model) || (LOOKS[model].panes ?? PANES).includes(pane);
  }

  /** 1 cracks it and 2 takes it out. It never gets better by itself. */
  breakPane(pane: Pane, state: 1 | 2): void {
    if ((this.panes[pane] ?? 0) >= state || !this.#has(pane)) return;
    this.panes[pane] = state;
    this.version++;
    if (state < 2) return;
    this.#scatter(this.#paneAt(pane, place), pane === 'windscreen' ? 26 : 16);
  }

  #scatter(at: Vector3, count: number): void {
    this.toWorld(at, place);
    const { velocity } = this.vehicle;
    effects.debris('glass', place, { x: velocity.x * 0.6, y: 0.6, z: velocity.z * 0.6 }, count, 0.3);
  }

  puncture(wheel: number): void {
    const { vehicle } = this;
    if (vehicle.flat[wheel]) return;
    vehicle.flat[wheel] = true;
    this.version++;
    const { wheelbase, track } = vehicle.handling;
    const front = wheel < 2;
    this.toWorld(local.set(((wheel % 2 === 0 ? -1 : 1) * (front ? track.front : track.rear)) / 2, 0.25, (front ? -wheelbase : wheelbase) / 2), place);
    effects.puff(place, NO_PUSH, 0.6, 0.35, 0.8);
    sounds.play('hit-metal', { at: place, rate: 0.55 });
  }

  /** What a bullet goes through on its way. Both are in the vehicle's space. */
  #shoot(from: Vector3, along: Vector3, { amount, type, source, point, impulse }: Readonly<DamageHit>): void {
    const { size, cabin, wheelbase, track, wheelRadius } = this.vehicle.handling;
    const { x, y, z } = from;
    // Wheels lie behind the skin.
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const [wx, wz] = [(side * (i < 2 ? track.front : track.rear)) / 2, (i < 2 ? -wheelbase : wheelbase) / 2];
      const reach = Math.abs(along.x) > 0.2 ? (wx - x) / along.x : 0;
      if (reach < -0.3 || reach > 0.4) continue;
      if (Math.hypot(y + along.y * reach - wheelRadius, z + along.z * reach - wz) < wheelRadius) this.puncture(i);
    }
    if (y < cabin.base - 0.06) return;
    const inside = Math.abs(x) > size.width / 2 - 0.24 && Math.abs(along.x) > Math.abs(along.z) * 0.5;
    const pane: Pane | undefined = y > size.height - 0.09 ? undefined
      : inside ? `${z < (cabin.front + cabin.rear) / 2 + 0.05 ? 'front' : 'rear'}-${x > 0 ? 'right' : 'left'}`
      : z < (cabin.front + cabin.rear) / 2 ? 'windscreen' : 'rear';
    if (pane && this.#has(pane)) {
      const hits = (this.#hits.get(pane) ?? 0) + 1;
      this.#hits.set(pane, hits);
      if ((this.panes[pane] ?? 0) < 2) sounds.play('glass-break', { at: point, volume: 0.5 });
      this.breakPane(pane, pane === 'windscreen' && hits < 5 ? 1 : 2);
    }
    // And whoever sits behind it.
    if (!isModel(this.vehicle.model)) return;
    const { seats } = CABINS[this.vehicle.model];
    for (let seat = 0; seat < this.vehicle.occupants.length; seat++) {
      const occupant = this.vehicle.occupants[seat];
      const hip = seats[seat];
      if (occupant === null || occupant === undefined || !hip) continue;
      const target = this.#world.get(occupant, 'damageable');
      if (!target) continue;
      // Between the chest and the top of the head.
      const chest = place.set(hip.x, clamp(y, hip.y + 0.3, hip.y + 0.72), hip.z);
      const reach = chest.sub(from).dot(along);
      if (reach < 0 || moved.copy(from).addScaledVector(along, reach).distanceTo(place.set(hip.x, clamp(y + along.y * reach, hip.y + 0.3, hip.y + 0.72), hip.z)) > HEAD) continue;
      const head = y + along.y * reach > hip.y + 0.56;
      target.applyDamage({ amount: amount * 0.75, type, source, point, impulse, bodyPart: head ? 'head' : 'torso' });
      const { player, events } = this.#world;
      if (amount > 0 && source === player && occupant !== player) events.emit('crime', { type: target.health <= 0 ? 'murder' : 'assault', offender: player, victim: occupant, position: point });
      break;
    }
  }

  /** A bat or a kick. */
  #knock(at: Readonly<Vec3>, into: Readonly<Vec3>): void {
    Object.assign(low, at);
    Object.assign(high, at);
    this.crush.hit({ low, high, way: into, depth: 0.045, reach: 0.42 });
    const { base } = this.vehicle.handling.cabin;
    if (at.y > base - 0.05) this.#shoot(place.copy(at).clone(), push.copy(into).clone(), { amount: 0, type: 'melee', source: null, point: this.toWorld(at, new Vector3()), impulse: NO_PUSH });
    this.#follow(0);
  }

  /** The side that faces a blast. */
  #blowIn(at: Readonly<Vec3>, into: Vector3, amount: number): void {
    const { width, height } = this.vehicle.handling.size;
    const [front, rear] = endsOf(this.vehicle.handling);
    into.y *= 0.3;
    if (into.lengthSq() < 1e-6) return;
    into.normalize();
    Object.assign(low, { x: clamp(at.x - 0.7, -width / 2, width / 2), y: height * 0.2, z: clamp(at.z - 0.8, front, rear) });
    Object.assign(high, { x: clamp(at.x + 0.7, -width / 2, width / 2), y: height * 0.8, z: clamp(at.z + 0.8, front, rear) });
    this.crush.hit({ low, high, way: into, depth: clamp(amount / 700, 0.03, 0.32), reach: 0.9 });
    this.soot = Math.max(this.soot, Math.min(0.3, amount / 900));
    if (amount > 60) for (const pane of PANES) if (this.#random() < amount / 140) this.breakPane(pane, 2);
    this.#follow(amount / 14);
  }

  // --- As time goes by ------------------------------------------------------------------------------------------

  /** Once per fixed step. */
  step(dt: number): void {
    this.#time += dt;
    if (this.health <= 0) {
      this.#fuse -= dt;
      if (this.burnt < 0 && this.#fuse <= 0) this.#explode();
      if (this.burnt >= 0) this.burnt += dt;
    } else if (this.burns) this.#smoulder(dt);
    if (this.health > 0 && this.health < STAGES.smokes) this.#run(dt);
  }

  #smoulder(dt: number): void {
    this.soot = Math.min(0.42, this.soot + dt * 0.045);
    this.version++;
    this.#lick += dt;
    if (this.#lick < LICK) return;
    this.#lick -= LICK;
    const hit = this.#burn;
    hit.amount = BURNING * LICK;
    hit.source = this.#blame;
    this.toWorld(this.#engine(place), hit.point as Vector3);
    this.lose(hit.amount, hit);
  }

  /** Runs badly: less power, and moments without any. */
  #run(dt: number): void {
    const { vehicle, health } = this;
    if (this.#stutter > 0) this.#stutter -= dt;
    else if (health < STAGES.fails && this.#random() < dt * (health < STAGES.burns ? 2.4 : 0.9)) this.#stutter = 0.12 + this.#random() * 0.32;
    vehicle.power = this.#stutter > 0 ? 0.02 : powerAt(health);
  }

  /** Where the engine is. */
  #engine(out: Vector3): Vector3 {
    const { cabin, size } = this.vehicle.handling;
    return out.set(0, cabin.base * 0.86, (cabin.front - size.length / 2) / 2 + 0.05);
  }

  #explode(): void {
    const { vehicle } = this;
    const { events } = this.#world;
    const { size, mass } = vehicle.handling;
    this.burnt = 0;
    this.soot = 1;
    this.crush.burst(0.2);
    for (const pane of PANES) this.breakPane(pane, 2);
    this.lamps.fill(true);
    vehicle.flat.fill(true);
    vehicle.wrecked = true;
    vehicle.power = 0;
    vehicle.lights.head = false;
    vehicle.lights.indicators = 'off';
    vehicle.setControls({ throttle: 0, brake: 0.4, steer: 0, handbrake: true });
    this.version++;
    const at = this.toWorld(place.set(0, size.height * 0.45, 0), new Vector3());
    for (const occupant of vehicle.occupants) {
      if (occupant === null) continue;
      const target = this.#world.get(occupant, 'damageable');
      target?.applyDamage({ amount: 10_000, type: 'explosion', source: this.#blame, point: at, impulse: NO_PUSH });
      if (this.#blame === this.#world.player && occupant !== this.#world.player) events.emit('crime', { type: 'murder', offender: this.#blame, victim: occupant, position: at });
    }
    if (vehicle.kinematic) vehicle.setKinematic(false);
    // Up in the air, tail or nose first.
    vehicle.body.applyImpulse(push.set((this.#random() - 0.5) * 1.6, 4.4 + this.#random() * 1.6, (this.#random() - 0.5) * 1.6).multiplyScalar(mass), true);
    const spin = (scale: number): number => (this.#random() - 0.5) * scale * mass;
    vehicle.body.applyTorqueImpulse(push.set((this.#random() < 0.5 ? -1 : 1) * mass * (0.7 + this.#random() * 1.3), spin(1.2), spin(2.4)).applyQuaternion(vehicle.rotation), true);
    this.fittings.burst(vehicle, this.#random);
    events.emit('explosion', { position: at, radius: BLAST.radius, damage: BLAST.damage, source: this.#blame });
  }

  // --- Smoke and fire -------------------------------------------------------------------------------------------

  /** Once a frame, with where the body is drawn. */
  smoke(position: Readonly<Vec3>, rotation: Readonly<Quaternion>): void {
    const { health, vehicle } = this;
    const wreck = this.burnt >= 0;
    const out = this.burnt > BLAZE + SMOULDER;
    if (health >= STAGES.smokes || out || (health <= 0 && !wreck)) {
      this.#plume?.stop();
      this.#plume = undefined;
      this.#crackle?.stop(1.5);
      this.#crackle = undefined;
      return;
    }
    const plume = (this.#plume ??= effects.plume(position));
    const { height } = vehicle.handling.size;
    if (wreck) place.set(0, height * 0.52, 0);
    else this.#engine(place);
    place.applyQuaternion(rotation);
    // On its roof, the fire is still on top.
    plume.position.x = position.x + place.x;
    plume.position.y = position.y + Math.max(place.y, -0.2);
    plume.position.z = position.z + place.z;
    const { velocity } = vehicle;
    [plume.velocity.x, plume.velocity.y, plume.velocity.z] = [velocity.x, velocity.y, velocity.z];
    plume.ground = position.y - (wreck ? height : 0);
    if (wreck) {
      const left = clamp(1 - this.burnt / BLAZE, 0, 1);
      plume.flames = Math.min(1, left * 1.7);
      plume.smoke = left > 0 ? 0.75 : 0.45 * (1 - (this.burnt - BLAZE) / SMOULDER);
      plume.shade = left > 0 ? 1 : 0.6;
      plume.size = 1.25;
    } else {
      plume.flames = this.burns ? 0.35 + 0.65 * (1 - health / STAGES.burns) : 0;
      plume.smoke = this.burns ? 0.75 : clamp((STAGES.smokes - health) / (STAGES.smokes - STAGES.burns), 0.4, 0.9);
      plume.shade = this.burns ? 1 : clamp((STAGES.smokes - health) / 330, 0.08, 0.92);
      plume.size = this.burns ? 0.6 : 0.34;
    }
    if (plume.flames > 0) {
      this.#crackle ??= sounds.play('fire', { at: plume.position });
      this.#crackle.move(plume.position);
      this.#crackle.setVolume(plume.flames);
    } else if (this.#crackle) {
      this.#crackle.stop(1.5);
      this.#crackle = undefined;
    }
  }

  // --- As good as new -------------------------------------------------------------------------------------------

  repair(): void {
    const { vehicle } = this;
    this.health = FULL;
    this.crush.clear();
    for (const pane of PANES) this.panes[pane] = 0;
    this.lamps.fill(false);
    this.soot = 0;
    this.burnt = -1;
    this.#fuse = Infinity;
    this.#blame = null;
    this.#lick = this.#stutter = 0;
    this.#hits.clear();
    this.fittings.restore();
    vehicle.flat.fill(false);
    vehicle.bend = 0;
    vehicle.power = 1;
    vehicle.wrecked = false;
    vehicle.crumple(0, 0);
    this.version++;
  }

  /** All that `wear` needs to put it back into this state. */
  describe(): VehicleWear {
    const { health, soot, crush, panes, lamps, fittings, vehicle } = this;
    return {
      health,
      soot,
      // Adding nothing turns -0 into 0, as JSON does.
      dents: crush.whole ? [] : Array.from(crush.values, (metres) => Math.round(metres * 1000) + 0),
      panes: Object.fromEntries(PANES.filter((pane) => panes[pane]).map((pane) => [pane, panes[pane] ?? 0])),
      lamps: [...lamps],
      flat: [...vehicle.flat],
      bend: vehicle.bend,
      ...fittings.describe(),
    };
  }

  /** Puts it into a state that `describe` has returned. It never burns, because nobody would be there to see it. */
  wear({ health, soot, dents, panes, lamps, flat, lost, loose }: VehicleWear): void {
    this.repair();
    const { vehicle } = this;
    this.health = clamp(health, STAGES.burns + 1, FULL);
    this.soot = clamp(soot, 0, 1);
    this.crush.load(dents);
    for (const pane of PANES) this.panes[pane] = panes[pane] === 1 ? 1 : panes[pane] === 2 ? 2 : 0;
    for (let i = 0; i < 4; i++) {
      this.lamps[i] = lamps[i] === true;
      vehicle.flat[i] = flat[i] === true;
    }
    // From the dents and not from `bend`, which older saves have for cars that are hardly damaged.
    this.#misalign();
    vehicle.power = powerAt(this.health);
    this.fittings.wear(lost, loose);
    this.#shorten();
    this.version++;
  }

  dispose(): void {
    this.#plume?.stop();
    this.#crackle?.stop(0.3);
    this.fittings.restore();
  }
}
