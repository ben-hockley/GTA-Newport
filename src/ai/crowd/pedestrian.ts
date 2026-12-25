/**
 * One person on foot. `step` runs in every fixed step and moves them; `think` runs after every second one, when the
 * crowd has worked out how they get round each other, and decides what they do.
 */
import type { CrowdAgent } from 'recast-navigation';
import { Vector3 } from 'three/webgpu';
import type { Landing } from '../../engine/actors.ts';
import { barks } from '../../engine/barks.ts';
import type { DamageHit, EntityId, Vec3 } from '../../engine/contracts.ts';
import type { Person, PersonClip } from '../../engine/people.ts';
import { witnesses } from '../../engine/witnesses.ts';
import type { Danger, Watcher } from '../perception/perception.ts';
import type { Car } from './cars.ts';
import { RADIUS, type WayName } from './navigation.ts';
import { between, type Random, seeded } from './random.ts';
import type { Joint, Waypoint } from './router.ts';
import { natter } from './small-talk.ts';
import type { SpotKind } from './streets.ts';
import type { Goal, Town } from './town.ts';

export type Mode =
  /** On the way somewhere. */
  | 'walk'
  /** At the kerb. */
  | 'wait'
  /** Getting into place, being there, and getting up again. */
  | 'settle' | 'busy' | 'rise'
  /** Through a door. */
  | 'enter' | 'exit'
  | 'follow'
  | 'flee' | 'cower' | 'watch' | 'call' | 'surrender' | 'fight'
  /** After someone who should not be there: guards do it. */
  | 'challenge'
  /** Out of the way of a vehicle. */
  | 'evade'
  /** A clip moves them: a fall, or getting up. */
  | 'clip'
  | 'dead'
  /** Someone else moves them. */
  | 'held';

const CALM: ReadonlySet<Mode> = new Set(['walk', 'wait', 'settle', 'busy', 'rise', 'follow', 'watch', 'call', 'challenge']);
/** Seconds between two thoughts. */
export const BEAT = 1 / 30;
/** Metres within which people avoid each other and what is in the way. Further away they keep to their line. */
const NEAR = { in: 58, out: 68 } as const;
/** Metres that people keep from the player: more than the width of both. */
const ELBOWS = 0.66;
/** Metres from the kerb at which people stop behind others who wait. */
const QUEUE = 4.5;
/** Metres from a seat to the ground in front of it, where there is room to walk. */
const LEGROOM = 0.75;
/** Metres within which their feet touch the real ground. */
const CLOSE = 40;
/** Metres from a trespasser at which a guard stops, and how fast they walk up to them. */
const CHALLENGE = { stop: 3.2, pace: 1.9 } as const;
/** How fast they turn, in radians a second. */
const TURN = { calm: 5, scared: 10 } as const;
/** Metres from a danger at which people think that they are safe. */
const SAFE = 60;
const TAU = Math.PI * 2;

/** What people do at each place: some of these, one after the other. */
const DOINGS: Readonly<Partial<Record<SpotKind, readonly (PersonClip | undefined)[]>>> = {
  chat: ['talk', 'laugh', 'talk', undefined, 'argue', undefined],
  smoke: ['smoke'],
  phone: ['phone-talk', 'phone-text'],
  lean: ['fold-arms'],
  shelter: ['fold-arms', undefined, 'phone-text', 'idle-bored'],
  'window-shop': [undefined, 'fold-arms', undefined, 'point'],
  busk: ['talk', 'cheer', 'wave'],
  'bus-stop': [undefined, 'phone-text', 'idle-bored', 'fold-arms'],
};
/** Seconds that people stay. */
const STAY: Readonly<Partial<Record<SpotKind, readonly [number, number]>>> = {
  sit: [40, 150], chat: [30, 110], 'window-shop': [7, 22], busk: [200, 400], 'bus-stop': [40, 160], shelter: [40, 200],
};

interface Grudge {
  readonly type: DamageHit['type'];
  readonly danger: Readonly<Danger>;
}

const step = new Vector3();
const feet = new Vector3();
const root = { x: 0, z: 0, turn: 0 };
const push = { x: 0, z: 0 };

export class Pedestrian implements Watcher {
  readonly person: Person;
  readonly town: Town;
  readonly random: Random;
  readonly position = new Vector3();
  heading = 0;
  mode: Mode = 'walk';
  /** Whether they may be taken away: nothing more will happen to them. */
  done = false;
  readonly pace: number;
  /** From 0 to 1. */
  readonly courage: number;
  readonly nosy: boolean;
  readonly helpful: boolean;
  readonly umbrella: boolean;
  /** Places between which they walk up and down, instead of going about their own business. */
  beat: readonly (readonly [x: number, z: number])[] | undefined;
  #leg = 0;
  /** What they hold: `carried.ts` draws it. */
  holds: 'phone' | undefined;
  readonly #lane: number;
  #agent: CrowdAgent | undefined;
  #filter: WayName = 'calm';
  readonly #from = new Vector3();
  readonly #to = new Vector3();
  #second = false;
  readonly #velocity = new Vector3();
  #speed = 0;
  readonly #way: Waypoint[] = [];
  #next = 0;
  /** The waypoint that the agent was sent to. */
  #sent = -1;
  #goal: Goal | undefined;
  /** The crossing that they are on, or -1. */
  #crossing = -1;
  #timer = 0;
  #still = 0;
  #face: number | undefined;
  #alarm: { danger: Readonly<Danger>; at: number } | undefined;
  /** What they are afraid of, or look at. */
  #danger: Readonly<Danger> | undefined;
  #report: Readonly<Danger> | undefined;
  #leader: Pedestrian | undefined;
  #side = 1;
  readonly #refuge = new Vector3();
  #opponent: EntityId | undefined;
  #blow = 0;
  /** Who hurt them, while they could do nothing about it. */
  #grudge: Grudge | undefined;
  /** For `clip`. */
  #playing: { name: PersonClip; frame: number; rate: number; then: () => void } | undefined;
  readonly #thrown = new Vector3();
  #doing: PersonClip | undefined;
  /** Whether an arm holds up an umbrella. */
  #open = false;
  /** Metres from the navigation mesh, which is only roughly right, up to the ground under their feet: now, and soon. */
  #lift = 0;
  #ground = 0;
  #beats: number;
  /** Seconds until they mind being bumped into again. */
  #sore = 0;
  readonly #unwatch: () => void;

