/** Road blocks ahead of a player who flees by car, and the bridges over the Usk, which close at five stars. */
import type { EntityId, Vec3 } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { between, type Random } from '../crowd/random.ts';
import type { Track } from '../traffic/network.ts';
import { acrossOf, type Barriers, type Strip } from './barriers.ts';
import type { Beat, Officer } from './officer.ts';
import type { Roads } from './roads.ts';
import { type Span, spanAt } from './span.ts';

/** Metres ahead of the player at which a road is blocked: as close as nobody sees it, and as far as they may still turn off. */
const AHEAD = [150, 190, 240, 290] as const;
/** Metres from the cars to the spikes in front of them. */
const FRONT = 13;
/** Metres beyond which a block is taken away, and seconds for which it stays at least. */
const [GONE, STAYS] = [150, 12];
/** Metres to the player at which those at a block leave it and go after them. */
const LEAVE = 32;
/** Metres to a bridge at which it is closed, and opened again. */
const [CLOSES, OPENS] = [420, 560];
/** Metres to a bridge at which there are officers behind its barriers, and gone again. */
const [MANNED, LEFT] = [170, 240];
/** Metres from the end of a bridge to its barriers. */
const INSET = 9;
const CAR = 4.9;
/** Metres that a driver with a cool head gets through, over the spikes. */
const GAP = 2.7;

type Visible = (x: number, y: number, z: number) => boolean;

interface Staff {
  /** Makes an officer, or says that there cannot be any more now. */
  recruit(at: Readonly<Vec3>, heading: number, armed: boolean): Officer | undefined;
  spawn(road: Readonly<Vec3>, heading: number): Vehicle;
}

export class Block {
  readonly span: Span;
  readonly cars: Vehicle[] = [];
  readonly officers: Officer[] = [];
  readonly strip: Strip | undefined;
  readonly lamps: Lamp[] = [];
  /** A row of barriers, not just cars. */
  readonly closed: boolean;
  time = 0;
  /** Officers who are still to come. */
  missing = 2;
  /** Which way round it stands: 1 if the player comes along (tx, tz). */
  readonly facing: number;

  constructor(span: Span, facing: number, closed: boolean, strip: Strip | undefined) {
    this.span = span;
    this.facing = facing;
    this.closed = closed;
    this.strip = strip;
  }
}

const post = { x: 0, y: 0, z: 0 };

export class Blocks {
  readonly all: Block[] = [];
  readonly #roads: Roads;
  readonly #barriers: Barriers;
  readonly #random: Random;
  readonly #staff: Staff;
  readonly #bridges: { readonly track: Track; readonly s: number; readonly x: number; readonly z: number; readonly facing: number }[] = [];
  /** Vehicles whose tyres the spikes leave alone. */
  readonly #spared: Set<EntityId>;
  #next = 6;
  #look = 0;
  #flash = 0;

