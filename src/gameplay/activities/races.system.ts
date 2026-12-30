import type { Drivable, EntityId, System, Vec3, World } from '../../engine/contracts.ts';
import { guidance } from '../../engine/guidance.ts';
import { menus } from '../../engine/menus.ts';
import { police } from '../../engine/police.ts';
import { type RaceField, racing, type RacerPlan } from '../../engine/racing.ts';
import { records } from '../../engine/records.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { gameState } from '../../engine/state.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import type { Interlude } from '../places/visit.ts';
import { RaceBook } from './book.ts';
import { type Course, COURSES } from './courses.ts';
import type { Gates } from './gates.ts';
import { medalOf } from './medals.ts';
import { notices } from './notices.ts';
import { clock, medalFor, ordinal, Race } from './race.ts';
import { Held, running } from './running.ts';
import type { Tally } from './screen/tally.ts';
import { drivenBy } from './wheel.ts';

/** Metres from the middle of a starting light in which one can stop, and metres a second that count as standing. */
const [NEAR, STILL] = [4.5, 2.5];
/** Metres between two on the grid, and from the middle of the lane. */
const [GAP, ASIDE] = [8, 1.4];
/** Metres that a place on the grid needs. */
const ROOM = 5;
/** Seconds for which the player may be out of the car. */
const PATIENCE = 10;
/** The best driver, and how much worse each of the others is. */
const [BEST, WORSE] = [1, 0.035];
/** How much of the traffic stays on the roads during a race. Narrow ones would be blocked for good. */
const TRAFFIC = 0.3;
/** Pounds for a new record that brings no better medal. */
const RECORD = 100;
const MEDALS = ['Gold', 'Silver', 'Bronze', 'No medal'] as const;

const pounds = (amount: number): string => `£${amount.toLocaleString('en-GB')}`;

/** Everything that needs a page. */
interface Stage {
  readonly gates: Gates;
  readonly tally: Tally;
  readonly hint: { update(dt: number, offer: string): void; tell(text: string): void; dispose(): void };
  readonly interlude: Interlude;
  readonly curtain: { dispose(): void };
}

interface Run {
  readonly race: Race;
  readonly field: RaceField;
  readonly vehicle: Vehicle;
  readonly markers: EntityId[];
  /** Shown on the map. It moves from gate to gate. */
  readonly goal: { x: number; y: number; z: number };
  /** Ends the guidance to the next gate. */
  lead: () => void;
  readonly done: () => void;
  /** Seconds for which the player has been out of the car. */
  out: number;
  /** The number that the countdown shows. */
  count: number;
}

