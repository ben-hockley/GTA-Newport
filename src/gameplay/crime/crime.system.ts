import type { EntityId, System, Vec3, World } from '../../engine/contracts.ts';
import type { WantedLevel } from '../../engine/events.ts';
import { type Offence, type Officer, police, type PoliceSource, type SearchArea } from '../../engine/police.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { gameState } from '../../engine/state.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { witnesses } from '../../engine/witnesses.ts';
import type { DeathScreen } from '../health/respawn.ts';
import { Custody } from './custody.ts';
import { type Incident, Incidents } from './incidents.ts';
import { RECOGNISED, RESPRAY } from './rules.ts';
import { Surrender } from './surrender.ts';
import { Wanted } from './wanted.ts';

/** Fixed steps in which every officer looks for the player once. */
const ROUND = 15;
/** Metres above the feet that officers look at. */
const CHEST = 1;
/** Metres that the middle of the search area moves before the maps hear of it. */
const MOVED = 2;
/** Metres from an outlaw's car in which nobody minds shots. */
const RANGE = 120;
const SILENT: DeathScreen = { words: () => undefined, dark: () => undefined, clear: () => undefined };

/** Decides who noticed a crime, how much the police want the player, and when they have them. docs/crime.md explains it. */
class Crime implements System, PoliceSource {
  #world: World | undefined;
  readonly #wanted = new Wanted();
  readonly #incidents = new Incidents();
  /** Offences of this step that an officer may have seen. */
  readonly #fresh: Incident[] = [];
  #surrender: Surrender | undefined;
  #custody: Custody | undefined;
  #stop: (() => void)[] = [];
  #now = 0;
  #step = 0;
  /** What the player is in, and what the police look for. */
  #inside: EntityId | undefined;
  #sought: EntityId | undefined;
  readonly #chest = { x: 0, y: 0, z: 0 };
  /** Everyone who is or was an officer, because their death may be told after they have left. */
  readonly #force = new Set<EntityId>();

  // What the others were told last.
  #told: WantedLevel | undefined;
  #radius = -1;
  readonly #middle = { x: 0, y: 0, z: 0 };

