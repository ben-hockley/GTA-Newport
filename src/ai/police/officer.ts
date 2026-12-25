/**
 * One officer. In a car they sit still. On foot, `step` moves them in every fixed step, and `think` runs after every
 * second one, when the navigation has worked out how they get round each other.
 */
import type { CrowdAgent } from 'recast-navigation';
import { Vector3 } from 'three/webgpu';
import type { DamageHit, EntityId, Vec3, World } from '../../engine/contracts.ts';
import type { Person } from '../../engine/people.ts';
import { type Officer as Duty, police } from '../../engine/police.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { sounds } from '../../engine/sounds.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { armoury } from '../../engine/weapons.ts';
import type { Cars } from '../crowd/cars.ts';
import type { Navigation } from '../crowd/navigation.ts';
import { between, type Random, seeded } from '../crowd/random.ts';
import { perception } from '../perception/perception.ts';
import type { Intel } from './intel.ts';
import { Kit, type Tool } from './kit.ts';
import { BATON, CAR_SIGHT, FOOT, GUN, STUN } from './rules.ts';

/** What everyone on foot shares. */
export interface Beat {
  readonly world: World;
  readonly navigation: Navigation;
  readonly intel: Intel;
  readonly traffic: Cars;
  readonly officers: readonly Officer[];
  /** Metres from the sea to the ground below a place, or undefined. */
  ground(x: number, y: number, z: number): number | undefined;
  seconds: number;
  /** When somebody last fired a stun gun: one at a time is enough. */
  stunned: number;
}

/** Seconds between two thoughts. */
export const THOUGHT = 1 / 30;
/** Metres from the feet to the eyes, and to where people are aimed at. */
const [EYES, CHEST] = [1.6, 1.2];
/** Radians a second. */
const TURN = 9;
/** Metres from their middle to their side. */
const RADIUS = 0.3;
const TAU = Math.PI * 2;
/** Metres to the player at which whoever makes the arrest stops, on foot and at the door of a car. */
const ARREST = { hands: 1.25, door: 0.4 } as const;
/** Metres from the middle of the player's car, and seconds there, before an officer pulls them out. Longer than an arrest takes. */
const DOOR = { reach: 3, after: 4.5 } as const;
/** Metres that the others keep while one makes the arrest. */
const RING = 4.5;
/** Seconds after the stun gun or a blow in which they do nothing else. */
const RECOVER = 0.7;
/** Frame of the swing at which the baton lands, in seconds. */
const LANDS = 0.36;

const [target, way, origin, muzzle, aim, feet] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];

const push = { x: 0, z: 0 };

export class Officer implements Duty {
  readonly person: Person;
  readonly armed: boolean;
  readonly position = new Vector3();
  heading = 0;
  dead = false;
  /** Their place among those near the player, from 0, the closest. */
  rank = 0;
  /** The car that they sit in, and where. */
  vehicle: Vehicle | undefined;
  seat = 0;
  /** Seconds since they died. */
  gone = 0;
  disposed = false;
  readonly #world: World;
  readonly #random: Random;
  readonly #kit: Kit;
  readonly #leave: () => void;
  #agent: CrowdAgent | undefined;
  readonly #from = new Vector3();
  readonly #to = new Vector3();
  readonly #velocity = new Vector3();
  readonly #goal = new Vector3(Infinity, 0, 0);
  #second = false;
  #lift = 0;
  #ground = 0;
  #thoughts: number;
  #clear = false;
  /** Whether the baton may be out, and seconds until it can be used again. */
  #busy = 0;
  #blow = 0;
  /** Seconds for which the stun gun or the gun has been on the player. */
  #aimed = 0;
  /** Rounds left in the burst, and seconds to the next round or burst. */
  #burst = 0;
  #rest = 0;
  /** Where they fight from. */
  readonly #post = new Vector3();
  #posted = 0;
  #covered = false;
  #face: number | undefined;
  /** Seconds beside the door of the player's car. */
  #pulls = 0;
  /** Seconds left at one place of the search. */
  #looks = 0;

