import { Frustum, Matrix4, Sphere, Vector3 } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { System, Vec3, World } from '../../engine/contracts.ts';
import { people, type Person, type PersonAnimator } from '../../engine/people.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { crossings } from '../../engine/signals.ts';
import { perception } from '../perception/perception.ts';
import type { Carried } from './carried.ts';
import { density, roleIn } from './demand.ts';
import { crowd, type CrowdControl } from './index.ts';
import type { Guards } from './guards.ts';
import { SmallTalk } from './small-talk.ts';
import type { Pedestrian } from './pedestrian.ts';
import type { Joint } from './router.ts';
import type { Streets } from './streets.ts';
import type { Town } from './town.ts';
import districts from '../../../data/map/districts.json';

/** Most pedestrians, by the graphics setting. */
const MOST = { low: 50, medium: 130, high: 150 } as const;
/** How many more than wanted may stay, so that people do not come and go all the time. */
const SURPLUS = 6;
/** Metres from the middle within which there are people, and beyond which they go. */
const REACH = 105;
const GONE = 125;
/** Metres from the middle within which more people start. */
const CLOSE = 45;
/** Someone who appears in view must be this far away. */
const UNNOTICED = 88;
/** Metres between two places on a pavement where someone may appear. */
const SPACING = 7;
/** Shares of those who appear: in a place where they have something to do, and out of a door. */
const PLACED = 0.3;
const INDOORS = 0.2;
/** How many walk with a friend. */
const PAIRS = 0.32;
/** Seconds after something terrible in which nobody new comes near. */
const FEAR = 40;
/** Metres that the camera has to be from the player for the crowd to follow it instead. */
const AWAY = 80;
/** Metres in front of the camera at which people gather round, because those behind it are wasted. */
const AHEAD = 32;
/** Seconds that a body stays while nobody looks. */
const BURIED = 25;

interface Sample extends Joint {
  district: number;
  /** Metres of pavement that it stands for. */
  metres: number;
}