/** Street races and time trials. docs/activities.md explains them. */
class Races implements System {
  #world: World | undefined;
  #stage: Stage | undefined;
  readonly #book = new RaceBook(COURSES.map(({ id }) => id));
  readonly #markers: EntityId[] = [];
  #run: Run | undefined;
  /** What the button does here. */
  #offer = '';
  /** The same button turns on the headlights. */
  #lit = false;
  readonly #quit = new Held();
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const book = this.#book;
    for (const course of COURSES) {
      const marker = world.createEntity();
      this.#markers.push(marker);
      const { file } = course;
      world.attach(marker, 'mapMarker', {
        kind: file.kind,
        label: `${file.kind === 'race' ? 'Street race' : 'Time trial'}: ${file.name}`,
        get description() {
          const best = book.best(course.id);
          return best ? `${file.about} Your best: ${resultOf(course, best.place)}, ${clock(best.seconds)}.` : `${file.about} Stop a car in the light to enter.`;
        },
        get medal() {
          return medalOf(book.best(course.id)?.place);
        },
        position: course.at(course.start),
      });
    }
    this.#stop = [
      gameState.onChange((state) => {
        if (state === 'playing' || state === 'paused') return;
        this.#stage?.interlude.cancel();
        this.#end();
      }),
      saves.add('races', {
        read: () => book.saved,
        write: (data) => {
          this.#end();
          book.restore(data);
        },
      }),
      ...(['race', 'trial'] as const).map((kind) => records.add(kind, () => ({
        title: kind === 'race' ? 'Street races' : 'Time trials',
        rows: COURSES.filter(({ file }) => file.kind === kind).map((course) => {
          const best = book.best(course.id);
          return [course.file.name, best ? `${resultOf(course, best.place)}, ${clock(best.seconds)}` : 'Not yet'] as const;
        }),
      }))),
    ];
    if (typeof document === 'undefined') return;
    const [{ Gates }, { Tally }, { Hint }, { DeathOverlay }, { Interlude }] = await Promise.all([
      import('./gates.ts'), import('./screen/tally.ts'), import('../places/screen/hint.ts'), import('../health/screen.ts'), import('../places/visit.ts'),
    ]);
    const curtain = new DeathOverlay();
    this.#stage = { gates: new Gates(COURSES.map((course) => course.at(course.start))), tally: new Tally(), hint: new Hint(), curtain, interlude: new Interlude(curtain) };
    world.scene.add(this.#stage.gates.object);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    this.#stage?.interlude.step(dt);
    const vehicle = drivenBy(world);
    if (this.#run) this.#step(dt, world, this.#run, vehicle);
    else this.#wait(world, vehicle);
    if (vehicle) this.#lit = vehicle.lights.head;
  }

  /** For someone who stops in a starting light. */
  #wait(world: World, vehicle: Vehicle | undefined): void {
    this.#offer = '';
    if (!vehicle || running.id !== undefined || gameState.current !== 'playing' || menus.isOpen || this.#stage?.interlude.active || Math.abs(vehicle.speed) > STILL) return;
    const { x, y, z } = vehicle.position;
    const course = COURSES.find((each) => {
      const at = each.at(each.start);
      return Math.hypot(at.x - x, at.z - z) < NEAR && Math.abs(at.y - y) < 3;
    });
    if (!course) return;
    this.#offer = course.file.kind === 'race' ? `Race: ${course.file.name}` : `Time trial: ${course.file.name}`;
    if (!world.input.pressed('interact')) return;
    vehicle.lights.head = this.#lit;
    if (police.level > 0) this.#stage?.hint.tell('Nobody races while the police are after you.');
    else if (vehicle.trailer) this.#stage?.hint.tell('Not with a trailer.');
    else this.#enter(world, course, vehicle);
  }

  #enter(world: World, course: Course, vehicle: Vehicle): void {
    const done = running.begin('race');
    if (!done) return;
    vehicle.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: true });
    const begin = (): undefined => {
      // They have got out, or were shot, while it went dark.
      if (drivenBy(world) === vehicle) this.#begin(world, course, vehicle, done);
      else done();
    };
    const { interlude } = this.#stage ?? {};
    if (!interlude) {
      begin();
      return;
    }
    interlude.begin(begin);
    this.#cancel = done;
  }
  /** Lets others begin if it never got dark. */
  #cancel: (() => void) | undefined;

  #begin(world: World, course: Course, vehicle: Vehicle, done: () => void): void {
    this.#cancel = undefined;
    const { file, start } = course;
    const slots = file.kind === 'race' ? this.#grid(world, course, vehicle, file.rivals.length + 1) : [start];
    const plans = file.rivals.map((model, i): RacerPlan => ({ model, start: slots[i] ?? start, aside: i % 2 === 0 ? -ASIDE : ASIDE, skill: BEST - WORSE * i }));
    const mine = slots.at(-1) ?? start;
    const [at, way] = [course.at(mine), course.wayAt(mine)];
    const aside = file.kind === 'trial' ? 0 : file.rivals.length % 2 === 0 ? -ASIDE : ASIDE;
    vehicle.place({ x: at.x - way.z * aside, y: at.y, z: at.z + way.x * aside }, Math.atan2(way.x, -way.z));
    hold(vehicle, true);
    if (file.kind === 'race') racing.traffic = TRAFFIC;
    const field = racing.enter(course.line, plans);
    const race = new Race(course, field.racers, mine);
    const goal = { x: 0, y: 0, z: 0 };
    const markers = [world.createEntity(), ...field.racers.map(({ vehicle: { entity } }) => entity)];
    const [marker] = markers;
    if (marker !== undefined) world.attach(marker, 'mapMarker', { kind: 'objective', label: 'Next gate', position: goal });
    for (const { vehicle: { entity, position } } of field.racers) world.attach(entity, 'mapMarker', { kind: 'enemy', label: 'Rival', position });
    this.#run = { race, field, vehicle, markers, goal, lead: () => undefined, done, out: 0, count: Infinity };
    this.#aim(this.#run);
  }

  /** Metres along the line of each place, the first one first. None is where another car stands. */
  #grid(world: World, course: Course, mine: Vehicle, count: number): number[] {
    const taken: Readonly<Vec3>[] = [];
    world.each('drivable', (_: Drivable, entity) => {
      const position = vehicles.of(entity)?.position;
      if (position && entity !== mine.entity) taken.push(position);
    });
    const slots: number[] = [];
    let metres = course.start - 5;
    for (; metres > 2 && slots.length < count; metres -= GAP) {
      const at = course.at(metres);
      if (!taken.some(({ x, y, z }) => Math.hypot(x - at.x, z - at.z) < ROOM && Math.abs(y - at.y) < 3)) slots.push(metres);
    }
    // There is a jam. They will have to sort it out.
    for (let i = 0; slots.length < count; i++) slots.push(course.start - 5 - GAP * i);
    return slots.sort((a, b) => b - a);
  }

  /** To the next gate. */
  #aim(run: Run): void {
    run.lead();
    const { gate } = run.race;
    if (!gate) return;
    [run.goal.x, run.goal.y, run.goal.z] = [gate.x, gate.y, gate.z];
    run.lead = guidance.lead(gate);
  }

  #step(dt: number, world: World, run: Run, driven: Vehicle | undefined): void {
    const { race, field, vehicle } = run;
    this.#offer = '';
    if (vehicle.wrecked || vehicles.of(vehicle.entity) !== vehicle) {
      this.#giveUp('Your car is a wreck.');
      return;
    }
    run.out = driven === vehicle ? 0 : run.out + dt;
    if (run.out > PATIENCE) {
      this.#giveUp('You left your car.');
      return;
    }
    if (this.#quit.step(dt, driven === vehicle && world.input.held('crouch'))) {
      this.#giveUp('You gave up.');
      return;
    }
    // It waits until there is something to see.
    if (this.#stage?.interlude.active) return;
    if (race.time < 0) this.#countDown(run);
    const waits = race.time < 0;
    const passed = race.step(dt, vehicle.position);
    if (waits && race.time >= 0) {
      hold(vehicle, false);
      field.go();
      notices.replace({ about: race.course.file.name, title: 'Go', seconds: 1 });
    }
    field.lead = race.metres;
    if (!passed) return;
    if (race.finished) this.#finish(run, race.finished);
    else {
      this.#aim(run);
      if (race.passed % race.course.inLap === 0) notices.replace({ about: race.course.file.name, title: race.lap === race.course.file.laps ? 'Last lap' : `Lap ${String(race.lap)}`, seconds: 2 });
    }
  }

  #countDown({ race, vehicle }: Run): void {
    const run = this.#run;
    hold(vehicle, true);
    const count = Math.ceil(-race.time);
    if (!run || count === run.count) return;
    run.count = count;
    notices.replace({ about: race.course.file.name, title: String(count), text: race.course.file.about, seconds: 1.4 });
  }

  #finish(run: Run, { seconds, place }: { readonly seconds: number; readonly place: number }): void {
    const { course } = run.race;
    const { file } = course;
    const rank = file.medals ? medalFor(seconds, file.medals) + 1 : place;
    const before = this.#book.add(course.id, { seconds, place: rank });
    // A medal is paid once, and the better one after a worse one. Races pay every time.
    const better = file.kind === 'race' || rank < (before?.place ?? Infinity);
    const isRecord = !before || seconds < before.seconds;
    const prize = (better ? file.prizes[rank - 1] : undefined) ?? (isRecord && before ? RECORD : 0);
    if (prize > 0) wallet.earn(prize);
    this.#end();
    const said = [isRecord ? 'Your best time.' : `Your best is ${clock(Math.min(seconds, before.seconds))}.`, prize > 0 ? `You earn ${pounds(prize)}.` : ''];
    const next = file.medals?.[rank - 2];
    if (next !== undefined) said.push(`${MEDALS[rank - 2] ?? 'Gold'} needs ${clock(next)}.`);
    notices.replace({ about: file.name, title: file.kind === 'race' ? ordinal(place) : clock(seconds), text: `${file.kind === 'race' ? clock(seconds) : resultOf(course, rank)}. ${said.filter(Boolean).join(' ')}`, seconds: 6 });
  }

  #giveUp(why: string): void {
    const name = this.#run?.race.course.file.name ?? '';
    this.#end();
    notices.replace({ about: name, title: 'Race over', text: why });
  }

  /** Whatever happened, nothing of it is left. */
  #end(): void {
    this.#cancel?.();
    this.#cancel = undefined;
    const run = this.#run;
    if (!run) return;
    this.#run = undefined;
    if (vehicles.of(run.vehicle.entity) === run.vehicle) hold(run.vehicle, false);
    run.lead();
    const [marker, ...rivals] = run.markers;
    if (marker !== undefined) this.#world?.destroyEntity(marker);
    for (const rival of rivals) this.#world?.detach(rival, 'mapMarker');
    run.field.end();
    racing.traffic = 1;
    run.done();
  }

  update(dt: number): void {
    const [world, stage, run] = [this.#world, this.#stage, this.#run];
    if (!world || !stage) return;
    const playing = gameState.current === 'playing';
    stage.hint.update(dt, playing ? this.#offer : '');
    stage.gates.update(world.camera.camera.position, run?.race.gate, run?.race.after, running.id === undefined);
    if (!run || !playing) {
      stage.tally.show();
      return;
    }
    const { race, out } = run;
    const { file, inLap } = race.course;
    const rows: (readonly [string, string])[] = [];
    if (file.kind === 'race') rows.push(['Position', `${String(race.place)}/${String(race.field)}`]);
    if (file.laps > 1) rows.push(['Lap', `${String(race.lap)}/${String(file.laps)}`]);
    rows.push(['Gate', `${String(race.passed % inLap)}/${String(inLap)}`], ['Time', clock(race.time)]);
    const goal = file.medals?.find((most) => race.time <= most);
    if (goal !== undefined) rows.push([MEDALS[file.medals?.indexOf(goal) ?? 0] ?? '', clock(goal)]);
    stage.tally.show(rows, out > 0 ? `Get back in: ${String(Math.ceil(PATIENCE - out))}` : 'Hold Z to give up');
  }

  dispose(): void {
    this.#stage?.interlude.cancel();
    this.#end();
    for (const stop of this.#stop) stop();
    for (const marker of this.#markers) this.#world?.destroyEntity(marker);
    const stage = this.#stage;
    stage?.gates.dispose();
    stage?.tally.dispose();
    stage?.hint.dispose();
    stage?.curtain.dispose();
  }
}

function resultOf({ file }: Course, place: number): string {
  return file.kind === 'race' ? ordinal(place) : (MEDALS[place - 1] ?? MEDALS[3]);
}

/** On the grid, cars may only bounce on their springs. */
function hold({ body }: Vehicle, still: boolean): void {
  body.setEnabledTranslations(!still, true, !still, true);
  body.setEnabledRotations(true, !still, true, true);
}

// After the places and before the jumps.
systems.register({ id: 'gameplay/races', order: SystemOrder.gameplay + 45, create: () => new Races() });