  constructor(world: World, person: Person, armed: boolean, seed: number) {
    this.#world = world;
    this.person = person;
    this.armed = armed;
    this.#random = seeded(seed);
    this.#thoughts = seed % 8;
    this.#kit = new Kit(person.animator);
    person.onRelease = ({ feet: at, heading }) => {
      this.position.copy(at);
      this.heading = heading;
      this.#stand();
    };
    this.#leave = police.join(this);
  }

  get entity(): EntityId {
    return this.person.entity;
  }

  get awake(): boolean {
    return !this.dead && (this.vehicle !== undefined || !this.person.held);
  }

  get onFoot(): boolean {
    return this.vehicle === undefined;
  }

  /** On their feet, and able to do something. */
  get ready(): boolean {
    return this.awake && this.onFoot;
  }

  sees(place: Readonly<Vec3>): boolean {
    const { vehicle } = this;
    if (!vehicle) return perception.sees(this.position, this.heading, place);
    // Whoever sits in the back sees no more than the driver.
    if (this.seat !== 0) return false;
    const { x, y, z } = vehicle.position;
    const [dx, dz] = [place.x - x, place.z - z];
    const far = Math.hypot(dx, dz);
    const { x: qx, y: qy, z: qz, w } = vehicle.rotation;
    const ahead = dx * -2 * (qx * qz + w * qy) + dz * -(1 - 2 * (qx * qx + qy * qy)) > -0.17 * far;
    if (far > Math.min(ahead ? CAR_SIGHT.ahead : CAR_SIGHT.behind, perception.range * 1.3) || Math.abs(place.y - y) > 14) return false;
    origin.set(x, y + 1.25, z);
    return perception.clear(origin, place);
  }

  // --- In and out of a car -----------------------------------------------------------------------

  sit(vehicle: Vehicle, seat: number): void {
    this.#dropAgent();
    this.#draw(undefined);
    this.person.solid = false;
    this.person.animator.stop();
    this.vehicle = vehicle;
    this.seat = seat;
    vehicle.occupants[seat] = this.entity;
    this.person.actor.hold();
    this.position.copy(vehicle.position);
  }

  /** Returns false if there is no room beside the car. */
  getOut(): boolean {
    const { vehicle, seat, person } = this;
    if (!vehicle || this.dead) return false;
    for (const side of [seat % 2 === 0 ? 1 : -1, seat % 2 === 0 ? -1 : 1]) {
      const heading = door(vehicle, seat, side, feet);
      if (!person.actor.fits(feet)) continue;
      if (vehicle.occupants[seat] === this.entity) vehicle.occupants[seat] = null;
      this.vehicle = undefined;
      this.#lift = this.#ground = 0;
      person.animator.ease(0.3);
      person.actor.release({ feet, heading });
      this.#world.events.emit('vehicleExited', { vehicle: vehicle.entity, occupant: this.entity, seat });
      sounds.play('car-door-open', { at: feet, volume: 0.8 });
      return true;
    }
    return false;
  }