/** Everywhere that people can appear. */
function sample({ paths }: Streets): Sample[] {
  return paths.flatMap(({ points, crossing, district }, path) => {
    if (crossing !== undefined) return [];
    return points.flatMap((b, i) => {
      const a = points[i - 1];
      if (!a) return [];
      const far = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const count = Math.max(1, Math.round(far / SPACING));
      return Array.from({ length: count }, (_, k): Sample => {
        const t = (k + 0.5) / count;
        return { path, before: i, district, metres: far / count, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
      });
    });
  });
}

/** Whether something terrible has just happened near a place. */
function feared(x: number, z: number): boolean {
  return perception.dangers.some(({ kind, position, at }) => (kind === 'gunfire' || kind === 'explosion') && perception.seconds - at < FEAR && Math.hypot(position.x - x, position.z - z) < 90);
}

/** Keeps the streets around the player full of people. */
class PedestrianCrowd implements System, CrowdControl {
  readonly stats = { people: 0, near: 0, ms: 0 };
  #world: World | undefined;
  #town: Town | undefined;
  #carried: Carried | undefined;
  #guards: Guards | undefined;
  #talk: SmallTalk | undefined;
  #parts: { Pedestrian: typeof Pedestrian; BEAT: number } | undefined;
  #samples: Sample[] = [];
  /** Those near the middle, and how many people each should have. */
  readonly #local: { sample: Sample; weight: number }[] = [];
  /** How many people belong here, and how many of them dare to come now. */
  #wanted = 0;
  #welcome = 0;
  readonly #all: Pedestrian[] = [];
  readonly #middle = new Vector3(Infinity, 0, 0);
  /** The middle of the crowd: a little ahead of `#middle`. */
  readonly #focus = new Vector3(Infinity, 0, 0);
  readonly #looked = new Vector3(Infinity, 0, 0);
  #odd = false;
  #seeds = 1;
  #sinceLook = 0;
  /** Whether the first people are still to come, which is allowed to take longer. */
  #filling = true;
  #loading = false;
  #loaded = false;
  /** Where people have been put already while the camera is still on its way, and how long to wait for it. */
  readonly #ahead = { x: 0, z: 0, seconds: 0 };
  readonly #frustum = new Frustum();
  readonly #view = new Matrix4();
  readonly #ball = new Sphere(new Vector3(), 1.4);
  readonly #dead = new Map<Pedestrian, number>();
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    // Pages without people have no use for a crowd.
    if (!systems.list().some(({ id }) => id === 'characters/people')) return;
    this.#world = world;
    // Loaded here so that importing this file stays quick.
    const [{ Navigation }, { Town }, { Pedestrian, BEAT }, { Carried }, { Guards }, { default: streets }] = await Promise.all([
      import('./navigation.ts'), import('./town.ts'), import('./pedestrian.ts'), import('./carried.ts'), import('./guards.ts'), import('../../../data/generated/crowd/streets.json'),
    ]);
    // The JSON's strings and lists are wider than the types, which a test checks.
    const typed = streets as unknown as Streets;
    this.#town = new Town(world, await Navigation.load(Math.max(...Object.values(MOST)) + 40), typed);
    this.#guards = new Guards(world, this.#town);
    this.#talk = new SmallTalk(this.#town);
    this.#samples = sample(typed);
    this.#parts = { Pedestrian, BEAT };
    this.#carried = new Carried();
    world.scene.add(this.#carried.object);
    const { position } = world.camera.camera;
    this.#centre(position);
    await this.#town.navigation.follow(this.#middle.x, this.#middle.z);
    this.#loaded = true;
    this.#stop = [
      world.events.on('timeChanged', ({ hours }) => { if (this.#town) this.#town.hour = hours; }),
      world.events.on('weatherChanged', ({ weather }) => { if (this.#town) this.#town.weather = weather; }),
      world.events.on('damage', ({ target, hit }) => { this.#all.find(({ entity }) => entity === target)?.hurt(hit); }),
      world.events.on('death', ({ entity: who }) => { this.#all.find(({ entity }) => entity === who)?.die(); }),
      perception.notice((danger) => { for (const each of this.#all) each.notice(danger); }),
    ];
    people.provideAdopter((person) => this.#adopt(person));
    crowd.provide(this);
  }

  /** The player, or the camera while it is far away from them. */
  #centre(fallback: Readonly<Vec3>): void {
    const world = this.#world;
    if (!world) return;
    const eye = world.camera.camera.position;
    const at = world.get(world.player, 'transform')?.position;
    this.#middle.copy(at && Math.hypot(at.x - eye.x, at.z - eye.z) < AWAY ? at : fallback);
    world.camera.camera.getWorldDirection(ahead).setY(0);
    this.#focus.copy(this.#middle);
    if (ahead.lengthSq() > 0.01) this.#focus.addScaledVector(ahead.normalize(), AHEAD);
  }

  fixedUpdate(dt: number): void {
    const [world, town, parts] = [this.#world, this.#town, this.#parts];
    if (!world || !town || !parts) return;
    const began = performance.now();
    const { x, z } = this.#middle;
    this.#centre(world.camera.camera.position);
    if ((this.#ahead.seconds -= dt) > 0) {
      if (Math.hypot(this.#middle.x - this.#ahead.x, this.#middle.z - this.#ahead.z) > AWAY) return;
      this.#ahead.seconds = 0;
    } else if (Math.hypot(this.#middle.x - x, this.#middle.z - z) > REACH) {
      // The player was taken somewhere else, and people should be there already.
      this.#filling = true;
    }
    const player = world.get(world.player, 'transform')?.position;
    if (player) {
      town.playerVelocity.copy(player).sub(town.player).divideScalar(dt);
      town.player.copy(player);
    }
    if ((this.#sinceLook += dt) > 1 || this.#looked.distanceToSquared(this.#focus) > 400) this.#look(town);

    this.#odd = !this.#odd;
    if (this.#odd) {
      town.cars.look(world, this.#middle, GONE + AHEAD);
      town.playerWalks = player !== undefined && actors.of(world.player)?.held !== true;
      town.navigation.stand(town.playerWalks ? town.player : undefined);
      town.navigation.step(parts.BEAT);
      this.#player(world, town);
      let near = 0;
      for (const each of this.#all) {
        each.think(this.#middle);
        if (each.person.solid) near++;
      }
      this.stats.near = near;
      this.#guards?.step(dt * 2, this.#all);
      this.#talk?.step(dt * 2, this.#all);
      this.#sweep(dt * 2);
      this.#populate(town);
    }
    for (const each of this.#all) each.step(dt);
    this.stats.people = this.#all.length;
    this.stats.ms = performance.now() - began;
  }

  /** What the player does to those around them. */
  #player(world: World, town: Town): void {
    const speed = Math.hypot(town.playerVelocity.x, town.playerVelocity.z);
    // Only the player's own system knows, and what it supplies is the animator that everyone has.
    const animator = actors.of(world.player)?.animator as Partial<PersonAnimator> | undefined;
    const armed = animator?.aim?.active === true && (animator.stance === 'pistol' || animator.stance === 'rifle');
    if (!armed && speed < 1.5) return;
    const { camera } = world.camera;
    camera.getWorldDirection(ahead);
    for (const each of this.#all) {
      const far = each.position.distanceTo(town.player);
      if (speed > 1.5 && far < 0.8 && speed < 12) each.bump(speed);
      if (!armed || far > 18 || !each.awake) continue;
      way.copy(each.position).sub(town.player).divideScalar(far || 1);
      const aimed = way.x * ahead.x + way.z * ahead.z > 0.985;
      if ((aimed || (far < 9 && town.random() < 0.05)) && perception.sees(each.position, each.heading, chest.copy(town.player).setY(town.player.y + 1.2))) each.threaten(world.player, town.player);
    }
  }

  /** Works out who should be here. */
  #look(town: Town): void {
    this.#sinceLook = 0;
    this.#looked.copy(this.#focus);
    town.look(this.#focus);
    if (!this.#loading) {
      this.#loading = true;
      town.navigation.follow(this.#middle.x, this.#middle.z).catch(console.error).finally(() => { this.#loading = false; });
    }
    const { x, z } = this.#focus;
    this.#local.length = 0;
    let [wanted, welcome] = [0, 0];
    const rates = town.streets.districts.map((name) => density(name, town.hour, town.weather));
    for (const each of this.#samples) {
      if ((each.at[0] - x) ** 2 + (each.at[2] - z) ** 2 > REACH * REACH) continue;
      // Wide streets have more room for people.
      const weight = (rates[each.district] ?? 0) * each.metres * Math.min(3, (town.streets.paths[each.path]?.width ?? 2) / 2);
      wanted += weight;
      if (feared(each.at[0], each.at[2])) continue;
      // Thicker near the middle, where people are seen best.
      const thick = (each.at[0] - x) ** 2 + (each.at[2] - z) ** 2 < CLOSE * CLOSE ? 3 : 1;
      this.#local.push({ sample: each, weight: weight * thick });
      welcome += weight;
    }
    const most = MOST[this.#world?.settings.graphics.preset ?? 'medium'];
    this.#wanted = Math.min(most, Math.round(wanted));
    this.#welcome = Math.min(most, Math.round(welcome));
  }

  /** Takes away whoever is gone, far away or no longer wanted. */
  #sweep(dt: number): void {
    let many = this.#all.length - this.#wanted;
    for (let i = this.#all.length - 1; i >= 0; i--) {
      const each = this.#all[i];
      if (!each) continue;
      const far = Math.hypot(each.position.x - this.#focus.x, each.position.z - this.#focus.z);
      let gone = each.done || (far > GONE && each.mode !== 'held');
      if (each.mode === 'dead') {
        const seconds = (this.#dead.get(each) ?? 0) + dt;
        this.#dead.set(each, seconds);
        gone ||= seconds > BURIED && far > 30 && !this.#seen(each.position);
      } else if (!gone && far > 45 && ((many > SURPLUS && !each.beat) || (!each.calm && far > 85)) && each.mode !== 'held') gone = !this.#seen(each.position);
      if (!gone) continue;
      many--;
      this.#dead.delete(each);
      this.#guards?.gone(each);
      each.dispose();
      this.#all[i] = this.#all[this.#all.length - 1] ?? each;
      this.#all.pop();
    }
  }

  #aim(): void {
    const camera = this.#world?.camera.camera;
    if (!camera) return;
    this.#view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.#frustum.setFromProjectionMatrix(this.#view, camera.coordinateSystem, camera.reversedDepth);
  }

  /** Whether the camera has a place in view, with nothing in between. */
  #seen({ x, y, z }: Readonly<Vec3>): boolean {
    const camera = this.#world?.camera.camera;
    if (!camera) return false;
    this.#aim();
    this.#ball.center.set(x, y + 1, z);
    return this.#frustum.intersectsSphere(this.#ball) && perception.clear(camera.position, this.#ball.center);
  }

  #populate(town: Town): void {
    if (!this.#loaded || !people.ready) return;
    this.#guard(town);
    if (this.#local.length === 0) return;
    const missing = this.#welcome - this.#all.length;
    if (missing <= 0) {
      this.#filling = false;
      return;
    }
    if (!this.#filling) {
      // Making someone takes a millisecond.
      if (this.#odd) this.#add(town, false);
      return;
    }
    // At the start nobody sees them come, and the game may take a moment longer.
    for (let i = 0; i < missing + 20 && this.#all.length < this.#wanted; i++) this.#add(town, true);
    this.#filling = false;
  }

  /** Sends a guard to a beat that has none. */
  #guard(town: Town): void {
    const Kind = this.#parts?.Pedestrian;
    const found = Kind && this.#guards?.vacancy(this.#focus, REACH, (at) => !feared(at.x, at.z) && (this.#filling || !this.#noticed(at)));
    if (!Kind || !found) return;
    const seed = this.#seeds++;
    const each = new Kind(town, people.create({ seed, role: 'security' }), seed);
    each.beat = found.beat;
    if (!each.start(found.joint, found.to)) {
      each.dispose();
      return;
    }
    this.#all.push(each);
    found.fill(each);
  }

  /** Makes one person, or two who know each other. `anywhere`: even where the camera looks. */
  #add(town: Town, anywhere: boolean): void {
    const { random } = town;
    const Kind = this.#parts?.Pedestrian;
    if (!Kind) return;
    const lot = random();
    if (lot < PLACED || (!anywhere && lot < PLACED + INDOORS)) {
      const inside = !anywhere && lot >= PLACED;
      const goal = town.choose(this.#focus, random, [0, REACH], inside);
      if (goal) {
        const door = goal.spot.kind === 'door';
        // Someone who comes through a door may be seen.
        const allowed = !feared(goal.x, goal.z) && (door ? inside && Math.hypot(goal.x - this.#middle.x, goal.z - this.#middle.z) > 8 : anywhere || !this.#noticed(goal));
        if (allowed) {
          const each = this.#make(Kind, town, this.#districtOf(goal.spot.node));
          if (door) each.startFrom(goal);
          else each.startAt(goal);
          // Nobody chats alone.
          const other = goal.spot.kind === 'chat' ? town.opposite(goal.spot) : undefined;
          const place = other && town.take(other);
          if (place) this.#make(Kind, town, this.#districtOf(place.spot.node)).startAt(place);
          return;
        }
        town.leave(goal);
      }
      if (!anywhere) return;
    }
    let left = random() * this.#local.reduce((sum, { weight }) => sum + weight, 0);
    const found = this.#local.find(({ weight }) => (left -= weight) <= 0)?.sample;
    if (!found || (!anywhere && this.#noticed({ x: found.at[0], y: found.at[1], z: found.at[2] }))) return;
    const each = this.#make(Kind, town, found.district);
    if (!each.start(found)) {
      this.#all.pop();
      each.dispose();
      return;
    }
    if (random() < PAIRS && this.#all.length < this.#wanted) this.#make(Kind, town, found.district).startWith(each, random() < 0.5 ? 1 : -1);
  }

  #noticed(at: Readonly<Vec3>): boolean {
    const eye = this.#world?.camera.camera.position;
    if (!eye) return false;
    const far = Math.hypot(at.x - eye.x, at.z - eye.z);
    return far < 14 || (far < UNNOTICED && this.#seen(at));
  }

  #districtOf(node: number): number {
    return this.#town?.streets.paths.find(({ from, to }) => from === node || to === node)?.district ?? 0;
  }

  #make(Kind: typeof Pedestrian, town: Town, district: number): Pedestrian {
    const crowdOf = districts.districts[district]?.crowd as Record<string, number> | undefined;
    const seed = this.#seeds++;
    const person = people.create({ seed, role: roleIn(crowdOf ?? {}, town.hour, town.random) });
    const each = new Kind(town, person, seed);
    this.#all.push(each);
    return each;
  }

  /** Looks after someone from now on, such as a driver who was pulled out. */
  #adopt(person: Person): boolean {
    const [town, parts] = [this.#town, this.#parts];
    if (!town || !parts) return false;
    const each = new parts.Pedestrian(town, person, this.#seeds++);
    this.#all.push(each);
    if (!person.held) each.startScared(town.player, this.#world?.player ?? null);
    return true;
  }

  async arrive(x: number, z: number): Promise<void> {
    const [town, world, parts] = [this.#town, this.#world, this.#parts];
    if (!town || !world || !parts) return;
    Object.assign(this.#ahead, { x, z, seconds: Infinity });
    await town.navigation.follow(x, z);
    this.#middle.set(x, 0, z);
    this.#focus.copy(this.#middle);
    for (const each of this.#all.splice(0)) {
      this.#guards?.gone(each);
      each.dispose();
    }
    this.#look(town);
    this.#filling = true;
    this.#populate(town);
    // Gives them time to spread out, and to stop looking as if they had all just started.
    town.cars.look(world, this.#middle, GONE + AHEAD);
    for (let i = 0; i < 90; i++) {
      town.navigation.step(parts.BEAT);
      for (const each of this.#all) {
        each.think(this.#middle);
        each.step(parts.BEAT / 2);
        each.step(parts.BEAT / 2);
      }
    }
    this.#sweep(0);
    this.#ahead.seconds = 2;
  }

  /** Called after everyone has been animated. */
  show(): void {
    const eye = this.#world?.camera.camera.position;
    if (eye) this.#carried?.update(this.#all, eye);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    people.provideAdopter(undefined);
    crowd.provide(undefined);
    crossings.clear();
    for (const each of this.#all.splice(0)) each.dispose();
    this.#carried?.dispose();
    this.#town?.navigation.dispose();
  }
}

const ahead = new Vector3();
const way = new Vector3();
const chest = new Vector3();

let running: PedestrianCrowd | undefined;

/** Puts things into their hands, once they have been animated. */
class CrowdView implements System {
  init(): void {
    if (!running) throw new Error('ai/crowd must start first');
  }

  update(): void {
    running?.show();
  }

  dispose(): void {
    running = undefined;
  }
}

systems.register({ id: 'ai/crowd', order: SystemOrder.ai + 20, create: () => (running = new PedestrianCrowd()) });
systems.register({ id: 'ai/crowd-view', order: SystemOrder.render + 7, create: () => new CrowdView() });