  constructor(town: Town, person: Person, seed: number) {
    this.town = town;
    this.person = person;
    const random = (this.random = seeded(seed));
    this.pace = person.role === 'pensioner' ? between(random, 0.8, 1.1) : between(random, 1.15, 1.65);
    this.courage = random();
    this.nosy = random() < 0.4;
    this.helpful = random() < 0.45;
    this.umbrella = random() < 0.55;
    this.#beats = seed;
    // People keep to the left, more or less.
    this.#lane = between(random, -0.35, 1);
    person.onRelease = (landing) => { this.#released(landing); };
    this.#unwatch = town.perception.watch(this);
  }

  get entity(): EntityId {
    return this.person.entity;
  }

  /** `src/gameplay/health/` looks after it. */
  get health(): number {
    return this.town.world.get(this.entity, 'damageable')?.health ?? 100;
  }

  get awake(): boolean {
    return this.mode !== 'dead' && this.mode !== 'clip' && this.mode !== 'held' && this.mode !== 'enter' && this.mode !== 'exit';
  }

  /** Whether nothing frightens them. */
  get calm(): boolean {
    return CALM.has(this.mode);
  }

  /** Whether they are under an umbrella. */
  get sheltered(): boolean {
    return this.umbrella && this.town.raining && (this.mode === 'walk' || this.mode === 'wait' || this.mode === 'follow' || (this.mode === 'busy' && this.kind !== 'shelter' && this.kind !== 'sit'));
  }

  /** Whether nothing keeps them from a word with someone. */
  get idle(): boolean {
    return this.mode === 'walk' || this.mode === 'wait' || this.mode === 'busy' || this.mode === 'follow';
  }

  get speed(): number {
    return this.#speed;
  }

  get kind(): SpotKind | undefined {
    return this.mode === 'busy' ? this.#goal?.spot.kind : undefined;
  }

  /** The crossing that they are on, or -1. */
  get crossing(): number {
    return this.#crossing;
  }

  // --- Coming and going --------------------------------------------------------------------------

  /** Puts them on a pavement, already on their way. */
  start(joint: Joint, node?: number): boolean {
    const goal = node === undefined ? this.town.choose(vector(joint.at), this.random) : undefined;
    if (!this.#plan(joint, goal, node)) return false;
    const first = this.#way[0];
    const last = this.#way.at(-1);
    if (!first || !last) return false;
    // On their own line already, not in the middle.
    const [dx, dz] = [first.x - joint.at[0], first.z - joint.at[2]];
    const far = Math.hypot(dx, dz) || 1;
    const width = Math.max(0, (this.town.streets.paths[joint.path]?.width ?? 1) / 2 - 0.45) * this.#lane;
    this.#put(joint.at[0] + (dz / far) * width, joint.at[1], joint.at[2] - (dx / far) * width, Math.atan2(-dx, -dz));
    this.#speed = this.pace;
    return true;
  }

  /** Puts them somewhere where they have been for a while. */
  startAt(goal: Goal): void {
    this.#goal = goal;
    this.#put(goal.x, goal.y, goal.z, goal.heading);
    this.#begin(true);
    this.#timer *= this.random();
  }

  /** Lets them come out of a door. */
  startFrom(goal: Goal): void {
    this.#goal = goal;
    const [ax, az] = [-Math.sin(goal.heading), -Math.cos(goal.heading)];
    this.#put(goal.x - ax * 1.1, goal.y, goal.z - az * 1.1, goal.heading);
    this.mode = 'exit';
    this.#timer = 1.7 / this.pace;
  }

  /** Walks along with someone. */
  startWith(leader: Pedestrian, side: number): void {
    this.#leader = leader;
    this.#side = side;
    const { position, heading } = leader;
    this.#put(position.x - Math.cos(heading) * side * 0.75, position.y, position.z + Math.sin(heading) * side * 0.75, heading);
    this.mode = 'follow';
    this.#speed = leader.speed;
  }

  /** Runs from the start: someone who was pulled out of a car. */
  startScared(from: Readonly<Vec3>, source: EntityId | null): void {
    this.#put(this.person.position.x, this.person.position.y, this.person.position.z, this.person.heading);
    this.#flee({ kind: 'fight', position: new Vector3().copy(from), loud: 10, source, victim: this.entity, crime: 'vehicleTheft', at: this.town.perception.seconds });
  }

  #put(x: number, y: number, z: number, heading: number): void {
    this.position.set(x, y, z);
    this.#from.copy(this.position);
    this.#to.copy(this.position);
    this.heading = heading;
    this.person.place(this.position, heading);
  }

  dispose(): void {
    this.#unwatch();
    this.#dropAgent();
    this.#leaveCrossing();
    this.#leaveGoal();
    this.person.dispose();
  }

  #leaveGoal(): void {
    if (this.#goal) this.town.leave(this.#goal);
    // Whoever jumps up from a bench must not end up behind it.
    if (this.#goal?.spot.kind === 'sit' && this.mode === 'busy') this.#inFront(this.#goal, this.position);
    this.#goal = undefined;
  }

  #inFront({ x, z, heading }: Readonly<Goal>, out: { x: number; z: number }): void {
    out.x = x - Math.sin(heading) * LEGROOM;
    out.z = z - Math.cos(heading) * LEGROOM;
  }

  #leaveCrossing(): void {
    if (this.#crossing >= 0) this.town.exit(this.#crossing);
    this.#crossing = -1;
  }

  #dropAgent(): void {
    if (this.#agent) this.town.navigation.remove(this.#agent);
    this.#agent = undefined;
    this.#sent = -1;
  }

  // --- Moving ------------------------------------------------------------------------------------

  /** In every fixed step. */
  step(dt: number): void {
    const { person, position } = this;
    if (person.held) {
      if (this.mode !== 'held' && this.mode !== 'dead') this.#hold();
      position.copy(person.position);
      return;
    }
    const wasX = position.x;
    const wasZ = position.z;
    if (person.led) this.#led(dt);
    else if (this.mode === 'clip') this.#clip(dt);
    else if (this.mode === 'evade' || this.mode === 'enter' || this.mode === 'exit' || this.mode === 'settle' || this.mode === 'rise') this.#glide(dt);
    else if (this.#agent) {
      // Halfway in the first step after a thought, and all the way in the second.
      position.lerpVectors(this.#from, this.#to, this.#second ? 1 : 0.5);
      this.#second = true;
    } else if (this.mode === 'walk' || this.mode === 'follow') this.#stroll(dt);

    const vx = (position.x - wasX) / dt;
    const vz = (position.z - wasZ) / dt;
    const share = Math.min(1, dt * 10);
    this.#velocity.x += (vx - this.#velocity.x) * share;
    this.#velocity.z += (vz - this.#velocity.z) * share;
    this.#speed = Math.sqrt(this.#velocity.x ** 2 + this.#velocity.z ** 2);
    if (this.mode !== 'clip' && this.mode !== 'dead') {
      const wanted = this.#speed > 0.35 && this.mode !== 'settle' && this.mode !== 'fight' ? Math.atan2(-this.#velocity.x, -this.#velocity.z) : this.#face;
      if (wanted !== undefined) this.#turn(wanted, dt);
    }
    person.ready = this.mode === 'walk' || this.mode === 'wait' || this.mode === 'busy' || this.mode === 'follow' || this.mode === 'flee' || this.mode === 'watch';
    this.#lift += (this.#ground - this.#lift) * share;
    person.move(feet.copy(position).setY(position.y + this.#lift), this.heading, this.mode === 'clip' ? zero : this.#velocity);
  }

  #turn(wanted: number, dt: number): void {
    let left = (wanted - this.heading) % TAU;
    if (left > Math.PI) left -= TAU;
    if (left < -Math.PI) left += TAU;
    const most = (this.calm ? TURN.calm : TURN.scared) * dt;
    this.heading = (this.heading + Math.min(most, Math.max(-most, left))) % TAU;
  }

  /** Far from everyone: along the way in a straight line. */
  #stroll(dt: number): void {
    const to = this.#way[this.#next];
    if (!to) return;
    step.set(to.x - this.position.x, to.y - this.position.y, to.z - this.position.z);
    const far = Math.hypot(step.x, step.z);
    if (far > 1e-3) this.position.addScaledVector(step, Math.min(1, (this.pace * dt) / far));
  }

  /** A metre or two in a straight line, whatever is there. */
  #glide(dt: number): void {
    const { position } = this;
    if (this.mode === 'evade') {
      step.copy(position).addScaledVector(this.#thrown, dt);
      this.town.navigation.slide(position, step);
    } else if (this.mode === 'enter' || this.mode === 'exit') {
      const way = this.mode === 'enter' ? 1 : -1;
      const heading = (this.#goal?.heading ?? 0) + (way > 0 ? Math.PI : 0);
      position.x -= Math.sin(heading) * this.pace * 0.8 * dt;
      position.z -= Math.cos(heading) * this.pace * 0.8 * dt;
      this.#face = heading;
    } else if (this.#goal) {
      const { x, z, heading } = this.#goal;
      if (this.mode === 'settle') {
        const share = Math.min(1, dt * 5);
        position.x += (x - position.x) * share;
        position.z += (z - position.z) * share;
      } else if (this.#timer < LEGROOM / this.pace) {
        // On their feet, and a step away from the bench.
        position.x -= Math.sin(heading) * this.pace * dt;
        position.z -= Math.cos(heading) * this.pace * dt;
      }
    }
  }

  /** Someone such as the car that they get into asks them to come. */
  #led(dt: number): void {
    const { led } = this.person;
    if (!led) return;
    this.#dropAgent();
    step.set(this.position.x + led.x * (led.run ? 4 : 1.5) * dt, this.position.y, this.position.z + led.z * (led.run ? 4 : 1.5) * dt);
    this.town.navigation.slide(this.position, step);
  }

  #clip(dt: number): void {
    const playing = this.#playing;
    if (!playing) return;
    const clip = this.person.clip(playing.name);
    const before = playing.frame;
    playing.frame = Math.min(clip.last, before + clip.rate * playing.rate * dt);
    clip.root(before, root);
    const [x0, z0, turn0] = [root.x, root.z, root.turn];
    clip.root(playing.frame, root);
    // How far the clip goes in this step, seen from where it is now.
    const base = this.heading - turn0;
    const [dx, dz] = [root.x - x0, root.z - z0];
    step.set(this.position.x + dx * Math.cos(base) + dz * Math.sin(base) + this.#thrown.x * dt, this.position.y, this.position.z - dx * Math.sin(base) + dz * Math.cos(base) + this.#thrown.z * dt);
    this.#thrown.multiplyScalar(Math.max(0, 1 - 3.2 * dt));
    this.town.navigation.slide(this.position, step);
    this.heading = base + root.turn;
    if (playing.frame >= clip.last) {
      this.#playing = undefined;
      playing.then();
    }
  }

  // --- Thinking ----------------------------------------------------------------------------------

  /** After every step of the crowd. `middle` is where people are watched from. */
  think(middle: Readonly<Vec3>): void {
    if (this.person.held || this.person.led) return;
    const { position } = this;
    this.#sore = Math.max(0, this.#sore - BEAT);
    if (this.#hello > 0 && (this.#hello -= BEAT) <= 0) {
      if (this.person.animator.lookAt === this.town.player) this.person.animator.lookAt = undefined;
      if (this.#doing === 'wave') this.#undo();
    }
    if (this.#alarm && this.town.perception.seconds >= this.#alarm.at) {
      const { danger } = this.#alarm;
      this.#alarm = undefined;
      this.#react(danger);
    }
    const far = Math.hypot(position.x - middle.x, position.z - middle.z);
    // Those who are afraid do not keep to pavements, so they always need the crowd.
    const near = far < (this.#agent ? NEAR.out : NEAR.in) || this.mode === 'flee' || this.mode === 'fight';
    this.person.solid = near && this.mode !== 'dead' && this.mode !== 'enter' && this.mode !== 'exit';
    this.#carry(near);
    // Only where the camera could tell.
    if (far < CLOSE && ++this.#beats % 5 === 0) this.#ground = this.#feel();
    if (this.#open !== this.sheltered) this.#raise(!this.#open);
    if (near && !this.#vehicles()) return;
    this.#timer -= BEAT;
    switch (this.mode) {
      case 'walk': this.#walk(); break;
      case 'wait': this.#wait(); break;
      case 'follow': this.#follow(); break;
      case 'settle': if (this.#timer <= 0) this.#begin(false); break;
      case 'busy': this.#busy(); break;
      case 'rise': if (this.#timer <= 0) this.go(); break;
      case 'enter': if (this.#timer <= 0) this.done = true; break;
      case 'exit':
        if (this.#timer <= 0) {
          this.#face = undefined;
          this.go();
        }
        break;
      case 'flee': this.#run(); break;
      case 'cower':
        if (this.#timer <= 0 && this.#danger) this.#flee(this.#danger);
        break;
      case 'surrender':
        if (this.#timer <= 0 && this.#danger) this.#flee(this.#danger);
        break;
      case 'watch': this.#watch(); break;
      case 'call':
        if (this.#timer <= 0) this.#say();
        break;
      case 'fight': this.#fight(); break;
      case 'challenge': this.#confront(); break;
      case 'evade':
        if (this.#timer <= 0) this.#shaken();
        break;
      default: break;
    }
  }

  /** How far the ground is above their feet. */
  #feel(): number {
    if (this.#goal?.spot.kind !== 'sit' || this.mode === 'walk') return this.town.ground(this.position);
    // In front of the bench, and not on it.
    const { heading } = this.#goal;
    return this.town.ground(step.copy(this.position).add(feet.set(-Math.sin(heading) * 0.5, 0, -Math.cos(heading) * 0.5)));
  }

  /** Whether they stand in the crowd, which moves them and lets others walk round them. */
  #carry(near: boolean): void {
    const stands = this.mode === 'busy' || this.mode === 'wait' || this.mode === 'watch' || this.mode === 'call' || this.mode === 'cower' || this.mode === 'surrender';
    const walks = this.mode === 'walk' || this.mode === 'follow' || this.mode === 'flee' || this.mode === 'fight' || this.mode === 'challenge';
    // Someone on a bench is not in anyone's way.
    const wanted = near && (walks || (stands && this.#goal?.spot.kind !== 'sit'));
    if (!wanted) {
      if (this.#agent) this.#dropAgent();
      return;
    }
    if (!this.#agent) {
      const { navigation } = this.town;
      this.#agent = navigation.add(this.position, this.#filter) ?? navigation.add(this.position, 'free');
      if (!this.#agent) return;
      const { raw } = this.#agent;
      raw.set_vel(0, this.#velocity.x);
      raw.set_vel(2, this.#velocity.z);
      this.#to.copy(this.position);
    }
    const { raw } = this.#agent;
    this.#from.copy(this.position);
    // Those in their place are not pushed out of it.
    if (this.mode === 'busy' || this.mode === 'wait') this.#to.copy(this.position);
    else this.#to.set(raw.get_npos(0), raw.get_npos(1), raw.get_npos(2));
    this.#giveWay();
    if (this.mode === 'wait') {
      this.#shuffle();
      raw.set_npos(0, this.#to.x);
      raw.set_npos(2, this.#to.z);
    }
    this.#second = false;
  }

  /** Finds a place of their own at the kerb, away from those who were there before and from the road. */
  #shuffle(): void {
    const over = this.#way[this.#next];
    const other = this.town.queues(this.position, this);
    if (!over || !other) return;
    const [dx, dz] = [this.position.x - other.x, this.position.z - other.z];
    const [bx, bz] = [this.position.x - over.x, this.position.z - over.z];
    const [near, back] = [Math.hypot(dx, dz) || 1, Math.hypot(bx, bz) || 1];
    const metres = 0.7 * BEAT;
    step.set(this.position.x + (dx / near + (bx / back) * 0.8) * metres, this.position.y, this.position.z + (dz / near + (bz / back) * 0.8) * metres);
    this.town.navigation.slide(this.#to, step);
  }

  /** The player is never pushed by them, and pushes them. */
  #giveWay(): void {
    const { player, playerWalks } = this.town;
    const [dx, dz] = [this.#to.x - player.x, this.#to.z - player.z];
    const far = Math.sqrt(dx * dx + dz * dz);
    if (!playerWalks || far > ELBOWS || far < 1e-3 || Math.abs(this.#to.y - player.y) > 1.5 || this.mode === 'fight') return;
    step.set(player.x + (dx / far) * ELBOWS, this.#to.y, player.z + (dz / far) * ELBOWS);
    this.town.navigation.slide(this.#to, step);
    this.#agent?.raw.set_npos(0, this.#to.x);
    this.#agent?.raw.set_npos(2, this.#to.z);
  }

  #pace(speed: number): void {
    if (this.#agent) this.#agent.maxSpeed = speed;
  }

  /** Stands where they are. */
  #halt(): void {
    this.#agent?.resetMoveTarget();
    this.#sent = -1;
    this.#way.length = 0;
    this.#next = 0;
    this.#still = 0;
  }

  /** Chooses somewhere to go, and goes. */
  go(within?: readonly [number, number]): void {
    this.#leaveGoal();
    this.#clear();
    this.mode = 'walk';
    const { town, position } = this;
    const joint = town.router.nearest(position.x, position.y, position.z);
    if (!joint) {
      this.done = true;
      return;
    }
    if (this.beat) {
      // To the other end of it, or home from wherever they are.
      const end = this.beat[this.#leg++ % this.beat.length];
      const node = end && town.router.nodeAt(end[0], end[1]);
      if (node === undefined || !this.#plan(joint, undefined, node)) this.done = true;
      return;
    }
    if (!this.#plan(joint, town.choose(position, this.random, within)) && !this.#plan(joint)) this.done = true;
  }

  #plan(joint: Joint, goal?: Goal, node?: number): boolean {
    const { town } = this;
    const to = goal?.spot.node ?? node ?? town.anywhere(vector(joint.at), this.random);
    this.#leaveCrossing();
    if (to === undefined || !town.router.way(joint, to, this.#lane, this.random, this.#way)) {
      if (goal) town.leave(goal);
      return false;
    }
    this.#goal = goal;
    if (goal) {
      const to = { x: goal.x, y: goal.y, z: goal.z, crossing: -1 };
      if (goal.spot.kind === 'sit') this.#inFront(goal, to);
      this.#way.push(to);
    }
    this.#next = 0;
    this.#sent = -1;
    this.#still = 0;
    return true;
  }

  #walk(): void {
    const to = this.#way[this.#next];
    if (!to) {
      if (this.#goal) this.#arrive();
      else this.go();
      return;
    }
    if (to.crossing >= 0 && this.#crossing !== to.crossing) {
      this.#leaveCrossing();
      this.mode = 'wait';
      // Last in the queue, even if they have waited here before.
      this.town.waiting.delete(this);
      this.town.waiting.add(this);
      this.#timer = 0;
      this.#still = 0;
      this.#agent?.resetMoveTarget();
      this.#sent = -1;
      return;
    }
    const last = this.#next === this.#way.length - 1;
    const far = Math.hypot(to.x - this.position.x, to.z - this.position.z);
    // At a kerb, those who come later stop behind the others.
    const kerb = (this.#way[this.#next + 1]?.crossing ?? -1) >= 0 && this.#crossing < 0 && this.#agent !== undefined;
    if (far < (last ? 0.45 : kerb ? 0.5 : this.#agent ? 1.1 : 0.1) || (kerb && far < QUEUE && (this.#still > 1 || this.town.queues(this.position) !== undefined))) {
      if (to.crossing >= 0) this.#leaveCrossing();
      this.#next++;
      if (this.#filter === 'back') this.#use('calm');
      return;
    }
    // Someone else stands in the last metre.
    if (last && this.#goal && far < 1.6 && this.#still > 0.8) {
      this.#next++;
      return;
    }
    this.#pace(this.#crossing >= 0 ? this.pace * 1.2 : this.town.raining && !this.umbrella ? this.pace * 1.35 : this.pace);
    this.#head(to);
    this.#stuck();
  }

  #use(filter: WayName): void {
    if (this.#filter === filter) return;
    this.#filter = filter;
    // The crowd reads it when someone joins.
    this.#dropAgent();
  }

  #head(to: Readonly<Vec3>): void {
    if (!this.#agent || this.#sent === this.#next) return;
    this.#sent = this.#next;
    if (!this.town.navigation.go(this.#agent, to, this.#filter) && !this.town.navigation.go(this.#agent, to, 'free')) this.#next++;
  }

  /** Does something about it when they get nowhere. */
  #stuck(): void {
    if (!this.#agent) return;
    this.#still = this.#speed < 0.25 ? this.#still + BEAT : Math.max(0, this.#still - BEAT * 2);
    if (this.#still < 2.5) return;
    this.#still = 0;
    const next = this.#way[this.#next + 1];
    if (next && next.crossing < 0 && this.#crossing < 0 && this.random() < 0.6) this.#next++;
    else this.go();
  }

  #wait(): void {
    const to = this.#way[this.#next];
    if (!to) {
      this.mode = 'walk';
      return;
    }
    this.#face = Math.atan2(-(to.x - this.position.x), -(to.z - this.position.z));
    this.#still += BEAT;
    if (this.#still > 3 && !this.#doing && this.random() < 0.004) this.#do('phone-text');
    if (this.#timer > 0) return;
    // Not everyone sees the light change at the same moment.
    this.#timer = between(this.random, 0.12, 0.5);
    if (!this.town.canCross(to.crossing, this.position, to, this.pace * 1.2, Math.max(0, 1 - this.#still / 20))) return;
    this.#clear();
    this.#crossing = to.crossing;
    this.town.enter(to.crossing);
    this.#face = undefined;
    this.#still = 0;
    this.mode = 'walk';
  }

  #follow(): void {
    const leader = this.#leader;
    if (!leader || leader.done || leader.mode === 'dead' || (!leader.calm && leader.mode !== 'enter')) {
      this.#leader = undefined;
      this.go();
      return;
    }
    const { position, heading } = leader;
    // Beside them, and a little behind where there is no room.
    const lead = leader.speed * 0.8;
    const to = refuge.set(
      position.x - Math.cos(heading) * this.#side * 0.72 - Math.sin(heading) * lead, position.y, position.z + Math.sin(heading) * this.#side * 0.72 - Math.cos(heading) * lead,
    );
    const far = Math.hypot(to.x - this.position.x, to.z - this.position.z) - lead;
    if (leader.mode === 'enter') {
      const door = leader.#goal;
      if (door) {
        this.#goal = this.town.take(door.spot);
        if (this.#goal) {
          this.#leader = undefined;
          this.#arrive();
          return;
        }
      }
    }
    if (this.#crossing !== leader.crossing) {
      this.#leaveCrossing();
      this.#crossing = leader.crossing;
      if (this.#crossing >= 0) this.town.enter(this.#crossing);
    }
    if (leader.speed < 0.3 && far < 0.9) {
      this.#agent?.resetMoveTarget();
      this.#face = Math.atan2(-(position.x - this.position.x), -(position.z - this.position.z));
      if (!this.#doing && this.random() < 0.01) {
        const doing = this.random() < 0.7 ? 'talk' : 'laugh';
        this.#do(doing);
        this.#chat(doing);
      }
      return;
    }
    if (this.#doing) this.#clear();
    this.#face = undefined;
    if (!this.#agent) {
      this.position.lerp(refuge.set(to.x + Math.sin(heading) * lead, to.y, to.z + Math.cos(heading) * lead), 0.2);
      return;
    }
    this.#pace(Math.min(3.4, Math.max(0.4, leader.speed + far * 0.7)));
    if (this.#timer > 0) return;
    this.#timer = 0.25;
    this.town.navigation.go(this.#agent, to, this.#filter);
  }

  // --- Being somewhere ---------------------------------------------------------------------------

  #arrive(): void {
    const goal = this.#goal;
    if (!goal) return;
    this.#halt();
    this.#dropAgent();
    if (goal.spot.kind === 'door') {
      this.mode = 'enter';
      this.#timer = 1.5 / (this.pace * 0.8);
      return;
    }
    this.mode = 'settle';
    this.#face = goal.heading;
    this.#timer = 0.7;
  }

  /** They are there. `already`: and have been for a while. */
  #begin(already: boolean): void {
    const goal = this.#goal;
    if (!goal) return;
    this.mode = 'busy';
    this.#face = goal.heading;
    const { kind } = goal.spot;
    this.#timer = between(this.random, ...(STAY[kind] ?? [20, 80]));
    if (kind === 'sit') {
      if (already) this.person.animator.play('sit', { hold: true, blend: 0 });
      else this.person.animator.play('sit-down', { hold: true });
      this.#blow = already ? 0 : 1.9;
    } else this.#blow = already ? 0 : 1;
  }

  #busy(): void {
    const kind = this.#goal?.spot.kind;
    if (!kind) return;
    const { animator } = this.person;
    if (this.#timer <= 0 || (this.town.raining && kind === 'sit')) {
      this.#clear();
      if (kind === 'sit') {
        animator.play('stand-up');
        this.mode = 'rise';
        this.#timer = 1.6 + LEGROOM / this.pace;
      } else this.go();
      return;
    }
    // The next thing to do.
    if ((this.#blow -= BEAT) > 0) return;
    this.#blow = between(this.random, 6, 18);
    if (kind === 'sit') {
      if (animator.isPlaying('sit-down')) animator.play('sit', { hold: true });
      if (this.random() < 0.35) this.#do('phone-text');
      else this.#undo();
      return;
    }
    // Nobody talks to themselves.
    const other = kind === 'chat' && this.#goal ? this.town.opposite(this.#goal.spot) : undefined;
    const list = DOINGS[kind === 'chat' && (!other || this.town.empty(other)) ? 'phone' : kind];
    this.#undo();
    const doing = list?.[Math.floor(this.random() * list.length)];
    if (!doing) return;
    this.#do(doing);
    this.#chat(doing);
  }

  /** Says something that goes with what their arms do. */
  #chat(clip: PersonClip): void {
    if (clip === 'phone-talk') barks.say(this.entity, 'phone');
    else if (clip === 'talk' || clip === 'argue') natter(this.entity, this.random);
  }

  /** Puts an umbrella up or away. The hand is where it would be with a phone. */
  #raise(open: boolean): void {
    this.#open = open;
    this.#undo();
    if (open) this.person.animator.play('phone-text', { over: 'upper', blend: 0.4 });
    else this.person.animator.stop('layer');
  }

  /** Something for the arms, on top of whatever the legs do. Not while one of them is busy. */
  #do(clip: PersonClip): void {
    if (this.sheltered) return;
    this.#open = false;
    this.#doing = clip;
    this.holds = clip === 'phone-talk' || clip === 'phone-text' ? 'phone' : undefined;
    this.person.animator.play(clip, { over: 'upper', blend: 0.4 });
  }

  #undo(): void {
    this.holds = undefined;
    if (!this.#doing) return;
    this.#doing = undefined;
    this.person.animator.stop('layer');
  }

  /** Nothing in their hands, and nothing on their mind. */
  #clear(): void {
    this.#undo();
    const { animator } = this.person;
    animator.stop('body');
    animator.stance = 'none';
    animator.crouched = false;
    animator.lookAt = undefined;
    this.#face = undefined;
  }

  // --- Being afraid ------------------------------------------------------------------------------

  /** Something happened that they may have noticed. */
  notice(danger: Readonly<Danger>): void {
    if (!this.awake || danger.source === this.entity || danger.victim === this.entity) return;
    const { perception } = this.town;
    const far = this.position.distanceTo(danger.position);
    const heard = perception.hears(this.position, danger);
    if (!heard && (far > perception.range || !perception.sees(this.position, this.heading, step.copy(danger.position).setY(danger.position.y + 1)))) return;
    if (this.#alarm) return;
    // Sound takes its time, and so does understanding what it was.
    const wait = this.mode === 'flee' ? 0 : between(this.random, 0.15, 0.75) + (heard ? far / 340 : 0);
    this.#alarm = { danger, at: perception.seconds + wait };
  }

  #react(danger: Readonly<Danger>): void {
    if (!this.awake || this.mode === 'fight') return;
    const far = this.position.distanceTo(danger.position);
    const { perception } = this.town;
    const { kind, crime, source } = danger;
    // Whoever only heard it cannot say who did it.
    if (crime && source !== null && this.helpful && perception.sees(this.position, this.heading, step.copy(danger.position).setY(danger.position.y + 1))) this.#report = danger;
    if (kind === 'gunfire' || kind === 'explosion') {
      if (this.mode === 'cower' && this.random() < 0.8) {
        this.#timer = Math.max(this.#timer, 2);
        return;
      }
      if (this.mode !== 'flee' && far < 30 && this.random() < (this.person.role === 'pensioner' ? 0.35 : 0.13)) this.#cower(danger);
      else this.#flee(danger);
      return;
    }
    if (this.mode === 'flee' || this.mode === 'cower' || this.mode === 'surrender') return;
    if (kind === 'body' && far < 25 && this.random() < 0.45) this.#flee(danger);
    else if (kind === 'fight' && far < 6 && this.random() < 0.5) this.#flee(danger);
    else if (this.#report === danger && far > 9) this.#call(danger);
    else if (this.nosy && far < 32) this.#look(danger);
    else if (this.mode === 'walk' || this.mode === 'wait') this.person.animator.lookAt = danger.position;
  }

  /** What they were doing is over. */
  #startle(): void {
    this.#clear();
    this.#leaveGoal();
    this.#leader = undefined;
    this.#halt();
  }

  #flee(danger: Readonly<Danger>): void {
    const again = this.mode === 'flee';
    const before = this.#danger;
    this.#danger = danger;
    // More of the same is no reason to turn round.
    if (again && before && (before.position.distanceTo(danger.position) < 8 || this.position.distanceTo(danger.position) > 25)) return;
    this.#startle();
    this.#leaveCrossing();
    this.#use('free');
    this.mode = 'flee';
    this.person.animator.stance = 'panic';
    barks.say(this.entity, 'panic');
    this.#escape();
  }

  /** Picks somewhere further away, or a shop to hide in. */
  #escape(): void {
    const { town, position } = this;
    const from = this.#danger?.position ?? position;
    let most = -Infinity;
    const away = Math.hypot(position.x - from.x, position.z - from.z) || 1;
    const [ax, az] = [(position.x - from.x) / away, (position.z - from.z) / away];
    const judge = (x: number, y: number, z: number, bonus: number): void => {
      const [dx, dz] = [x - position.x, z - position.z];
      const far = Math.hypot(dx, dz);
      if (far < 4 || far > 75 || Math.abs(y - position.y) > 8) return;
      // Nobody runs towards it.
      const right = away < 3 ? 1 : (dx * ax + dz * az) / far;
      const score = Math.hypot(x - from.x, z - from.z) - far * 0.5 + right * 40 + bonus + this.random() * 18 - (right < 0.2 ? 60 : 0);
      if (score > most) {
        most = score;
        refuge.set(x, y, z);
      }
    };
    const { nodes, spots } = town.streets;
    for (let i = 0; i < 20; i++) {
      const at = nodes[town.nodes[Math.floor(this.random() * town.nodes.length)] ?? -1];
      if (at && Math.hypot(at[0] - position.x, at[2] - position.z) > 15) judge(at[0], at[1], at[2], 0);
    }
    let door: Goal['spot'] | undefined;
    for (const number of town.doors) {
      const spot = spots[number];
      if (!spot) continue;
      const far = Math.hypot(spot.at[0] - position.x, spot.at[2] - position.z);
      if (far > 22) continue;
      const before = most;
      judge(spot.at[0], spot.at[1], spot.at[2], 62 - far * 1.5);
      if (most > before) door = spot;
    }
    if (most === -Infinity) refuge.set(position.x + ax * 20, position.y, position.z + az * 20);
    this.#leaveGoal();
    // Only if the door was the best of all.
    if (door && Math.hypot(refuge.x - door.at[0], refuge.z - door.at[2]) < 0.1) this.#goal = town.take(door);
    this.#refuge.copy(refuge);
    this.#sent = -1;
    this.#timer = 14;
    this.#still = 0;
  }

  #run(): void {
    const danger = this.#danger;
    const { perception, navigation } = this.town;
    if (!danger) {
      this.go();
      return;
    }
    const since = perception.seconds - danger.at;
    const far = this.position.distanceTo(danger.position);
    const old = this.person.role === 'pensioner';
    this.#pace((old ? 2.8 : 4.8 + this.pace) * (since > 12 ? 0.75 : 1));
    if (this.#agent && this.#sent < 0) {
      this.#sent = 0;
      this.#agent.maxAcceleration = 11;
      // Whoever cannot get there runs as far as they can.
      if (!navigation.go(this.#agent, this.#refuge, 'free')) this.#escape();
    }
    this.#still = this.#speed < 0.4 ? this.#still + BEAT : 0;
    const left = Math.hypot(this.#refuge.x - this.position.x, this.#refuge.z - this.position.z);
    if (this.#goal && left < 0.9) {
      this.#arrive();
      this.person.animator.stance = 'none';
      return;
    }
    if (far > SAFE && since > 9) {
      this.#recover();
      return;
    }
    // On to the next place before they slow down for this one.
    if (left < (this.#goal ? 0.5 : 6) || this.#timer <= 0 || this.#still > 0.7) this.#escape();
  }

  /** It is over, or far away. */
  #recover(): void {
    this.#use('back');
    if (this.#report) {
      this.#clear();
      this.#call(this.#report);
      return;
    }
    this.#danger = undefined;
    this.go();
  }

  #cower(danger: Readonly<Danger>): void {
    this.#startle();
    this.#danger = danger;
    this.mode = 'cower';
    barks.say(this.entity, 'panic');
    this.#timer = between(this.random, 2.5, 7);
    const { animator } = this.person;
    // Most go down on their knees with their head low, and some only duck.
    if (this.random() < 0.7) animator.play('kneel', { hold: true, rate: 1.6 });
    else {
      animator.stance = 'panic';
      animator.crouched = true;
    }
    this.#face = this.#towards(danger.position) + Math.PI;
  }

  #towards({ x, z }: Readonly<Vec3>): number {
    return Math.atan2(-(x - this.position.x), -(z - this.position.z));
  }

  /** Someone points a gun at them. */
  threaten(source: EntityId, from: Vector3): void {
    if (!this.awake || this.mode === 'surrender' || this.mode === 'flee' || this.mode === 'cower') return;
    const danger: Danger = { kind: 'gunfire', position: from.clone(), loud: 0, source, victim: this.entity, crime: 'assault', at: this.town.perception.seconds };
    if (this.random() < 0.45) {
      this.#flee(danger);
      return;
    }
    this.#startle();
    this.#danger = danger;
    this.mode = 'surrender';
    this.#timer = between(this.random, 3, 6);
    this.#face = this.#towards(from);
    this.#do('hands-up');
    barks.say(this.entity, 'gunpoint');
  }

  /** Tells someone to leave, and walks up to them. Ask again while they are in sight: it ends `seconds` after the last time. */
  challenge(whom: Vector3, seconds: number): void {
    if (this.mode !== 'challenge') {
      if (this.mode !== 'walk' && this.mode !== 'wait' && this.mode !== 'watch' && this.mode !== 'busy' && this.mode !== 'follow') return;
      this.#startle();
      this.#leaveCrossing();
      this.#use('free');
      this.mode = 'challenge';
      this.person.animator.lookAt = whom;
      this.#blow = 0;
    }
    this.#suspect.copy(whom);
    this.#timer = seconds;
  }

  readonly #suspect = new Vector3();

  /** Something for the arms while they do that. */
  gesture(clip: PersonClip): void {
    if (this.mode !== 'challenge') return;
    this.#undo();
    this.#do(clip);
  }

  #confront(): void {
    if (this.#timer <= 0) {
      this.#use('back');
      this.go();
      return;
    }
    this.#face = this.#towards(this.#suspect);
    if (this.position.distanceTo(this.#suspect) < CHALLENGE.stop) {
      this.#agent?.resetMoveTarget();
      this.#blow = 0;
      return;
    }
    this.#pace(CHALLENGE.pace);
    if ((this.#blow -= BEAT) > 0) return;
    this.#blow = 0.3;
    if (this.#agent) this.town.navigation.go(this.#agent, this.#suspect, 'free');
  }

  /** Stands and stares, or films it. */
  #look(danger: Readonly<Danger>): void {
    this.#startle();
    this.#danger = danger;
    this.mode = 'watch';
    this.#timer = between(this.random, 8, 20);
    this.person.animator.lookAt = danger.position;
    if (this.random() < 0.75) this.#do('phone-text');
    barks.say(this.entity, danger.kind === 'body' ? 'body' : 'gawp');
  }

  #watch(): void {
    const danger = this.#danger;
    if (!danger || this.#timer <= 0) {
      this.go();
      return;
    }
    this.#face = this.#towards(danger.position);
    if (this.position.distanceTo(danger.position) < 4.5) this.#flee(danger);
  }

  #call(danger: Readonly<Danger>): void {
    this.#startle();
    this.#danger = this.#report = danger;
    this.mode = 'call';
    this.#timer = between(this.random, 6, 10);
    this.#face = this.#towards(danger.position);
    this.#do('phone-talk');
    barks.say(this.entity, 'police');
  }

  /** The police have answered. */
  #say(): void {
    const danger = this.#report;
    this.#report = undefined;
    if (danger?.crime && danger.source !== null) witnesses.call({ caller: this.entity, crime: danger.crime, offender: danger.source, position: danger.position });
    this.go();
  }

  // --- Being hurt --------------------------------------------------------------------------------

  /** They were hurt. Whether they fall or flinch is not decided here, but what they do about it is. */
  hurt({ type, source, point }: Readonly<DamageHit>): void {
    if (this.health <= 0 || (!this.awake && !this.person.held)) return;
    if (type === 'melee' || type === 'collision') barks.say(this.entity, 'hurt');
    this.#grudge = { type, danger: {
      kind: type === 'melee' || type === 'collision' ? 'fight' : 'gunfire', position: new Vector3().copy(this.#at(source) ?? point), loud: 10,
      source, victim: this.entity, crime: 'assault', at: this.town.perception.seconds,
    } };
    // Later, when they are on their feet again.
    if (!this.person.held) this.#answer(this.#grudge);
  }

  #answer({ type, danger }: Readonly<Grudge>): void {
    this.#grudge = undefined;
    const { source } = danger;
    if (type === 'collision') {
      this.#danger = danger;
      this.#shaken();
    } else if (type === 'melee' && source !== null && this.courage > 0.62 && this.health > 35 && this.person.role !== 'pensioner') this.#defend(source);
    else if (this.mode !== 'fight' || this.health < 35) this.#flee(danger);
  }

  /** They lie where they fell until the crowd takes them away. */
  die(): void {
    if (this.mode === 'dead') return;
    // In case nobody made them fall.
    if (!this.person.held) this.person.animator.play('death-back', { hold: true });
    this.#hold();
    this.mode = 'dead';
  }

  #at(entity: EntityId | null | undefined): Readonly<Vec3> | undefined {
    return entity === null || entity === undefined ? undefined : this.town.world.get(entity, 'transform')?.position;
  }

  #defend(opponent: EntityId): void {
    if (this.mode === 'fight') return;
    this.#startle();
    this.#leaveCrossing();
    this.#use('free');
    this.mode = 'fight';
    this.#opponent = opponent;
    this.person.animator.stance = 'fists';
    barks.say(this.entity, 'fight');
    this.#timer = 25;
    this.#blow = 0.7;
  }

  #fight(): void {
    const { world } = this.town;
    const opponent = this.#opponent;
    const at = this.#at(opponent);
    const target = opponent === undefined ? undefined : world.get(opponent, 'damageable');
    const far = at ? Math.hypot(at.x - this.position.x, at.z - this.position.z) : Infinity;
    if (!at || opponent === undefined || far > 9 || this.#timer <= 0 || target?.health === 0) {
      this.#opponent = undefined;
      this.#use('back');
      this.go();
      return;
    }
    this.#face = this.#towards(at);
    const { animator } = this.person;
    const before = this.#blow;
    this.#blow -= BEAT;
    if (far > 1.15) {
      this.#pace(far > 3 ? 4 : 1.8);
      if (this.#agent && Math.floor(before * 4) !== Math.floor(this.#blow * 4)) this.town.navigation.go(this.#agent, at, 'free');
      return;
    }
    this.#agent?.resetMoveTarget();
    if (this.#blow < 0) {
      this.#blow = between(this.random, 0.9, 1.6);
      animator.play(this.random() < 0.5 ? 'punch-left' : 'punch-right', { over: 'upper', rate: 1.2 });
      this.#landed = 0.4;
    }
    if (this.#landed > 0 && (this.#landed -= BEAT) <= 0 && far < 1.3) {
      const hit = { amount: 7, type: 'melee', source: this.entity, point: at, impulse: { x: -Math.sin(this.heading) * 30, y: 0, z: -Math.cos(this.heading) * 30 } } as const;
      target?.applyDamage(hit);
    }
  }

  /** Seconds until a blow lands. */
  #landed = 0;

  #act(name: PersonClip, then: () => void, rate = 1): void {
    this.#dropAgent();
    this.mode = 'clip';
    this.#playing = { name, frame: 0, rate, then };
    this.person.animator.play(name, { hold: true, rate, blend: 0.15 });
  }

  // --- Vehicles ----------------------------------------------------------------------------------

  /** Gets out of the way of vehicles. Returns false if they can think of nothing else now. */
  #vehicles(): boolean {
    const { mode, position } = this;
    if (mode === 'dead' || mode === 'enter' || mode === 'exit') return true;
    const { cars } = this.town;
    const touched = cars.touching(position, RADIUS, push);
    if (touched) {
      if (touched.speed > 2 && this.#comes(touched)) {
        // It hits them in a moment.
        return false;
      }
      if (mode !== 'clip') {
        // Round it, as round anything else that is in the way.
        this.#to.x += push.x;
        this.#to.z += push.z;
        this.#agent?.raw.set_npos(0, this.#to.x);
        this.#agent?.raw.set_npos(2, this.#to.z);
      }
    }
    if (mode === 'clip' || mode === 'evade' || mode === 'settle' || mode === 'rise') return true;
    const { seconds, car } = cars.until(position, 0.35, 1.1);
    if (!car || car.speed < 3.5) return true;
    // Those on a crossing expect drivers to brake for them.
    if (this.#crossing >= 0 && seconds > 0.75) return true;
    if (this.#sore > 0 || this.random() > 0.12) return true;
    this.#dodge(car, seconds);
    return false;
  }

  /** Whether a vehicle moves towards them. */
  #comes(car: Readonly<Car>): boolean {
    return (this.position.x - car.x) * car.vx + (this.position.z - car.z) * car.vz > 0;
  }

  #dodge(car: Readonly<Car>, seconds: number): void {
    const [ux, uz] = [car.vx / car.speed, car.vz / car.speed];
    const side = (this.position.x - car.x) * -uz + (this.position.z - car.z) * ux > 0 ? 1 : -1;
    const [wx, wz] = [-uz * side, ux * side];
    this.#startle();
    this.#leaveCrossing();
    this.#dropAgent();
    this.#sore = 6;
    barks.say(this.entity, 'near');
    this.#danger = { kind: 'fight', position: new Vector3(car.x, car.y, car.z), loud: 0, source: car.driver, victim: this.entity, crime: undefined, at: this.town.perception.seconds };
    if (car.speed > 8 && seconds < 0.95 && this.random() < 0.6 && this.person.role !== 'pensioner') {
      // Head first, to the side.
      this.heading = Math.atan2(-wx, -wz);
      this.#thrown.set(0, 0, 0);
      this.#act('car-dive', () => { this.#act('get-up-front', () => { this.#shaken(); }, 1.6); }, 1.5);
      return;
    }
    this.mode = 'evade';
    this.#timer = 0.55;
    this.#thrown.set(wx * 3.6, 0, wz * 3.6);
    this.person.animator.stance = 'panic';
  }

  /** What they do after a narrow escape. */
  #shaken(): void {
    const danger = this.#danger;
    this.#clear();
    if (danger && this.random() < 0.4) {
      this.#flee(danger);
      return;
    }
    this.#use('back');
    if (!danger) {
      this.go();
      return;
    }
    // Tells the driver what they think of it.
    this.#halt();
    this.mode = 'watch';
    this.#danger = danger;
    this.#timer = between(this.random, 2, 4);
    this.#do(this.random() < 0.6 ? 'argue' : 'point');
  }

  /** Whether a place is in front of them. */
  faces({ x, z }: Readonly<Vec3>): boolean {
    return (this.position.x - x) * Math.sin(this.heading) + (this.position.z - z) * Math.cos(this.heading) > 0;
  }

  /** Looks at the player, and waves if they have a hand free. */
  greet(): void {
    this.person.animator.lookAt = this.town.player;
    this.#hello = 3;
    if (this.mode === 'walk' && this.random() < 0.5) this.#do('wave');
  }

  /** Seconds until they look ahead again. */
  #hello = 0;

  /** The player runs into them. */
  bump(speed: number): void {
    if (this.#sore > 0 || !this.calm) return;
    this.#sore = 3;
    this.person.animator.play('hit-shoulder', { over: 'added', strength: Math.min(1, speed / 6) });
    this.person.animator.lookAt = this.town.player;
    barks.say(this.entity, 'bump');
    if (speed > 4.5 && this.random() < 0.5 && (this.mode === 'walk' || this.mode === 'wait')) this.#do('argue');
  }

  // --- In others' hands --------------------------------------------------------------------------

  #hold(): void {
    this.#startle();
    this.#leaveCrossing();
    this.#dropAgent();
    this.#playing = undefined;
    this.mode = 'held';
  }

  #released({ feet, stunned = 0 }: Readonly<Landing>): void {
    this.position.copy(feet);
    this.#from.copy(this.position);
    this.#to.copy(this.position);
    this.heading = this.person.heading;
    // These are on the real ground already.
    this.#lift = this.#ground = 0;
    if (this.mode === 'dead') return;
    if (this.#grudge) {
      this.mode = 'walk';
      this.#answer(this.#grudge);
      return;
    }
    const danger: Danger = { kind: 'fight', position: this.town.player.clone(), loud: 0, source: this.town.world.player, victim: this.entity, crime: 'vehicleTheft', at: this.town.perception.seconds };
    this.#danger = danger;
    if (stunned > 0) this.#act('get-up-back', () => { this.#flee(danger); });
    else this.#flee(danger);
  }
}

const zero = new Vector3();
const refuge = new Vector3();
const vector = ([x, y, z]: readonly [number, number, number]): Vec3 => ({ x, y, z });