  /** On their feet from now on. */
  #stand(): void {
    this.vehicle = undefined;
    this.person.solid = !this.dead;
    this.#dropAgent();
    this.#velocity.set(0, 0, 0);
  }

  #dropAgent(): void {
    if (this.#agent) this.#navigation?.remove(this.#agent);
    this.#agent = undefined;
    this.#goal.x = Infinity;
  }
  #navigation: Navigation | undefined;

  /** Puts them on their feet somewhere, such as beside a road block. */
  place(at: Readonly<Vec3>, heading: number): void {
    this.position.copy(at);
    this.heading = heading;
    this.person.place(at, heading);
    this.#stand();
  }

  // --- Moving ------------------------------------------------------------------------------------

  /** In every fixed step. */
  step(dt: number): void {
    const { person, position, vehicle } = this;
    if (vehicle) {
      position.copy(vehicle.position);
      // Somebody has pulled them out.
      if (vehicle.occupants[this.seat] !== this.entity) this.#stand();
      return;
    }
    if (this.dead) this.gone += dt;
    if (person.held || this.dead) {
      this.#dropAgent();
      this.#aimed = 0;
      position.copy(person.position);
      return;
    }
    const [wasX, wasZ] = [position.x, position.z];
    if (this.#agent) {
      // Halfway in the first step after a thought, and all the way in the second.
      position.lerpVectors(this.#from, this.#to, this.#second ? 1 : 0.5);
      this.#second = true;
    }
    const share = Math.min(1, dt * 10);
    this.#velocity.x += ((position.x - wasX) / dt - this.#velocity.x) * share;
    this.#velocity.z += ((position.z - wasZ) / dt - this.#velocity.z) * share;
    const speed = Math.hypot(this.#velocity.x, this.#velocity.z);
    const wanted = this.#face ?? (speed > 0.35 ? Math.atan2(-this.#velocity.x, -this.#velocity.z) : undefined);
    if (wanted !== undefined) {
      const left = turned(wanted - this.heading);
      this.heading += Math.sign(left) * Math.min(Math.abs(left), TURN * dt);
    }
    if (this.#blow > 0 && (this.#blow -= dt) <= 0) this.#lands();
    this.#lift += (this.#ground - this.#lift) * share;
    person.move(feet.copy(position).setY(position.y + this.#lift), this.heading, this.#velocity);
  }

  /** Sends them somewhere, or keeps them where they are. */
  #go(beat: Beat, to: Readonly<Vec3> | undefined, speed: number): void {
    this.#navigation = beat.navigation;
    if (!this.#agent) {
      this.#agent = beat.navigation.add(this.position, 'free');
      if (!this.#agent) return;
      this.#from.copy(this.position);
      this.#to.copy(this.position);
    }
    const { raw } = this.#agent;
    const params = raw.params;
    params.set_maxSpeed(to ? speed : 0);
    params.set_maxAcceleration(11);
    if (!to) return;
    // A path costs time, so not for every step of the player.
    if (Math.hypot(to.x - this.#goal.x, to.z - this.#goal.z) < Math.max(0.35, Math.hypot(to.x - this.position.x, to.z - this.position.z) * 0.08)) return;
    if (beat.navigation.go(this.#agent, to, 'free')) this.#goal.copy(to);
  }

  /** Where the navigation has taken them. Before anything else in a thought. */
  #follow(beat: Beat): void {
    if (!this.#agent) return;
    const { raw } = this.#agent;
    this.#from.copy(this.position);
    this.#to.set(raw.get_npos(0), raw.get_npos(1), raw.get_npos(2));
    this.#second = false;
    // The mesh knows no cars. Whoever is about to walk into one goes along its side.
    if (beat.traffic.touching(this.#to, RADIUS, push)) {
      this.#to.x += push.x;
      this.#to.z += push.z;
      raw.set_npos(0, this.#to.x);
      raw.set_npos(2, this.#to.z);
    }
    // Moved by something else.
    if (this.#from.distanceToSquared(this.#to) > 1.2) this.#dropAgent();
    if (this.#thoughts % 3 === 0) this.#ground = (beat.ground(this.#to.x, this.#to.y, this.#to.z) ?? this.#to.y) - this.#to.y;
  }

  // --- What they do ------------------------------------------------------------------------------

  /** After the player. */
  hunt(beat: Beat): void {
    if (!this.#begin(beat)) return;
    const { intel } = beat;
    target.copy(intel.here);
    const far = Math.hypot(target.x - this.position.x, target.z - this.position.z);
    if (intel.unseen > 2.5 || intel.over) {
      this.#search(beat);
      return;
    }
    if (this.#thoughts % 6 === 0) {
      origin.copy(this.position).y += EYES;
      this.#clear = intel.seen && far < GUN.range * 1.4 && perception.clear(origin, aim.copy(intel.truth).setY(intel.truth.y + (intel.inside ? 0.9 : CHEST)));
    }
    this.#busy = Math.max(0, this.#busy - THOUGHT);
    if (this.#busy > 0) {
      this.#look(target);
      this.#go(beat, undefined, 0);
      return;
    }
    const held = intel.surrendering || intel.down || (intel.vehicle !== undefined && intel.halted > 0.6 && intel.violent <= 0);
    if (held) this.#arrest(beat, far);
    else if (this.armed && (intel.violent > 0 || intel.level >= 4)) this.#shootOut(beat, far);
    else this.#chase(beat, far);
  }

  /** To a place, without any hurry unless `runs`. Returns whether they are there. */
  walk(beat: Beat, to: Readonly<Vec3>, runs: boolean, near = 0.9): boolean {
    if (!this.#begin(beat)) return false;
    this.#draw(undefined);
    this.#face = undefined;
    this.#go(beat, to, runs ? FOOT.run : FOOT.walk);
    return Math.hypot(to.x - this.position.x, to.z - this.position.z) < near;
  }

  /** Stands there and looks at something, with their gun out if they have one. */
  guard(beat: Beat, at: Readonly<Vec3>, watch: Readonly<Vec3>): void {
    const there = this.walk(beat, at, true, 0.5);
    if (!there) return;
    this.#go(beat, undefined, 0);
    this.#draw(this.armed ? 'rifle' : undefined);
    this.#look(watch);
  }

  #begin(beat: Beat): boolean {
    this.#thoughts++;
    if (!this.ready) return false;
    this.#follow(beat);
    return true;
  }

  #look({ x, z }: Readonly<Vec3>): void {
    this.#face = Math.atan2(-(x - this.position.x), -(z - this.position.z));
  }

  /** Takes something in their hand, or puts everything away. */
  #draw(tool: Tool | undefined, aims = false): void {
    const { animator } = this.person;
    this.#kit.show(tool);
    animator.stance = tool === 'rifle' ? 'rifle' : tool === 'stun' ? 'pistol' : 'none';
    animator.grasps = tool === 'baton';
    animator.aim.active = aims;
    if (!aims) {
      animator.crouched = false;
      return;
    }
    way.copy(aim).sub(origin.copy(this.position).setY(this.position.y + EYES - 0.15));
    animator.aim.yaw = turned(Math.atan2(-way.x, -way.z) - this.heading);
    animator.aim.pitch = Math.atan2(way.y, Math.hypot(way.x, way.z));
  }

  /** Walks up to someone who has given up, lies there or cannot drive on. The first two do it, and the others watch. */
  #arrest(beat: Beat, far: number): void {
    const { intel } = beat;
    this.#aimed = this.#burst = 0;
    this.#look(target);
    aim.copy(intel.truth).y += CHEST - 0.1;
    const works = this.rank < 2;
    this.#draw(this.armed ? 'rifle' : works ? undefined : 'stun', !works || (this.armed && far > 3));
    let near: number = ARREST.hands;
    if (intel.vehicle && works) {
      // To the driver's door, and the second one to the other.
      door(intel.vehicle, 0, this.rank === 0 ? 1 : -1, way);
      near = ARREST.door;
      target.copy(way);
    } else if (!works) near = RING + (this.rank % 3) * 1.4;
    const left = Math.hypot(target.x - this.position.x, target.z - this.position.z);
    // Whoever keeps their foot down although they are stuck gets no peace either.
    const { inside } = intel;
    this.#pulls = inside && works && this.position.distanceTo(inside.position) < DOOR.reach ? this.#pulls + THOUGHT : 0;
    if (inside && this.#pulls > DOOR.after) this.#pullOut(inside);
    this.#go(beat, left > near ? target : undefined, left > 5 ? FOOT.run : 2.4);
  }

  /** Opens the door and puts the driver on the road, where the arrest is a matter of a second. */
  #pullOut(vehicle: Vehicle): void {
    this.#pulls = 0;
    this.#busy = RECOVER;
    door(vehicle, 2, 1, feet);
    sounds.play('car-door-open', { at: feet });
    vehicles.eject();
    teleportPlayer(feet);
    ragdolls.drop(this.#world.player, {});
  }

  /** Runs after them, from both sides if there are several, and ends it with the stun gun or the baton. */
  #chase(beat: Beat, far: number): void {
    const { intel } = beat;
    const { rank, position } = this;
    if (!intel.vehicle && this.#clear && far < STUN.range && beat.seconds - beat.stunned > STUN.again && !this.armed) {
      this.#stun(beat, far);
      return;
    }
    this.#aimed = Math.max(0, this.#aimed - THOUGHT * 2);
    if (!intel.vehicle && this.#clear && far < BATON.reach && !this.armed && (intel.speed > 0.6 || intel.violent > 0)) {
      this.#look(target);
      this.#draw('baton');
      this.person.animator.play('bat-swing', { over: 'upper', rate: 1.2 });
      sounds.play('swing', { at: position });
      this.#blow = LANDS;
      this.#busy = BATON.every;
      return;
    }
    this.#face = far < 4 ? Math.atan2(-(target.x - position.x), -(target.z - position.z)) : undefined;
    aim.copy(intel.truth).y += CHEST - 0.1;
    this.#draw(this.armed ? 'rifle' : far < 14 ? 'baton' : undefined, this.armed && this.#clear && far < 18);
    // The first runs straight at them, and the others to where they are going, a little to the side.
    if (rank > 0 && far > 6) {
      const side = (rank % 2 === 0 ? -1 : 1) * Math.min(5, far * 0.3);
      const lead = Math.min(8, far * 0.5) * (intel.speed > 1 ? 1 : 0);
      target.x += intel.fx * lead - intel.fz * side;
      target.z += intel.fz * lead + intel.fx * side;
    }
    // Armed officers do not come so close that someone could take hold of the gun.
    const near = this.armed ? 6 : 0.9;
    this.#go(beat, far > near ? target : undefined, this.armed && far < 16 ? 3 : FOOT.run);
  }

  #stun(beat: Beat, far: number): void {
    const { intel } = beat;
    this.#look(target);
    aim.copy(intel.truth).y += CHEST - 0.1;
    this.#draw('stun', true);
    // Someone who runs has to be followed.
    this.#go(beat, far > STUN.range * 0.6 ? target : undefined, 4);
    this.#aimed += THOUGHT;
    if (this.#aimed < (intel.level >= 3 ? STUN.aim.hard : STUN.aim.easy)) return;
    this.#aimed = 0;
    this.#busy = RECOVER;
    beat.stunned = beat.seconds;
    const player = this.#world.player;
    sounds.play('gun-cock', { at: this.position, rate: 1.7 });
    const hits = this.#random() < STUN.hits - Math.min(0.3, intel.speed * 0.04);
    this.#kit.crackle(this.position, intel.truth, hits);
    if (!hits) return;
    this.#hurt(player, 6, 25, 'melee');
    ragdolls.drop(player, { velocity: way.copy(intel.velocity).multiplyScalar(0.6) });
  }

  #lands(): void {
    const player = this.#world.player;
    const at = this.#world.get(player, 'transform')?.position;
    if (!at || !this.ready || police.surrendering || Math.hypot(at.x - this.position.x, at.z - this.position.z) > BATON.reach + 0.45 || Math.abs(at.y - this.position.y) > 1.5) return;
    sounds.play('punch', { at });
    this.#hurt(player, BATON.damage, BATON.push, 'melee');
  }

  #hurt(who: EntityId, amount: number, push: number, type: DamageHit['type']): void {
    const at = this.#world.get(who, 'transform')?.position;
    if (!at) return;
    way.set(at.x - this.position.x, 0, at.z - this.position.z).normalize();
    this.#world.get(who, 'damageable')?.applyDamage({
      amount, type, source: this.entity, bodyPart: 'torso',
      point: { x: at.x - way.x * 0.2, y: at.y + CHEST, z: at.z - way.z * 0.2 }, impulse: { x: way.x * push, y: 0, z: way.z * push },
    });
  }

  // --- With guns ---------------------------------------------------------------------------------

  #shootOut(beat: Beat, far: number): void {
    const { intel } = beat;
    this.#look(target);
    this.#posted -= THOUGHT;
    if (this.#posted <= 0 || Math.hypot(this.#post.x - target.x, this.#post.z - target.z) > GUN.range) this.#choose(beat, far);
    const left = Math.hypot(this.#post.x - this.position.x, this.#post.z - this.position.z);
    const there = left < 0.7;
    this.#go(beat, there ? undefined : this.#post, there ? 0 : this.#clear && far < 20 ? 3.4 : FOOT.run);
    // Lead the car a little.
    aim.copy(intel.truth).y += intel.inside ? 0.85 : CHEST;
    const [run, sprint] = [this.#velocity.length() > 3.8, far > GUN.range];
    const fires = this.#clear && !run && !sprint;
    this.#draw('rifle', this.#clear && !run);
    this.person.animator.crouched = there && this.#covered && !(fires && this.#burst > 0);
    this.#aimed = fires ? this.#aimed + THOUGHT : Math.max(0, this.#aimed - THOUGHT);
    this.#rest -= THOUGHT;
    if (!fires || this.#aimed < GUN.warn || this.#rest > 0) return;
    if (this.#burst <= 0) {
      const [least, most] = GUN.burst.rifle;
      this.#burst = Math.round(between(this.#random, least, most));
      this.#rest = this.#covered ? 0.35 : 0;
      if (this.#rest > 0) return;
    }
    if (!this.#safe(beat, far)) {
      this.#rest = 0.3;
      return;
    }
    this.#fire(intel);
    this.#rest = --this.#burst > 0 ? 0.13 : between(this.#random, GUN.rest[0], GUN.rest[1]);
  }

  #fire(intel: Intel): void {
    origin.copy(this.position).y += this.person.animator.crouched ? 1 : EYES - 0.18;
    way.copy(aim).sub(origin).normalize();
    muzzle.copy(origin).addScaledVector(way, 0.8);
    origin.addScaledVector(way, 0.45);
    const across = Math.abs(intel.velocity.x * -way.z + intel.velocity.z * way.x);
    this.person.animator.play('rifle-fire', { over: 'added' });
    armoury.shoot({ shooter: this.entity, weapon: 'rifle', origin, direction: way, muzzle, spread: ((GUN.spread + across * GUN.perSpeed) * Math.PI) / 180 });
  }

  /** Whether none of their own stands in the line of fire. */
  #safe({ officers, intel }: Beat, far: number): boolean {
    const [dx, dz] = [(intel.truth.x - this.position.x) / far, (intel.truth.z - this.position.z) / far];
    for (const other of officers) {
      if (other === this || other.vehicle) continue;
      const [ox, oz] = [other.position.x - this.position.x, other.position.z - this.position.z];
      const along = ox * dx + oz * dz;
      if (along > 0 && along < far + 3 && Math.abs(ox * dz - oz * dx) < 0.75) return false;
    }
    return true;
  }

  /** Behind a car, round the side, or closer. */
  #choose(beat: Beat, far: number): void {
    this.#posted = between(this.#random, 4, 8);
    this.#covered = false;
    if (!this.#clear || far > GUN.range * 0.8) {
      // The way there is more important than the place.
      this.#post.copy(target);
      this.#posted = 0.8;
      return;
    }
    // Every third one goes round the side while the others keep the player busy.
    if (this.rank % 3 !== 2) {
      let least = 17;
      for (const { x, y, z, ax, az, halfLength, halfWidth, speed, entity } of beat.traffic.near) {
        if (speed > 0.6 || entity === beat.intel.inside?.entity || Math.abs(y - this.position.y) > 2) continue;
        const [dx, dz] = [x - target.x, z - target.z];
        const away = Math.hypot(dx, dz);
        if (away < 9 || away > GUN.range * 0.75) continue;
        const [ux, uz] = [dx / away, dz / away];
        const along = Math.abs(ux * ax + uz * az);
        const room = along * halfLength + Math.sqrt(1 - Math.min(1, along * along)) * halfWidth + 0.55;
        way.set(x + ux * room, y, z + uz * room);
        const walk = Math.hypot(way.x - this.position.x, way.z - this.position.z);
        if (walk > least || beat.officers.some((other) => other !== this && other.#covered && other.#post.distanceToSquared(way) < 2.2)) continue;
        least = walk;
        this.#post.copy(way);
        this.#covered = true;
      }
      if (this.#covered) return;
    }
    const angle = Math.atan2(this.position.z - target.z, this.position.x - target.x) + (this.rank % 2 === 0 ? 1 : -1) * between(this.#random, 0.35, 0.95);
    const keep = Math.max(9, Math.min(24, far * between(this.#random, 0.65, 0.95)));
    const place = beat.navigation.nearest(way.set(target.x + Math.cos(angle) * keep, target.y, target.z + Math.sin(angle) * keep), 'free');
    this.#post.copy(place ?? this.position);
  }

  /** Runs to where the player was last, and then looks round the corners. */
  #search(beat: Beat): void {
    const { intel } = beat;
    this.#draw(this.armed ? 'rifle' : undefined);
    this.#face = undefined;
    this.#aimed = this.#burst = 0;
    this.#looks -= THOUGHT;
    const there = Math.hypot(this.#post.x - this.position.x, this.#post.z - this.position.z) < 1.5;
    if (this.#looks <= 0 || (there && this.#looks > 3)) {
      if (there && this.#looks > 3) {
        this.#looks = between(this.#random, 1, 2.6);
        return;
      }
      this.#looks = between(this.#random, 8, 14);
      const around = intel.unseen < 6 ? 3 : 24;
      const place = beat.navigation.nearest(way.set(intel.at.x + (this.#random() - 0.5) * around * 2, intel.at.y, intel.at.z + (this.#random() - 0.5) * around * 2), 'free');
      this.#post.copy(place ?? intel.at);
    }
    this.#go(beat, this.#post, intel.unseen < 8 || Math.hypot(intel.at.x - this.position.x, intel.at.z - this.position.z) > 30 ? FOOT.run : 2.2);
  }

  // --- The end -----------------------------------------------------------------------------------

  die(): void {
    if (this.dead) return;
    this.dead = true;
    this.#draw(undefined);
    this.#dropAgent();
  }

  update(dt: number): void {
    this.#kit.update(dt);
  }

  dispose(): void {
    this.disposed = true;
    this.#leave();
    this.#dropAgent();
    if (this.vehicle?.occupants[this.seat] === this.entity) this.vehicle.occupants[this.seat] = null;
    this.#kit.dispose();
    this.person.dispose();
  }
}

/** The shorter way round, from minus to plus half a turn. */
export function turned(angle: number): number {
  const left = angle % TAU;
  return left > Math.PI ? left - TAU : left < -Math.PI ? left + TAU : left;
}

/** Where someone stands beside the door of a seat, and the way they face as they get out. `side` is 1 for the right. */
export function door(vehicle: Vehicle, seat: number, side: number, out: Vector3): number {
  const { x, y, z, w } = vehicle.rotation;
  const [rx, rz] = [1 - 2 * (y * y + z * z), 2 * (x * z - w * y)];
  const [fx, fz] = [-2 * (x * z + w * y), -(1 - 2 * (x * x + y * y))];
  const [across, along] = [side * 1.5, seat < 2 ? 0.05 : -1];
  out.set(vehicle.position.x + rx * across + fx * along, vehicle.position.y + 0.04, vehicle.position.z + rz * across + fz * along);
  return Math.atan2(-rx * side, -rz * side);
}

