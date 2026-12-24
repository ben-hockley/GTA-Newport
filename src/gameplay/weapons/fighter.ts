/** The player with a weapon: aims, shoots, reloads, hits and throws, on foot, in cover and out of a car's window. */
import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { MathUtils, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { type Actor, actors, type LimbTarget } from '../../engine/actors.ts';
import type { EntityId, SeatIndex, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castShape } from '../../engine/physics.ts';
import { sounds } from '../../engine/sounds.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { Cover, type CoverWish } from '../cover/cover.ts';
import type { Arsenal } from './arsenal.ts';
import { type Ballistics, inLayer, RANGE, surfaceOf } from './ballistics.ts';
import type { Blow, Gun, WeaponDef } from './catalogue.ts';
import type { Effects } from './effects/effects.ts';
import type { Fires } from './fires.ts';
import type { Guns } from './guns.ts';
import { modelOf, type WeaponModel } from './models.ts';

/** Seconds for which the weapon stays up after a shot without aiming, and fists after a blow. */
const STAY_UP = 1.1;
/** Metres between two who fight, from middle to middle. */
const ROOM = 1.3;
const STAY_ANGRY = 3.5;
/** Seconds before a weapon that was hanging down can shoot. */
const RAISE = 0.16;
/** Seconds after a shot at which a shotgun is pumped. */
const PUMP = 0.36;
/** Seconds before a blow lands at which it is heard in the air. */
const WHOOSH = 0.13;
/** Seconds in which a press that came too early still counts. */
const REMEMBER = 0.18;
/** Heights of the shoulder above the feet. */
const SHOULDER = { standing: 1.46, crouching: 0.98 } as const;
/** Degrees that are added to the spread: for each m/s, and for shooting without looking. */
const WALKING = 0.35;
const BLIND = 4.5;
/** Soft lock: how far and how wide around the middle it finds someone, and how near they must be to hit them. */
const LOCK = { far: 60, wide: 0.75, near: 2.6 } as const;
/** Seconds in which it turns to them. */
const PULL = 0.2;
/** Angle in radians between the car's nose and the way that someone may shoot, at least and at most. */
const WINDOW = { least: 0.42, most: 2.75 } as const;
/** How much higher the camera is behind something low, in metres. */
const OVER = 0.42;
/** Radians by which a throw goes higher than the camera looks. */
const LOFT = 0.17;
const PEOPLE = queryGroups('characters');
const STRIKES = queryGroups('static', 'vehicles', 'characters', 'ragdolls', 'projectiles');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const UP = new Vector3(0, 1, 0);
const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

interface Busy {
  readonly kind: 'reload' | 'blow' | 'throw';
  time: number;
  /** When the magazine is in, the fist lands or the bottle flies. */
  readonly at: number;
  readonly end: number;
  done: boolean;
  readonly blow?: Blow;
}

export interface Sight {
  /** The crosshair is on the screen. */
  shown: boolean;
  /** Half the angle in radians that shots may stray by. */
  spread: number;
  /** On someone alive. */
  onTarget: boolean;
  /** Something close is in the way of the weapon, though not of the camera. */
  blocked: boolean;
}

export class Fighter {
  readonly sight: Sight = { shown: false, spread: 0, onTarget: false, blocked: false };
  readonly cover: Cover;
  /** Chooses a weapon, so the camera stands still and nothing fires. */
  choosing = false;
  readonly #world: World;
  readonly #arsenal: Arsenal;
  readonly #ballistics: Ballistics;
  readonly #guns: Guns;
  readonly #fires: Fires;
  readonly #effects: Effects;
  readonly #random: () => number;

  #shown: WeaponModel | undefined;
  #shownId = '';
  #busy: Busy | undefined;
  #cooldown = 0;
  #wants = 0;
  #up = 0;
  #raised = 0;
  #angry = 0;
  #bloom = 0;
  #combo = 0;
  #sinceBlow = Infinity;
  #empty = false;
  /** Seconds until the shotgun is pumped, or 0. */
  #pump = 0;

  #vehicle: Vehicle | undefined;
  #seat: SeatIndex = 0;
  /** Which window someone in a car shoots out of: 1 is the right one. 0 is none. */
  #window: 0 | 1 | -1 = 0;
  readonly #stop: (() => void)[];

  /** Where the camera looks, where the shoulder is, and the way from there to what the crosshair is on. */
  readonly #target = new Vector3();
  readonly #shoulder = new Vector3();
  readonly #way = new Vector3(0, 0, -1);
  readonly #look = new Vector3();
  readonly #from = new Vector3();
  readonly #muzzle = new Vector3();
  readonly #push = new Vector3();
  readonly #speed = new Vector3();
  readonly #turn = new Quaternion();
  readonly #seatBody = new Object3D();
  readonly #hit = new CastHit();
  readonly #ball = new RAPIER.Ball(LOCK.wide);
  readonly #fist = new RAPIER.Ball(0.3);
  readonly #hand = { position: new Vector3(), grip: true, fist: { along: new Vector3(), thumb: new Vector3() } } satisfies LimbTarget;
  readonly #wish: { -readonly [K in keyof CoverWish]: CoverWish[K] } = { x: 0, z: 0, yaw: 0, press: false, leave: false, aim: false, fire: false };

  constructor(world: World, parts: { arsenal: Arsenal; ballistics: Ballistics; guns: Guns; fires: Fires; effects: Effects; random: () => number }) {
    this.#world = world;
    this.#arsenal = parts.arsenal;
    this.#ballistics = parts.ballistics;
    this.#guns = parts.guns;
    this.#fires = parts.fires;
    this.#effects = parts.effects;
    this.#random = parts.random;
    this.cover = new Cover(world.physics);
    this.#stop = [
      world.events.on('vehicleEntered', ({ vehicle, occupant, seat }) => {
        if (occupant !== world.player) return;
        this.#vehicle = vehicles.of(vehicle);
        this.#seat = seat;
      }),
      world.events.on('vehicleExited', ({ occupant }) => {
        if (occupant === world.player) this.#vehicle = undefined;
      }),
    ];
  }

  /** For tests and tools. */
  get state(): { readonly busy: Busy['kind'] | undefined; readonly up: number; readonly window: number } {
    return { busy: this.#busy?.kind, up: this.#raised, window: this.#window };
  }

  // --- Each fixed step ------------------------------------------------------------------------

  fixedUpdate(dt: number): void {
    const actor = actors.of(this.#world.player);
    if (!actor) return;
    const { input } = this.#world;
    const { held } = this.#arsenal;
    this.#cooldown = Math.max(-dt, this.#cooldown - dt);
    this.#up = Math.max(0, this.#up - dt);
    this.#angry = Math.max(0, this.#angry - dt);
    this.#sinceBlow += dt;
    this.#wants = input.pressed('fire') && !this.choosing ? REMEMBER : Math.max(0, this.#wants - dt);
    this.#bloom = Math.max(0, this.#bloom - (held.gun?.spread.settle ?? 9) * dt);

    if (this.#vehicle) {
      this.#drive(dt, actor, this.#vehicle, held);
      return;
    }
    this.#window = 0;
    const able = !(actor.held ?? false) && (actor.ready || this.cover.active) && actor.animator.mode !== 'swim' && actor.animator.mode !== 'ladder';
    this.#takeCover(dt, actor, able);
    if (!able) {
      this.#lower(actor);
      if (this.#busy?.kind !== 'reload') this.#busy = undefined;
      this.#advance(dt, actor);
      return;
    }
    const aims = input.held('aim') && !this.choosing;
    const { stage, out } = this.cover;
    const inside = stage === 'lean' || stage === 'run' || stage === 'blind' || (stage === 'peek' && !out);
    const wantsToFire = this.#trigger(held.gun);
    if (held.gun && wantsToFire && !inside) this.#up = STAY_UP;
    if (inside && stage !== 'blind') this.#up = 0;
    const up = held.kind !== 'melee' && !inside && (aims || this.#up > 0);
    if (input.pressed('aim') && !this.choosing) this.#lock(actor);
    if (held.kind === 'melee' && aims) this.#angry = Math.max(this.#angry, 0.2);
    this.#raised = up || stage === 'blind' ? this.#raised + dt : 0;
    if (!this.cover.active && actor.guard) actor.guard.face = this.#busy?.kind === 'blow' ? actor.guard.face : up || (aims && held.kind === 'melee') ? actor.view?.yaw : undefined;
    this.#aimAt(actor);
    if (held.gun) this.#handleGun(actor, held, held.gun, stage === 'blind');
    else if (held.thrown) this.#handleBottle(actor, held);
    else if (this.#wants > 0 && !inside) this.#strike(actor, held);
    this.#advance(dt, actor);
  }

  /** The trigger is down: for as long as it is held if the gun goes on by itself, and otherwise since the press. */
  #trigger(gun: Gun | undefined): boolean {
    if (this.choosing) return false;
    return this.#wants > 0 || (gun?.automatic === true && this.#world.input.held('fire'));
  }

  #lower(actor: Actor): void {
    this.#up = this.#raised = this.#wants = 0;
    this.cover.drop(actor);
    if (actor.guard && !(actor.held ?? false)) actor.guard.face = undefined;
  }

  #takeCover(dt: number, actor: Actor, able: boolean): void {
    if (!able) return;
    const { input } = this.#world;
    const wish = this.#wish;
    const yaw = actor.view?.yaw ?? actor.heading;
    let [right, ahead] = [input.axis('moveX'), input.axis('moveY')];
    const size = Math.max(1, Math.hypot(right, ahead));
    [right, ahead] = [right / size, ahead / size];
    wish.x = right * Math.cos(yaw) - ahead * Math.sin(yaw);
    wish.z = -right * Math.sin(yaw) - ahead * Math.cos(yaw);
    wish.yaw = yaw;
    wish.press = input.pressed('cover');
    wish.leave = input.pressed('jump') || input.pressed('enterVehicle');
    const armed = this.#arsenal.held.kind !== 'melee';
    wish.aim = input.held('aim') && armed && !this.choosing;
    wish.fire = this.#arsenal.held.gun !== undefined && this.#trigger(this.#arsenal.held.gun);
    this.cover.step(dt, actor, wish, this.#body(actor));
  }

  /** The player's own body, which their bullets do not hit. */
  #body(actor: Actor): RigidBody | undefined {
    if (this.#own?.isValid()) return this.#own;
    // Whose capsule is it that the player stands in?
    const { x, y, z } = actor.feet;
    this.#own = undefined;
    this.#world.physics.intersectionsWithShape({ x, y: y + 1, z }, UPRIGHT, this.#fist, (collider) => {
      const body = collider.parent();
      if ((body?.userData as { entity?: EntityId } | undefined)?.entity === actor.entity) this.#own = body ?? undefined;
      return this.#own === undefined;
    }, undefined, PEOPLE);
    return this.#own;
  }
  #own: RigidBody | undefined;

  // --- Aiming ---------------------------------------------------------------------------------

  /** Finds what the crosshair is on, and the way to it from the shoulder. */
  #aimAt(actor: Actor): void {
    const { camera } = this.#world.camera;
    const body = this.#vehicle?.body ?? this.#body(actor);
    camera.getWorldDirection(this.#look);
    this.#placeShoulder(actor);
    // What is between the camera and the player is not aimed at, nor what they hide behind.
    const skip = Math.max(0, this.#from.subVectors(this.#shoulder, camera.position).dot(this.#look)) + (this.cover.stage === 'blind' ? 0.9 : 0);
    this.#from.copy(camera.position).addScaledVector(this.#look, skip);
    const seen = this.#ballistics.look(this.#from, this.#look, RANGE, body);
    const { sight } = this;
    sight.onTarget = seen?.surface === 'flesh' && this.#alive(seen.collider?.parent());
    this.#target.copy(this.#from).addScaledVector(this.#look, seen?.distance ?? RANGE);
    this.#way.subVectors(this.#target, this.#shoulder);
    const far = this.#way.length();
    if (far < 0.4) this.#way.copy(this.#look);
    else this.#way.divideScalar(far);
    const way = this.#ballistics.look(this.#shoulder, this.#way, Math.min(far, 40), body);
    sight.blocked = way !== undefined && way.distance < far - 0.6;
    const { held } = this.#arsenal;
    sight.spread = held.gun ? MathUtils.degToRad(this.#spread(held.gun, actor)) : 0;
  }

  #alive(body: RigidBody | null | undefined): boolean {
    const entity = (body?.userData as { entity?: EntityId } | undefined)?.entity;
    return entity !== undefined && (this.#world.get(entity, 'damageable')?.health ?? 1) > 0;
  }

  #placeShoulder(actor: Actor): void {
    const { feet, animator } = actor;
    const yaw = actor.view?.yaw ?? actor.heading;
    const shoulder = this.#shoulder;
    if (this.#vehicle) {
      this.#vehicle.applyBody(this.#seatBody, 1);
      shoulder.copy(this.#inCar).applyQuaternion(this.#seatBody.quaternion).add(this.#seatBody.position);
      return;
    }
    const { stage, spot, end } = this.cover;
    shoulder.copy(feet);
    if (stage === 'blind') {
      shoulder.y += spot.tall ? 1.3 : 1.42;
      if (spot.tall) shoulder.set(shoulder.x + spot.out.z * end * 0.75, shoulder.y, shoulder.z - spot.out.x * end * 0.75);
      return;
    }
    shoulder.y += animator.crouched ? SHOULDER.crouching : SHOULDER.standing;
    const side = 0.17 * (actor.view?.shoulder ?? 1);
    shoulder.x += Math.cos(yaw) * side;
    shoulder.z -= Math.sin(yaw) * side;
  }
  /** In the vehicle's space. */
  readonly #inCar = new Vector3(0.4, 1.1, -0.1);

  /** In degrees. */
  #spread({ spread }: Gun, actor: Actor): number {
    const { stage } = this.cover;
    const aimed = this.#vehicle ? 0.55 : (actor.view?.aimed ?? 0) * (this.#world.input.held('aim') ? 1 : 0);
    const { velocity, crouched } = actor.animator;
    const moving = this.#vehicle ? Math.min(2, Math.abs(this.#vehicle.speed) * 0.08) : Math.hypot(velocity.x, velocity.z) * WALKING;
    const steady = MathUtils.lerp(spread.hip, spread.aimed, aimed) * (crouched ? 0.75 : 1);
    return Math.min(spread.most + (stage === 'blind' ? BLIND : 0), steady + moving + (stage === 'blind' ? BLIND : 0) + this.#bloom);
  }

  /** Someone close to the middle of the picture gets into the middle of it. */
  #lock(actor: Actor): void {
    const { view } = actor;
    const { camera } = this.#world.camera;
    if (!view) return;
    camera.getWorldDirection(this.#look);
    this.#from.copy(camera.position).addScaledVector(this.#look, 2.2);
    if (!castShape(this.#world.physics, this.#ball, this.#from, UPRIGHT, this.#look, LOCK.far, PEOPLE, this.#hit, this.#body(actor))) return;
    const { collider } = this.#hit;
    if (!collider || !this.#alive(collider.parent())) return;
    // The chest.
    this.#target.copy(collider.translation());
    this.#target.y += 0.22;
    const to = this.#push.subVectors(this.#target, camera.position);
    const far = to.length();
    const seen = this.#ballistics.look(camera.position, to.divideScalar(far), far + 0.5, this.#body(actor));
    if (seen?.collider !== collider) return;
    this.#pull.to.copy(this.#target);
    this.#pull.left = PULL;
  }
  /** Where the one who was found is, and the seconds left to turn to them. */
  readonly #pull = { to: new Vector3(), left: 0 };

  // --- Guns -----------------------------------------------------------------------------------

  #handleGun(actor: Actor, held: WeaponDef, gun: Gun, blind: boolean): void {
    const { input } = this.#world;
    if (input.pressed('reload')) this.#reload(actor, gun);
    if (!this.#trigger(gun) || this.#busy || this.#raised < RAISE || this.#cooldown > 0) return;
    if (this.cover.active && !blind && !this.cover.out) return;
    this.#wants = 0;
    if (this.#arsenal.loaded === 0) {
      if (this.#arsenal.canReload) this.#reload(actor, gun);
      else if (!this.#empty) sounds.play('gun-cock', { at: this.#shoulder, rate: 1.6, volume: 0.6 });
      this.#empty = true;
      return;
    }
    this.#empty = false;
    this.#arsenal.spend();
    // What is left over from the last step counts, so that the rate is right.
    this.#cooldown += 60 / gun.perMinute;
    this.#findMuzzle();
    this.#guns.shoot({
      shooter: this.#world.player, weapon: held.id, origin: this.#shoulder, direction: this.#way, muzzle: this.#muzzle,
      spread: this.sight.spread, body: this.#vehicle?.body ?? this.#body(actor),
    });
    this.#recoil(actor, gun);
    if (this.#arsenal.loaded === 0 && this.#arsenal.canReload && !gun.automatic) this.#wants = 0;
  }

  #findMuzzle(): void {
    const model = this.#shown;
    if (!model) {
      this.#muzzle.copy(this.#shoulder).addScaledVector(this.#way, 0.5);
      return;
    }
    model.object.updateWorldMatrix(true, false);
    this.#muzzle.copy(model.muzzle).applyMatrix4(model.object.matrixWorld);
  }

  #recoil(actor: Actor, gun: Gun): void {
    const { kick, spread } = gun;
    this.#bloom = Math.min(spread.most, this.#bloom + spread.shot);
    const aside = (this.#random() * 2 - 1) * kick.side;
    actor.view?.kick(MathUtils.degToRad(kick.up * (0.85 + this.#random() * 0.3)), MathUtils.degToRad(aside));
    this.#world.camera.shake(kick.shake, 0.12);
    this.#shown?.kick(kick.back);
    if (!this.#vehicle && !this.cover.active) actor.animator.play(gun.hold === 'rifle' ? 'rifle-fire' : 'pistol-fire', { over: 'added', strength: Math.min(1, 0.35 + kick.back * 8), rate: 1.6 });
    // Someone has to pump the shotgun first.
    if (gun.case === 'shell') this.#pump = PUMP;
    else this.#eject(actor, gun);
  }

  /** The empty case flies out. */
  #eject(actor: Actor, gun: Gun): void {
    const model = this.#shown;
    if (!model) return;
    this.#from.copy(model.port).applyMatrix4(model.object.matrixWorld);
    // To the right of the gun, and up.
    this.#push.set(1.5 + this.#random(), 1.5 + this.#random() * 0.8, 0.4 + this.#random() * 0.5).applyQuaternion(model.object.getWorldQuaternion(this.#turn)).add(actor.animator.velocity);
    this.#effects.cases.throw(gun.case, this.#from, this.#push, 14 + this.#random() * 16);
  }

  #reload(actor: Actor, gun: Gun): void {
    if (this.#busy || !this.#arsenal.canReload) return;
    const { clip: name, seconds } = gun.reload;
    const clip = actor.clip(name);
    const rate = clip.last / clip.rate / seconds;
    this.#busy = { kind: 'reload', time: 0, at: (clip.mark('magazineIn') / clip.last) * seconds, end: (clip.mark('ready') / clip.last) * seconds, done: false };
    this.#out = (clip.mark('magazineOut') / clip.last) * seconds;
    if (!this.#vehicle) actor.animator.play(name, { over: 'upper', rate, to: clip.mark('ready'), blend: 0.15 });
  }
  #out = 0;

  // --- Fists, bat and knife -------------------------------------------------------------------

  #strike(actor: Actor, held: WeaponDef): void {
    const { melee } = held;
    if (!melee || this.#busy) return;
    this.#wants = 0;
    this.#combo = this.#sinceBlow < 1 ? this.#combo + 1 : 0;
    const blow = melee.blows[this.#combo % melee.blows.length];
    if (!blow) return;
    this.#angry = STAY_ANGRY;
    const { guard, view } = actor;
    const towards = this.#opponent(actor);
    const yaw = towards ?? (this.#world.input.held('aim') ? view?.yaw : undefined) ?? actor.heading;
    if (guard) guard.face = yaw;
    const clip = actor.clip(blow.clip);
    const moving = Math.hypot(actor.animator.velocity.x, actor.animator.velocity.z) > 0.6;
    const seconds = clip.last / clip.rate / blow.rate;
    this.#busy = { kind: 'blow', time: 0, at: clip.mark('hit') / clip.rate / blow.rate, end: Math.min(seconds, clip.mark('hit') / clip.rate / blow.rate + 0.2), done: false, blow };
    actor.animator.play(blow.clip, { over: moving && blow.clip !== 'kick' ? 'upper' : 'body', rate: blow.rate, blend: 0.1 });
    this.#steps = towards !== undefined && (!moving || blow.clip === 'kick');
    if (this.#steps) this.#stepUp(actor, blow);
  }

  /** To arm's length from them: closer if they are far, and back if there is no room to swing. */
  #stepUp(actor: Actor, { room = ROOM }: Blow): void {
    const [x, z] = [this.#foe.x - actor.feet.x, this.#foe.z - actor.feet.z];
    const gap = Math.hypot(x, z);
    const pace = gap < 0.01 ? 0 : MathUtils.clamp((gap - room) * 3, -0.8, 0.8) / gap;
    this.#step.x = x * pace;
    this.#step.z = z * pace;
    actor.walk(this.#step);
  }
  /** Whether the blow comes with a step, and where the other one stands. */
  #steps = false;
  readonly #foe = { x: 0, z: 0 };
  readonly #step = { x: 0, z: 0 };

  /** The way to whoever is close and about where the player faces, in radians to the left of north. */
  #opponent(actor: Actor): number | undefined {
    const { feet, heading } = actor;
    let best = Infinity;
    let found: number | undefined;
    this.#world.physics.intersectionsWithShape(this.#from.copy(feet).addScaledVector(UP, 1), UPRIGHT, this.#around, (collider) => {
      const body = collider.parent();
      if (!body || body === this.#body(actor) || !this.#alive(body)) return true;
      const at = body.numColliders() > 0 ? collider.translation() : body.translation();
      const [x, z] = [at.x - feet.x, at.z - feet.z];
      const yaw = Math.atan2(-x, -z);
      const cost = Math.hypot(x, z) + Math.abs(turnBetween(heading, yaw)) * 1.1;
      if (cost < best && Math.abs(turnBetween(heading, yaw)) < 2) [best, found, this.#foe.x, this.#foe.z] = [cost, yaw, at.x, at.z];
      return true;
    }, undefined, PEOPLE);
    return found;
  }
  readonly #around = new RAPIER.Cylinder(0.9, LOCK.near);

  #land(actor: Actor, blow: Blow): void {
    const { held } = this.#arsenal;
    const { feet, heading, entity } = actor;
    const reach = held.melee?.reach ?? 1;
    const way = this.#push.set(-Math.sin(heading), 0, -Math.cos(heading));
    const from = this.#from.copy(feet).addScaledVector(UP, blow.clip === 'kick' ? 0.95 : 1.3);
    if (!castShape(this.#world.physics, this.#fist, from, UPRIGHT, way, reach, STRIKES, this.#hit, this.#body(actor))) return;
    const { collider, point, normal } = this.#hit;
    if (!collider) return;
    // Already touching: then there is no place where they met.
    if (this.#hit.distance < 1e-3) {
      point.copy(from).addScaledVector(way, 0.3);
      normal.copy(way).negate();
    }
    const person = inLayer(collider, 'characters');
    const surface = surfaceOf(collider, normal);
    const hurt = this.#ballistics.harm.apply(collider, blow.damage, 'melee', entity, point, way, blow.push, person ? (blow.clip === 'kick' ? 'torso' : 'head') : undefined);
    const heavy = blow.push > 200;
    if (surface === 'metal') sounds.play('hit-metal', { at: point, rate: heavy ? 0.6 : 0.8, volume: heavy ? 1.4 : 0.8 });
    else sounds.play('punch', { at: point, rate: heavy ? 0.8 : person ? 1 : 0.9, volume: person ? 1 : 0.5 });
    this.#effects.impact({ point, normal, surface, collider: null, distance: 0, hurt, killed: true, part: undefined }, way, person ? 0.6 : 0.35);
    this.#world.camera.shake(heavy ? 0.3 : 0.16, 0.14);
    if (hurt && person) this.#guns.onHurt?.(this.#ballistics.harm.killed, false);
  }

  // --- Petrol bombs ---------------------------------------------------------------------------

  #handleBottle(actor: Actor, held: WeaponDef): void {
    if (this.#wants <= 0 || this.#busy || !held.thrown || this.cover.stage === 'lean') return;
    this.#wants = 0;
    this.#up = STAY_UP;
    const clip = actor.clip('throw');
    const rate = 1.5;
    this.#busy = { kind: 'throw', time: 0, at: clip.mark('release') / clip.rate / rate, end: clip.last / clip.rate / rate - 0.15, done: false };
    actor.animator.play('throw', { over: 'upper', rate, blend: 0.12 });
  }

  #release(): void {
    const { thrown } = this.#arsenal.held;
    if (!thrown) return;
    this.#findMuzzle();
    const { velocity } = actors.of(this.#world.player)?.animator ?? {};
    // To where the crosshair is, and a little higher.
    const speed = this.#speed.copy(this.#way);
    const pitch = Math.asin(MathUtils.clamp(speed.y, -1, 1)) + LOFT;
    const yaw = Math.atan2(-speed.x, -speed.z);
    speed.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(thrown.speed);
    if (velocity) speed.add(velocity);
    // From the shoulder, so never from the other side of a wall.
    const picture = this.#shown?.object.clone();
    picture?.rotation.set(0, 0, 0);
    this.#fires.throw(thrown, this.#world.player, this.#from.copy(this.#shoulder).addScaledVector(UP, 0.25), speed, picture);
    this.#arsenal.spend();
  }

  // --- In a car -------------------------------------------------------------------------------

  #drive(dt: number, actor: Actor, vehicle: Vehicle, held: WeaponDef): void {
    const { input } = this.#world;
    const { gun } = held;
    const wants = gun?.driveBy === true && !this.choosing && (input.held('aim') || this.#up > 0 || this.#trigger(gun));
    let side: 0 | 1 | -1 = 0;
    if (wants) {
      this.#world.camera.camera.getWorldDirection(this.#look);
      vehicle.applyBody(this.#seatBody, 1);
      this.#push.copy(this.#look).applyQuaternion(this.#turn.copy(this.#seatBody.quaternion).invert());
      const angle = Math.atan2(this.#push.x, -this.#push.z);
      if (Math.abs(angle) > WINDOW.least && Math.abs(angle) < WINDOW.most) side = angle > 0 ? 1 : -1;
    }
    if (side !== 0 && side !== this.#window && !vehicles.breakWindow(vehicle, side, this.#frame)) side = 0;
    this.#window = side;
    this.#raised = side === 0 ? 0 : this.#raised + dt;
    if (side !== 0) {
      const own = this.#seat % 2 === 0 ? 1 : -1;
      // Out of their own window, or across the car.
      if (own === side) this.#inCar.set(this.#frame.x + 0.16 * side, this.#frame.y + 0.04, this.#frame.z + 0.05);
      else this.#inCar.set(-this.#frame.x * 0.12, this.#frame.y - 0.02, this.#frame.z - 0.12);
    }
    this.#aimAt(actor);
    if (gun && side !== 0) {
      if (this.#trigger(gun)) this.#up = STAY_UP;
      this.#handleGun(actor, held, gun, false);
    } else if (gun && input.pressed('reload')) this.#reload(actor, gun);
    this.#advance(dt, actor);
  }
  readonly #frame = new Vector3();

  // --- What takes time ------------------------------------------------------------------------

  #advance(dt: number, actor: Actor): void {
    const { gun } = this.#arsenal.held;
    if (this.#pump > 0 && (this.#pump -= dt) <= 0) {
      this.#pump = 0;
      if (gun) {
        sounds.play('gun-cock', { at: this.#shoulder, rate: 0.75, volume: 1.5 });
        this.#shown?.kick(0.03);
        this.#eject(actor, gun);
      }
    }
    const busy = this.#busy;
    if (!busy) return;
    const before = busy.time;
    busy.time += dt;
    const model = this.#shown;
    if (busy.kind === 'reload') {
      if (before < this.#out && busy.time >= this.#out) sounds.play('gun-cock', { at: this.#shoulder, rate: 0.85, volume: 0.8 });
      if (model?.magazine) model.magazine.visible = busy.time < this.#out || busy.time > busy.at - 0.06;
    }
    if (busy.blow && this.#steps) this.#stepUp(actor, busy.blow);
    const whoosh = busy.at - WHOOSH;
    if (busy.blow && before <= whoosh && busy.time > whoosh) sounds.play('swing', { at: this.#shoulder.copy(actor.feet).addScaledVector(UP, 1.3), rate: 1.5 - busy.blow.push / 420, volume: 0.6 + busy.blow.push / 400 });
    if (!busy.done && busy.time >= busy.at) {
      busy.done = true;
      if (busy.kind === 'reload') {
        this.#arsenal.reload();
        sounds.play('gun-load', { at: this.#shoulder, rate: gun?.hold === 'rifle' ? 0.85 : 1.05 });
      } else if (busy.kind === 'blow' && busy.blow) this.#land(actor, busy.blow);
      else if (busy.kind === 'throw') this.#release();
    }
    if (busy.time < busy.end) return;
    this.#busy = undefined;
    if (busy.kind !== 'blow') return;
    this.#sinceBlow = 0;
    this.#steps = false;
    actor.walk(undefined);
    if (actor.guard) actor.guard.face = undefined;
  }

  // --- Each frame -----------------------------------------------------------------------------

  update(dt: number): void {
    const actor = actors.of(this.#world.player);
    if (!actor) return;
    const { held } = this.#arsenal;
    const { animator, view } = actor;
    const seated = this.#vehicle !== undefined;
    const absent = (actor.held ?? false) && !seated;
    const swims = animator.mode === 'swim' || animator.mode === 'ladder' || animator.mode === 'seat' ? !seated : false;
    const hidden = absent || swims || (seated && this.#window === 0);
    this.#show(actor, hidden ? undefined : held);
    this.#shown?.update(dt);

    const { stage } = this.cover;
    const up = this.#raised > 0 && !hidden && held.gun !== undefined && !seated && stage !== 'blind';
    const { gun } = held;
    animator.stance = hidden || seated ? 'none' : gun ? gun.hold : held.id === 'fists' && (this.#angry > 0 || this.#busy?.kind === 'blow') ? 'fists' : 'none';
    animator.grasps = !hidden && !gun && held.id !== 'fists' && this.#shown?.object.visible === true;
    animator.support = gun?.hold === 'rifle' ? this.#shown?.support : undefined;
    animator.aim.active = up;
    if (up) {
      // As the crosshair moves between two steps.
      animator.aim.yaw = turnBetween(actor.heading, Math.atan2(-this.#way.x, -this.#way.z));
      animator.aim.pitch = Math.asin(MathUtils.clamp(this.#way.y, -1, 1));
    }
    if (stage === 'blind' || (seated && this.#window !== 0)) this.#holdOut(actor);
    else if (this.#holdsOut) {
      this.#holdsOut = false;
      if (!seated) animator.hands[1] = undefined;
    }

    if (view && !seated) {
      const { input } = this.#world;
      view.steady = this.choosing;
      const aims = input.held('aim') && !this.choosing && !hidden;
      view.aims = aims ? (gun?.zoom ?? (held.thrown ? 6 : 2)) : undefined;
      view.shoulder = this.#shoulderSide(view.yaw);
      view.lift = this.cover.active && !this.cover.spot.tall && stage !== 'peek' && stage !== 'run' ? OVER : 0;
      this.#pullTo(view, dt);
    } else if (view) view.aims = undefined;
    this.sight.shown = !hidden && !this.choosing && held.kind !== 'melee' && (seated ? this.#window !== 0 : this.#raised > 0 || stage === 'blind' || this.#world.input.held('aim'));
  }

  #pullTo(view: NonNullable<Actor['view']>, dt: number): void {
    const pull = this.#pull;
    if (pull.left <= 0 || dt <= 0) return;
    // The camera moves in meanwhile, so the way there changes.
    const share = Math.min(1, dt / pull.left);
    pull.left -= dt;
    const to = this.#push.subVectors(pull.to, this.#world.camera.camera.position).normalize();
    view.look(view.yaw + turnBetween(view.yaw, Math.atan2(-to.x, -to.z)) * share, view.pitch + (Math.asin(to.y) - view.pitch) * share);
  }

  /** The camera looks past the end of the cover that the player leans at. */
  #shoulderSide(yaw: number): number {
    const { active, end, spot, over } = this.cover;
    if (!active || end === 0 || over) return 1;
    const side = (spot.out.z * Math.cos(yaw) + spot.out.x * Math.sin(yaw)) * end;
    return side < -0.2 ? -1 : 1;
  }

  /** The weapon in one hand, out of the window or over the cover. */
  #holdOut(actor: Actor): void {
    this.#placeShoulder(actor);
    const hand = this.#hand;
    hand.position.copy(this.#shoulder).addScaledVector(this.#way, this.#vehicle ? 0.12 : 0.2);
    hand.fist.along.copy(this.#way);
    hand.fist.thumb.copy(UP).addScaledVector(this.#way, -this.#way.y).normalize();
    actor.animator.hands[1] = hand;
    this.#holdsOut = true;
  }
  #holdsOut = false;

  #show(actor: Actor, held: WeaponDef | undefined): void {
    const bottleGone = held?.thrown !== undefined && this.#busy?.kind === 'throw' && this.#busy.done;
    const id = held && !bottleGone ? held.id : '';
    if (id === this.#shownId) return;
    this.#shown?.object.removeFromParent();
    this.#shownId = id;
    this.#shown = held && id !== '' ? modelOf(held.id) : undefined;
    if (!this.#shown || !held) return;
    if (this.#shown.magazine) this.#shown.magazine.visible = true;
    actor.animator.grip(held.gun?.hold ?? 'palm').add(this.#shown.object);
  }

  /** Something else is in the hands now. */
  changed(actor = actors.of(this.#world.player)): void {
    // A bottle that has left the hand: the arm may finish.
    if (this.#busy && !(this.#busy.kind === 'throw' && this.#busy.done) && actor) {
      actor.animator.stop('layer');
      if (this.#busy.kind === 'blow') {
        actor.walk(undefined);
        if (actor.guard) actor.guard.face = undefined;
      }
    }
    this.#busy = undefined;
    this.#cooldown = 0.25;
    this.#raised = this.#up = this.#bloom = 0;
    this.#empty = false;
    this.#pump = 0;
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    const actor = actors.of(this.#world.player);
    if (actor) this.cover.drop(actor);
    this.#shown?.object.removeFromParent();
  }
}