  async init(world: World): Promise<void> {
    this.#world = world;
    let screen = SILENT;
    if (typeof document !== 'undefined') {
      const { DeathOverlay } = await import('../health/screen.ts');
      const overlay = new DeathOverlay();
      screen = overlay;
      this.#stop.push(() => {
        overlay.dispose();
      });
    }
    this.#surrender = new Surrender(world);
    this.#custody = new Custody(world, screen, () => {
      this.#forgive();
    });
    police.provide(this);
    const { events, player } = world;
    this.#stop.push(
      () => {
        police.provide(undefined);
      },
      events.on('crime', ({ type, offender, victim, position }) => {
        if (offender === player) this.#record(type, victim, position);
      }),
      // Not everyone who kills says that it was murder, such as someone who drives over people.
      events.on('death', ({ entity, killer, position }) => {
        if (entity === player) this.#custody?.cancel();
        else if (killer === player && !world.get(entity, 'drivable')) this.#record('murder', entity, position);
      }),
      events.on('explosion', ({ source, position }) => {
        if (source === player) this.#record('explosion', null, position);
      }),
      events.on('vehicleEntered', ({ vehicle, occupant }) => {
        if (occupant === player) this.#enter(vehicle);
      }),
      events.on('vehicleExited', ({ occupant }) => {
        if (occupant === player) this.#inside = undefined;
      }),
      witnesses.onCall(({ crime, offender, position }) => {
        if (offender !== player || gameState.controlsLocked || this.#lawful(crime, null, position)) return;
        const incident = this.#incidents.told(crime, position, this.#now);
        if (!incident) return;
        if (police.isDeputy) incident.known = true;
        else this.#know(incident, false, position);
      }),
      gameState.onChange((state, previous) => {
        if (state === 'playing' && (previous === 'dead' || previous === 'arrested')) this.#forgive();
        // Nobody who is out cold is also giving up.
        if (state === 'dead') this.#surrender?.reset();
      }),
    );
  }

  fixedUpdate(dt: number): void {
    const [world, surrender, custody] = [this.#world, this.#surrender, this.#custody];
    const at = world?.get(world.player, 'transform')?.position;
    if (!world || !surrender || !custody || !at) return;
    this.#now += dt;
    if (custody.active) custody.fixedUpdate(dt);
    if (gameState.controlsLocked) {
      this.#fresh.length = 0;
      return;
    }
    this.#chest.x = at.x;
    this.#chest.y = at.y + CHEST;
    this.#chest.z = at.z;
    this.#judge(at);
    this.#look(at);
    this.#wanted.step(dt, at, this.#disguised);
    if (this.#wanted.level === 0) {
      this.#sought = undefined;
      surrender.reset();
      return;
    }
    if (surrender.step(dt, this.#wanted.seen, this.#inside === undefined ? undefined : vehicles.of(this.#inside))) custody.begin(this.#wanted.level);
  }

  /** Every frame, so that the first one tells everybody where things stand. */
  update(): void {
    const events = this.#world?.events;
    if (!events) return;
    const { level, area } = this.#wanted;
    if (level !== this.#told) {
      const previous = this.#told ?? level;
      this.#told = level;
      events.emit('wantedChanged', { level, previous });
    }
    const middle = this.#middle;
    const radius = area?.radius ?? 0;
    if (radius === this.#radius && (!area || Math.hypot(area.centre.x - middle.x, area.centre.z - middle.z) < MOVED)) return;
    this.#radius = radius;
    if (area) {
      middle.x = area.centre.x;
      middle.y = area.centre.y;
      middle.z = area.centre.z;
    }
    events.emit('searchAreaChanged', { area: area ? { centre: middle, radius } : null });
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#stop = [];
  }

  // --- Who noticed -------------------------------------------------------------------------------

  #record(offence: Offence, victim: EntityId | null, position: Readonly<Vec3>): void {
    if (this.#lawful(offence, victim, position)) return;
    const incident = this.#incidents.record(offence, victim, position, this.#now, this.#inside);
    // A fire that still burns when they are caught is part of what they pay for.
    // What a deputy does is never held against them, not even by someone who calls later.
    if (gameState.controlsLocked || police.isDeputy) incident.known = true;
    if (!incident.known && !this.#fresh.includes(incident)) this.#fresh.push(incident);
  }

  /** Done to an outlaw, or shots at one. */
  #lawful(offence: Offence, victim: EntityId | null, { x, z }: Readonly<Vec3>): boolean {
    if (victim !== null) return police.isOutlaw(victim);
    if (offence !== 'shooting' && offence !== 'assault') return false;
    for (const outlaw of police.outlaws) {
      const at = vehicles.of(outlaw)?.position;
      if (at && Math.hypot(at.x - x, at.z - z) < RANGE) return true;
    }
    return false;
  }

  /** Officers who see the player notice what they do. So does an officer who is hurt and lives. */
  #judge(at: Readonly<Vec3>): void {
    for (const officer of police.officers) this.#force.add(officer.entity);
    if (this.#fresh.length === 0) return;
    let seen = false;
    for (const officer of police.officers) {
      if (!officer.awake || !officer.sees(this.#chest)) continue;
      seen = true;
      break;
    }
    for (const incident of this.#fresh) {
      const { victim } = incident;
      const onOfficer = victim !== null && this.#force.has(victim);
      const told = onOfficer && incident.offence !== 'murder' && (this.#world?.get(victim, 'damageable')?.health ?? 0) > 0;
      if (seen || told) this.#know(incident, onOfficer, at);
    }
    this.#fresh.length = 0;
    if (seen) this.#spot(at);
  }

  /** The police know of it from now on. */
  #know(incident: Incident, onOfficer: boolean, position: Readonly<Vec3>): void {
    incident.known = true;
    this.#wanted.add(incident.offence, onOfficer || (incident.victim !== null && this.#force.has(incident.victim)), position, this.#now - incident.at);
    if (incident.vehicle !== undefined) this.#sought = incident.vehicle;
  }

  #look(at: Readonly<Vec3>): void {
    this.#step = (this.#step + 1) % ROUND;
    if (this.#wanted.level === 0) return;
    const disguised = this.#disguised;
    let i = 0;
    for (const officer of police.officers) {
      if (i++ % ROUND !== this.#step || !officer.awake) continue;
      if (disguised && !near(officer, at, RECOGNISED)) continue;
      if (officer.sees(this.#chest)) this.#spot(at);
    }
  }

  #spot(at: Readonly<Vec3>): void {
    this.#wanted.spot(at);
    this.#sought = this.#inside;
  }

  get #disguised(): boolean {
    return this.#inside !== undefined && this.#inside !== this.#sought;
  }

  #enter(vehicle: EntityId): void {
    this.#inside = vehicle;
    const theft = this.#incidents.stole(vehicle, this.#now);
    if (this.#wanted.seen || theft?.known) this.#sought = vehicle;
  }

  #forgive(): void {
    this.#incidents.settle();
    this.#fresh.length = 0;
    this.#sought = undefined;
    this.#surrender?.reset();
    this.#wanted.clear();
  }

  // --- For other folders -------------------------------------------------------------------------

  get level(): WantedLevel {
    return this.#wanted.level;
  }

  get seen(): boolean {
    return this.#wanted.seen;
  }

  get escaping(): boolean {
    return this.#wanted.escaping;
  }

  get surrendering(): boolean {
    return (this.#surrender?.up ?? false) || (this.#custody?.active ?? false);
  }

  get area(): SearchArea | undefined {
    return this.#wanted.area;
  }

  get vehicle(): EntityId | undefined {
    return this.#sought;
  }

  report(offence: Offence, position: Readonly<Vec3>): void {
    if (gameState.controlsLocked) return;
    const incident = this.#incidents.record(offence, null, position, this.#now, this.#inside);
    if (police.isDeputy) incident.known = true;
    if (!incident.known) this.#know(incident, false, position);
  }

  raise(level: WantedLevel): void {
    const at = this.#world?.get(this.#world.player, 'transform')?.position;
    if (!at || gameState.controlsLocked || police.isDeputy || level === 0) return;
    this.#wanted.raise(level, at);
    this.#sought = this.#inside;
  }

  respray(): boolean {
    if (this.#wanted.level > 0 && this.#wanted.unseen < RESPRAY) return false;
    this.#forgive();
    return true;
  }

  clear(): void {
    this.#forgive();
  }
}

function near({ position }: Officer, at: Readonly<Vec3>, metres: number): boolean {
  return Math.hypot(position.x - at.x, position.y - at.y, position.z - at.z) < metres;
}

// After weapons, health and doors, which say what happened in this step.
systems.register({ id: 'gameplay/crime', order: SystemOrder.gameplay + 20, create: () => new Crime() });