  constructor(roads: Roads, bridges: readonly string[], barriers: Barriers, random: Random, staff: Staff, spared: Set<EntityId>) {
    this.#roads = roads;
    this.#barriers = barriers;
    this.#random = random;
    this.#staff = staff;
    this.#spared = spared;
    const at = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 };
    for (const id of bridges) {
      // One lane stands for the whole road. At each end the player comes from outside.
      const lanes = roads.network.tracks.filter((track) => track.road === id && !track.isJunction && !track.bus);
      const first = lanes.reduce<Track | undefined>((best, track) => (!best || track.length > best.length ? track : best), undefined);
      if (!first) continue;
      for (const [s, facing] of [[INSET, 1], [first.length - INSET, -1]] as const) {
        first.at(s, at);
        this.#bridges.push({ track: first, s, x: at.x, z: at.z, facing });
      }
    }
  }

  step(dt: number, beat: Beat, blocks: number | undefined, closes: boolean, armed: boolean, visible: Visible, thinks: boolean): void {
    const { intel } = beat;
    this.#next -= dt;
    if (blocks !== undefined && this.#next <= 0) {
      this.#next = 1.5;
      if (intel.inside && intel.seen && intel.speed > 11 && this.#ahead(beat, armed, visible)) this.#next = blocks * between(this.#random, 0.8, 1.2);
    }
    if ((this.#look -= dt) <= 0) {
      // Often, because a busy bridge is empty only for moments.
      this.#look = 0.25;
      if (closes) this.#close(beat, visible);
    }
    for (let i = this.all.length - 1; i >= 0; i--) {
      const block = this.all[i];
      if (!block) continue;
      block.time += dt;
      const { span, closed } = block;
      const away = Math.hypot(span.x - intel.truth.x, span.z - intel.truth.z);
      const useless = closed ? !closes || away > OPENS : (blocks === undefined || (away > GONE && block.time > STAYS));
      if (useless && away > 60 && !shows(span, visible) && block.officers.every(({ position: { x, y, z } }) => !visible(x, y, z))) {
        this.#remove(block);
        this.all.splice(i, 1);
        continue;
      }
      if (thinks) this.#staffed(block, beat, armed, away, visible);
    }
    this.#flash = (this.#flash + dt * 2) % 1;
    for (const { lamps: lit } of this.all) lit.forEach((lamp, i) => { lamp.on = intel.level > 0 && (this.#flash < 0.5) === (i % 2 === 0); });
  }

  /** On the road that the player is on, if they stay on it. */
  #ahead({ intel, traffic }: Beat, armed: boolean, visible: Visible): boolean {
    if (this.all.filter(({ closed }) => !closed).length >= 2) return false;
    const from = this.#roads.nearest(intel.truth, intel.fx, intel.fz, 14);
    if (!from) return false;
    for (const metres of AHEAD) {
      const place = this.#roads.ahead(from, metres);
      if (!place) return false;
      const { track } = place;
      if (track.isJunction || track.length < 34 || track.limit > 23) continue;
      // Close to the junction that it blocks, so that whoever sees it can still turn off before.
      const s = Math.min(track.length - 12, Math.max(20, place.s));
      const span = spanAt(this.#roads.network, track, s);
      if (Math.hypot(span.x - intel.truth.x, span.z - intel.truth.z) < 110 || shows(span, visible)) continue;
      if (traffic.near.some(({ x, z }) => Math.hypot(x - span.x, z - span.z) < Math.max(9, span.width / 2 + 3))) continue;
      this.#park(span, armed);
      return true;
    }
    return false;
  }

  /** Cars across the road, with a gap at one side, and spikes in front. */
  #park(span: Span, armed: boolean): void {
    const { x, y, z, tx, tz, width } = span;
    const front: Span = { ...span, x: x - tx * FRONT, z: z - tz * FRONT };
    const block = new Block(span, 1, false, this.#barriers.addStrip(front));
    const count = Math.max(1, Math.min(2, Math.floor((width - GAP) / CAR)));
    const side = this.#random() < 0.5 ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const aside = side * (-width / 2 + CAR / 2 + 0.2 + i * (CAR + 0.3));
      this.#car(block, x - tz * aside, y, z + tx * aside, acrossOf(span) + (i % 2 === 0 ? 0 : Math.PI) + between(this.#random, -0.22, 0.22));
    }
    block.missing = armed ? 3 : 2;
    this.all.push(block);
  }

  #car(block: Block, x: number, y: number, z: number, heading: number): void {
    const car = this.#staff.spawn({ x, y, z }, heading);
    car.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: true });
    if ('beacons' in car.lights) (car.lights as { beacons: boolean }).beacons = true;
    block.cars.push(car);
    this.#spared.add(car.entity);
    block.lamps.push(lamps.add({ position: [x, y + 1.75, z], direction: [0, -1, 0], colour: '#2b52ff', candela: 46, range: 19, angle: 1.5, penumbra: 0.4, shadows: false }));
  }

  #close({ intel, traffic }: Beat, visible: Visible): void {
    for (const bridge of this.#bridges) {
      if (Math.hypot(bridge.x - intel.truth.x, bridge.z - intel.truth.z) > CLOSES) continue;
      const span = spanAt(this.#roads.network, bridge.track, bridge.s);
      if (this.all.some((block) => block.closed && Math.hypot(block.span.x - span.x, block.span.z - span.z) < 5)) continue;
      if (Math.hypot(span.x - intel.truth.x, span.z - intel.truth.z) < 60 || shows(span, visible)) continue;
      if (traffic.near.some(({ x, z }) => Math.hypot(x - span.x, z - span.z) < span.width / 2 + 3)) continue;
      const block = new Block(span, bridge.facing, true, undefined);
      this.#barriers.addRow(span);
      const { x, y, z, tx, tz } = span;
      // Behind the barriers, as seen by whoever comes.
      const back = 5.5 * bridge.facing;
      this.#car(block, x + tx * back, y, z + tz * back, acrossOf(span));
      this.all.push(block);
      return;
    }
  }

  /** Those who stand behind it, one after the other. */
  #staffed(block: Block, beat: Beat, armed: boolean, away: number, visible: Visible): void {
    const { intel } = beat;
    const { span, officers, facing } = block;
    officers.forEach((officer, i) => {
      this.#post(block, i);
      if (intel.level > 0 && !intel.over && (away < LEAVE || (intel.seen && !intel.vehicle && away < 60))) officer.hunt(beat);
      else officer.guard(beat, post, target(span, facing));
    });
    if (block.closed && away > LEFT && officers.every(({ position: { x, y, z } }) => !visible(x, y, z))) {
      for (const officer of officers.splice(0)) officer.dispose();
      block.missing = 2;
    }
    if (block.missing <= 0 || (block.closed && away > MANNED)) return;
    this.#post(block, officers.length);
    if (visible(post.x, post.y, post.z)) return;
    const officer = this.#staff.recruit(post, Math.atan2(span.tx * facing, span.tz * facing), armed || block.closed);
    if (!officer) return;
    block.missing--;
    officers.push(officer);
  }

  #post({ span: { x, y, z, tx, tz }, facing, closed }: Block, i: number): void {
    const back = (closed ? 7.4 : 2.2) * facing;
    const aside = i === 0 ? -1.4 : i === 1 ? 1.6 : 4.2;
    [post.x, post.y, post.z] = [x + tx * back - tz * aside, y, z + tz * back + tx * aside];
  }

  #remove(block: Block): void {
    for (const officer of block.officers) officer.dispose();
    for (const { entity } of block.cars) {
      this.#spared.delete(entity);
      if (vehicles.of(entity)) vehicles.remove(entity);
    }
    for (const lamp of block.lamps) lamps.remove(lamp);
    if (block.strip) this.#barriers.removeStrip(block.strip);
    if (block.closed) this.#barriers.removeRow(block.span);
  }

  /** So that the next one does not come at once. */
  reset(): void {
    this.#next = 6;
  }

  dispose(): void {
    for (const block of this.all.splice(0)) this.#remove(block);
  }
}

/** Whether anything from one kerb to the other can be seen, or the cars and officers behind it. */
function shows({ x, y, z, tx, tz, width }: Span, visible: Visible): boolean {
  for (const aside of [0, -width / 2, width / 2]) for (const along of [0, -FRONT, 7]) {
    if (visible(x - tz * aside + tx * along, y, z + tx * aside + tz * along)) return true;
  }
  return false;
}

const watched = { x: 0, y: 0, z: 0 };
function target({ x, y, z, tx, tz }: Span, facing: number): Readonly<Vec3> {
  [watched.x, watched.y, watched.z] = [x - tx * facing * 30, y, z - tz * facing * 30];
  return watched;
}
