import { Quaternion, Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { Damageable, DamageHit, Drivable, EntityId, System, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type SoundHandle, sounds } from '../../engine/sounds.ts';
import { time } from '../../engine/time.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { CARS, type CarKind } from './cars.ts';
import { CarBody } from './car-body.ts';
import { COUNTS, type Drawn, Fleet } from './fleet.ts';
import { looks } from './kit.ts';
import type { Railway, RailPlace } from './line.ts';
import { loadRailway } from './load.ts';
import { Car, carsOf } from './pose.ts';
import { SIDINGS, sidingAt, sidingEnd } from './sidings.ts';
import { type Occupied, occupied } from './signals.ts';
import { HOUR, lastBefore, makeTrain } from './timetable.ts';
import { CLEAR, type Outlook, type Train } from './train.ts';
import { mouths } from './tunnel.ts';

/** Metres from the player at which trains become solid, and at which they stop being so. */
const SOLID = { from: 240, to: 300 } as const;
/** How far ahead the driver looks. */
const SIGHT = 260;
/** Metres a second at which a train knocks someone over, and seconds before it can do so again. */
const KNOCK = 1.6;
const SPARED = 1.2;
/** Steps to look ahead for people, so that nobody goes limp inside the front. */
const AHEAD = 3 / 60;
const DEAF = 480;

/** What each siding holds, from the buffers. */
const PARKED: readonly (readonly CarKind[])[] = [['hopper', 'hopper', 'hopper', 'hopper'], ['box1', 'box3', 'box2', 'box2']];

interface Running {
  readonly train: Train;
  readonly drawn: readonly Drawn[];
  bodies: CarBody[] | undefined;
  readonly outlook: { -readonly [K in keyof Outlook]: Outlook[K] };
  readonly lamp: Lamp;
  readonly occupied: Occupied;
  /** Metres along its way at which it sounds its horn, and whether it has. */
  readonly horns: { readonly at: number; done: boolean }[];
  noise: SoundHandle | undefined;
  sound: SoundHandle | undefined;
}

const [local, push, spot, ahead] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const turn = new Quaternion();

/** Puts trains on the line by the timetable, and moves them. See docs/railway.md. */
class Trains implements System {
  readonly #running: Running[] = [];
  readonly #parked: Drawn[] = [];
  readonly #still: CarBody[] = [];
  readonly #spared = new Map<EntityId, number>();
  /** The light inside the car that the camera is nearest to. */
  readonly #inside: Lamp[] = [];
  /** The service that was put on the line last, for each way. */
  readonly #sent = new Map<1 | -1, number>();
  #world: World | undefined;
  #railway: Railway | undefined;
  #fleet: Fleet | undefined;
  #clock = 0;
  #hours = Number.NaN;
  #now = 0;
  readonly #hit: { -readonly [K in keyof DamageHit]: DamageHit[K] } = { amount: 0, type: 'collision', source: null, point: spot, impulse: push, bodyPart: 'torso' };

  async init(world: World): Promise<void> {
    this.#world = world;
    const railway = await loadRailway();
    this.#railway = railway;
    this.#fleet = new Fleet(COUNTS, looks());
    world.scene.add(this.#fleet.object);
    this.#park(world, railway);
    for (let i = 0; i < 2; i++) {
      const lamp = lamps.add({ position: [0, 0, 0], colour: '#ffe6bf', candela: 7, range: 9, angle: 1.5, shadows: false, always: true });
      lamp.on = false;
      this.#inside.push(lamp);
    }
  }

  /** Every train that is on the line, for tests and for `/dev/` pages. */
  get trains(): readonly Train[] {
    return this.#running.map(({ train }) => train);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    this.#now += dt;
    this.#clock -= dt;
    const looking = this.#clock <= 0;
    if (looking) {
      this.#clock = 0.25;
      this.#dispatch();
    }
    const player = world.get(world.player, 'transform')?.position;
    for (const one of [...this.#running]) {
      if (player) {
        this.#embody(world, one, player);
        if (looking) this.#look(world, one, player);
        one.outlook.aboard = this.#carries(one, player);
      }
      this.#drive(one, dt);
      if (one.train.gone) this.#remove(one);
    }
    if (this.#running.length > 0) this.#strike(world);
  }

  #drive(one: Running, dt: number): void {
    const { train, drawn, bodies, horns } = one;
    train.step(dt, one.outlook);
    for (const sight of horns) {
      if (sight.done || train.at < sight.at) continue;
      sight.done = true;
      if (train.at < sight.at + 40) this.#sound(one);
    }
    drawn.forEach((shown, i) => {
      const { car } = shown;
      const lead = train.run > 0;
      const first = i === 0;
      const last = i === drawn.length - 1;
      shown.head = (first && lead) || (last && !lead) ? 1 : 0;
      shown.tail = (first && !lead) || (last && lead) ? 1 : 0;
      shown.doors = train.doors;
      shown.side = train.side * (car.turned ? -1 : 1);
      car.follow(train, dt);
      bodies?.[i]?.update(car.place.position, car.place.rotation, train.doors > 0.35 ? shown.side : 0);
    });
    const [a, b] = [train.path.middle(train.along(0)), train.path.middle(train.along(train.length))];
    one.occupied.from = Math.min(a, b);
    one.occupied.to = Math.max(a, b);
  }

  // --- Timetable ------------------------------------------------------------------------------------------

  #dispatch(): void {
    const total = time.total;
    const jumped = !(Math.abs(total - this.#hours) < 0.25);
    this.#hours = total;
    if (jumped) {
      // The game has just begun, or someone slept. Trains are where they would be by now.
      for (const one of [...this.#running]) if (!one.outlook.aboard) this.#remove(one);
      this.#sent.clear();
    }
    for (const way of [1, -1] as const) {
      if (this.#running.some(({ train }) => train.journey.way === way)) continue;
      const { service, ago, key } = lastBefore(total, way);
      if (this.#sent.get(way) === key) continue;
      this.#sent.set(way, key);
      const railway = this.#railway;
      // Too late for one that would appear at the end of the line only now.
      if (!railway || (!jumped && ago > 1.2)) continue;
      const train = makeTrain(railway, service);
      if (jumped) for (let left = ago * HOUR; left > 0 && !train.gone; left -= 0.25) train.step(0.25, CLEAR);
      // Nor may one appear out of nothing in front of the player.
      if (jumped) while (!train.gone && this.#near(train)) train.step(0.25, CLEAR);
      if (!train.gone) this.#send(railway, train);
    }
  }

  #near(train: Train): boolean {
    const player = this.#world?.get(this.#world.player, 'transform')?.position;
    if (!player) return false;
    for (let behind = 0; behind <= train.length; behind += 20) {
      const { x, z } = train.path.at(train.along(behind), this.#place);
      if (Math.hypot(x - player.x, z - player.z) < SIGHT) return true;
    }
    return false;
  }

  #send(railway: Railway, train: Train): void {
    const fleet = this.#fleet;
    if (!fleet) return;
    const drawn = carsOf(train, (kind) => fleet.take(kind)).map((car): Drawn => ({ car, head: 0, tail: 0, doors: 0, side: 1 }));
    const { journey, path } = train;
    const own = (middle: number): number => {
      const s = path.fromMiddle(middle);
      return journey.way > 0 ? s : path.length - s;
    };
    const [south, north] = mouths(railway);
    const horns = [own(journey.way > 0 ? south - 130 : north + 130), own(railway.map.from + 2110), own(journey.way > 0 ? railway.map.from + 420 : railway.map.from + 3290)].map((at) => ({ at, done: train.at > at }));
    const one: Running = {
      train, drawn, horns, bodies: undefined, noise: undefined, sound: undefined,
      outlook: { ...CLEAR },
      occupied: { track: journey.track, from: 0, to: 0 },
      lamp: lamps.add({ position: [0, -100, 0], direction: [1, 0, 0], colour: '#fff0d6', candela: 420, range: 85, angle: 0.3, penumbra: 0.9, always: true }),
    };
    train.onHorn = () => { this.#sound(one); };
    train.onDoors = (open, stop) => {
      sounds.play(open ? 'car-door-open' : 'car-door-close', { at: this.#nearest(one), volume: 0.6, rate: 0.55 });
      if (!open || !stop || !one.outlook.aboard) return;
      const next = journey.stops[journey.stops.indexOf(stop) + train.run];
      this.#say(next ? `This is ${stop.name}. The next stop is ${next.name}.` : `This is ${stop.name}. The train goes no further with you on it, so mind the gap.`);
    };
    train.onEnd = () => {
      if (one.outlook.aboard) this.#say('This train goes no further. We are going back the way we came.');
    };
    occupied.push(one.occupied);
    this.#running.push(one);
  }

  #remove(one: Running): void {
    for (const { car } of one.drawn) this.#fleet?.release(car);
    for (const body of one.bodies ?? []) body.dispose();
    lamps.remove(one.lamp);
    one.noise?.stop(1);
    this.#running.splice(this.#running.indexOf(one), 1);
    occupied.splice(occupied.indexOf(one.occupied), 1);
  }

  #park(world: World, railway: Railway): void {
    const place: RailPlace = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    PARKED.forEach((kinds, siding) => {
      if (!SIDINGS[siding]) return;
      let along = sidingEnd(railway) - 1.1;
      for (const kind of kinds) {
        const { pitch, bogies } = CARS[kind];
        const car = new Car(kind, 0, false, this.#fleet?.take(kind) ?? 0);
        const middle = along - pitch / 2;
        const at = (s: number, into: Vector3): Vector3 => {
          railway.middle.at(s, place);
          const right = sidingAt(railway, siding, s);
          return into.set(place.x - place.tz * right, place.y, place.z + place.tx * right);
        };
        const [front, rear] = [at(middle + bogies, new Vector3()), at(middle - bogies, new Vector3())];
        turn.setFromUnitVectors(new Vector3(0, 0, -1), front.clone().sub(rear).setY(0).normalize());
        car.place.snap(front.clone().add(rear).multiplyScalar(0.5), turn);
        car.bogies[0].snap(front, turn);
        car.bogies[1].snap(rear, turn);
        this.#parked.push({ car, head: 0, tail: 0, doors: 0, side: 1 });
        this.#still.push(new CarBody(world.physics, kind, car.place.position, turn, false));
        along -= pitch + 0.02;
      }
    });
  }

  // --- The player ------------------------------------------------------------------------------------------

  /** Trains are solid only near the player. */
  #embody(world: World, one: Running, player: Readonly<{ x: number; y: number; z: number }>): void {
    let away = Infinity;
    for (const { car } of one.drawn) away = Math.min(away, car.place.position.distanceTo(player));
    if (!one.bodies && away < SOLID.from) one.bodies = one.drawn.map(({ car }) => new CarBody(world.physics, car.kind, car.place.position, car.place.rotation));
    else if (one.bodies && away > SOLID.to) {
      for (const body of one.bodies) body.dispose();
      one.bodies = undefined;
    }
  }

  /** Whether someone is in one of its cars, or on it. */
  #carries({ drawn }: Running, at: Readonly<{ x: number; y: number; z: number }>): boolean {
    for (const { car } of drawn) {
      const { position, rotation } = car.place;
      if (Math.abs(at.x - position.x) > 12 || Math.abs(at.z - position.z) > 12) continue;
      local.copy(at).sub(position).applyQuaternion(turn.copy(rotation).invert());
      if (Math.abs(local.x) < 1.5 && Math.abs(local.z) < CARS[car.kind].pitch / 2 + 0.3 && local.y > 0.8 && local.y < 6) return true;
    }
    return false;
  }

  /** What stands on the track ahead, and in the doors. */
  #look(world: World, one: Running, player: Readonly<{ x: number; y: number; z: number }>): void {
    const { train, outlook, bodies } = one;
    outlook.blocked = Infinity;
    outlook.person = false;
    outlook.doorway = !!bodies && train.doors > 0 && train.wait < 0.5 && one.drawn.some(({ side }, i) => bodies[i]?.blocked(side) ?? false);
    if (!bodies) return;
    const lead = train.run > 0 ? 0 : train.length;
    const s = train.along(lead);
    const way = train.journey.way * train.run;
    train.path.at(s, this.#place);
    ahead.set(this.#place.x, this.#place.y, this.#place.z);
    const see = (at: Readonly<{ x: number; y: number; z: number }>, wide: number, person: boolean): void => {
      if (Math.abs(at.x - ahead.x) > SIGHT || Math.abs(at.z - ahead.z) > SIGHT) return;
      const [from, to] = way > 0 ? [s, s + SIGHT] : [s - SIGHT, s];
      const { along, right } = train.path.project(at.x, at.z, Math.max(0, from), Math.min(train.path.length, to));
      const left = (along - s) * way;
      if (Math.abs(right) > wide || left < 0.2 || left > SIGHT - 5 || left >= outlook.blocked) return;
      const { y } = train.path.at(along, this.#place);
      if (at.y < y - 1.5 || at.y > y + 3) return;
      outlook.blocked = left;
      outlook.person = person;
    };
    if (!outlook.aboard) see(player, 1.7, true);
    world.each('drivable', (_: Drivable, entity: EntityId) => {
      const vehicle = vehicles.of(entity);
      if (vehicle) see(vehicle.position, 2.6, false);
    });
  }

  readonly #place: RailPlace = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

  // --- People in the way ----------------------------------------------------------------------------------

  #strike(world: World): void {
    for (const [entity, until] of this.#spared) if (until < this.#now) this.#spared.delete(entity);
    for (const { train, drawn, bodies } of this.#running) {
      if (!bodies || train.speed < KNOCK) continue;
      const lead = drawn[train.run > 0 ? 0 : drawn.length - 1];
      if (lead) world.each('damageable', (thing: Damageable, entity: EntityId) => { this.#meet(lead.car, train, thing, entity); });
    }
  }

  #meet(car: Car, train: Train, thing: Damageable, entity: EntityId): void {
    if (thing.health <= 0 || this.#spared.has(entity)) return;
    const actor = actors.of(entity);
    if (!actor || (actor.held ?? false) || ragdolls.limp(entity)) return;
    const { position, rotation } = car.place;
    const { feet } = actor;
    if (Math.abs(feet.x - position.x) > 15 || Math.abs(feet.z - position.z) > 15) return;
    local.copy(feet).sub(position).applyQuaternion(turn.copy(rotation).invert());
    // The last car of a passenger train looks back, and leads when the train goes back.
    const front = car.turned || train.run > 0 ? -local.z : local.z;
    const reach = CARS[car.kind].half + 0.75 + train.speed * AHEAD;
    if (Math.abs(local.x) > 1.62 || front > reach || front < reach - 3.5 || local.y > 1 || local.y < -1.2) return;
    this.#spared.set(entity, this.#now + SPARED);
    const speed = train.speed;
    ahead.copy(car.velocity).setY(0).normalize();
    // Out of the way, to the side that they stood on.
    const aside = Math.sign(local.x) || 1;
    spot.set(aside, 0, 0).applyQuaternion(rotation).multiplyScalar(Math.min(4, 0.6 + speed * 0.16));
    push.copy(ahead).multiplyScalar(speed * 0.85).add(spot).setY(1 + speed * 0.12);
    spot.copy(feet).setY(feet.y + 0.9);
    ragdolls.drop(entity, { velocity: push });
    this.#hit.amount = 1.2 * Math.max(0, speed - 1.5) ** 1.75;
    sounds.play(speed < 6 ? 'punch' : 'crash-light', { at: spot, volume: Math.min(1, 0.4 + speed / 25), rate: 0.7 });
    thing.applyDamage(this.#hit);
  }

  // --- What one sees and hears ----------------------------------------------------------------------------

  update(_dt: number, alpha: number): void {
    const world = this.#world;
    if (!world || !this.#fleet) return;
    const { camera } = world.camera;
    this.#drawn.length = 0;
    this.#drawn.push(...this.#parked);
    for (const one of this.#running) for (const shown of one.drawn) this.#drawn.push(shown);
    this.#fleet.update(this.#drawn, camera, alpha);
    let [nearest, best]: [Car | undefined, number] = [undefined, 40];
    for (const one of this.#running) {
      const { train, drawn, lamp } = one;
      const lead = drawn[train.run > 0 ? 0 : drawn.length - 1]?.car;
      if (lead) {
        const way = lead.turned || train.run > 0 ? -1 : 1;
        ahead.set(0, -0.05, way).applyQuaternion(lead.place.rotation).normalize();
        lamp.position.set(0, 1.5, way * 10.3).applyQuaternion(lead.place.rotation).add(lead.place.position);
        lamp.direction.copy(ahead);
        lamp.on = lamp.position.distanceTo(camera.position) < 400;
      }
      for (const { car } of drawn) {
        const away = car.place.position.distanceTo(camera.position);
        if ((car.kind === 'cab' || car.kind === 'coach') && away < best) [nearest, best] = [car, away];
      }
      this.#hear(one, camera.position);
    }
    this.#inside.forEach((lamp, i) => {
      lamp.on = !!nearest;
      if (nearest) lamp.position.set(0, 3.3, i === 0 ? -3.6 : 4.4).applyQuaternion(nearest.place.rotation).add(nearest.place.position);
    });
  }

  readonly #drawn: Drawn[] = [];

  /** The place on a train that is nearest to the camera. */
  #nearest({ drawn }: Running): Vector3 {
    const eye = this.#world?.camera.camera.position;
    let [found, best] = [drawn[0]?.car, Infinity];
    if (eye) {
      for (const { car } of drawn) {
        const away = car.place.position.distanceToSquared(eye);
        if (away < best) [found, best] = [car, away];
      }
    }
    return found ? spot.copy(found.place.position).setY(found.place.position.y + 1) : spot.set(0, 0, 0);
  }

  #hear(one: Running, ear: Readonly<Vector3>): void {
    const at = this.#nearest(one);
    one.sound?.move(at);
    const loud = one.train.speed > 1.5 && at.distanceTo(ear) < DEAF;
    if (loud && !(one.noise?.playing ?? false)) one.noise = sounds.play('train-pass', { at });
    if (!one.noise) return;
    one.noise.move(at);
    one.noise.setVolume(Math.min(1, one.train.speed / 16) * (one.outlook.aboard ? 0.55 : 1));
    if (loud) return;
    one.noise.stop(1.5);
    one.noise = undefined;
  }

  #sound(one: Running): void {
    one.sound = sounds.play('train-horn', { at: this.#nearest(one) });
  }

  #say(text: string): void {
    this.#world?.events.emit('subtitle', { speaker: 'Guard', text, seconds: 5 });
  }

  dispose(): void {
    for (const one of [...this.#running]) this.#remove(one);
    for (const lamp of this.#inside) lamps.remove(lamp);
    for (const body of this.#still) body.dispose();
    this.#fleet?.dispose();
  }
}

let current: Trains | undefined;
/** The running system, for tests and `/dev/` pages. */
export const currentTrains = (): readonly Train[] => current?.trains ?? [];

systems.register({ id: 'world/rail/trains', order: SystemOrder.world + 57, create: () => (current = new Trains()) });
