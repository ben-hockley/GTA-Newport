import type { EntityId, System, World } from '../../engine/contracts.ts';
import { guidance } from '../../engine/guidance.ts';
import { people } from '../../engine/people.ts';
import { records } from '../../engine/records.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { numberIn, record, saves } from '../../engine/saves.ts';
import { gameState } from '../../engine/state.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import { Fare, fareFor, ride, type Stop, timeFor, TIP } from './fare.ts';
import type { Gates } from './gates.ts';
import { notices } from './notices.ts';
import type { Tally } from './screen/tally.ts';
import { minutes, Shift, Whistle } from './shift.ts';
import { markStand } from './stands.ts';

/** Metres from a stop in which the taxi has to stand, and metres a second that count as standing. */
const [NEAR, STILL] = [11, 1.2];
/** Metres at which someone who waits is there to be seen. */
const APPEARS = 170;
/** Seconds between two rides. */
const REST = 2.5;
/** Every so many rides in a row without a failure bring this many pounds, times the number of such rows. */
const [ROW, BONUS] = [5, 150];
/** Seconds for which the player may be out of the car. */
const PATIENCE = 20;

const pounds = (amount: number): string => `£${amount.toLocaleString('en-GB')}`;

interface Ride {
  readonly from: Stop;
  readonly to: Stop;
  /** Undefined until the taxi is near. */
  fare: Fare | undefined;
  readonly pay: number;
  readonly time: number;
  left: number;
  readonly marker: EntityId;
  /** Shown on the map. */
  readonly goal: { x: number; y: number; z: number };
  lead: () => void;
}

/** Rides for money, for as long as the player likes. docs/activities.md explains them. */
class Taxi implements System {
  #world: World | undefined;
  #stage: { readonly gates: Gates; readonly tally: Tally; readonly hint: { update(dt: number, offer: string): void; tell(text: string, seconds?: number): void; dispose(): void } } | undefined;
  readonly #whistle = new Whistle('taxi');
  #shift: Shift | undefined;
  #ride: Ride | undefined;
  #rest = 0;
  #last: Stop | undefined;
  #seed = 0;
  // Of this shift.
  #earned = 0;
  #streak = 0;
  // The records.
  #rides = 0;
  #longest = 0;
  #most = 0;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    this.#stop = [
      markStand(world, 'taxi'),
      gameState.onChange((state) => { if (state !== 'playing' && state !== 'paused') this.#end(); }),
      saves.add('taxi', {
        read: () => ({ rides: this.#rides, longest: this.#longest, most: this.#most }),
        write: (data) => {
          this.#end();
          const saved = record(data);
          const whole = (value: unknown): number => Math.round(numberIn(value, 0, 1e7, 0));
          [this.#rides, this.#longest, this.#most] = [whole(saved.rides), whole(saved.longest), whole(saved.most)];
        },
      }),
      records.add('taxi', () => ({
        title: 'Taxi',
        rows: [['Passengers taken home', String(this.#rides)], ['Most in a row', String(this.#longest)], ['Best shift', pounds(this.#most)]],
      })),
    ];
    if (typeof document === 'undefined') return;
    const [{ Gates }, { Tally }, { Hint }] = await Promise.all([import('./gates.ts'), import('./screen/tally.ts'), import('../places/screen/hint.ts')]);
    this.#stage = { gates: new Gates([]), tally: new Tally(), hint: new Hint() };
    world.scene.add(this.#stage.gates.object);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world || gameState.current !== 'playing') return;
    const pressed = this.#whistle.step(dt, world, () => this.#stage?.hint.tell('Hold Z to work as a taxi driver.', 5));
    const shift = this.#shift;
    if (!shift) {
      if (pressed && people.ready) this.#begin(world);
      return;
    }
    const over = shift.step(dt, world, pressed);
    if (over !== undefined) this.#finish(over);
    else if (this.#ride) this.#drive(dt, world, shift, this.#ride);
    else if ((this.#rest -= dt) <= 0) this.#call(world, shift.vehicle);
  }

  #begin(world: World): void {
    const { vehicle } = this.#whistle;
    this.#shift = vehicle && Shift.begin('taxi', vehicle, PATIENCE);
    if (!this.#shift) return;
    this.#stage?.hint.tell('', 0);
    [this.#earned, this.#streak, this.#rest] = [0, 0, 0];
    notices.replace({ about: 'Taxi', title: 'On duty', text: 'Pick people up, and take them where they want to go in time.' });
    this.#call(world, this.#shift.vehicle);
  }

  /** Someone wants a taxi. */
  #call(world: World, { position: { x, z } }: Vehicle): void {
    this.#seed = (this.#seed * 31 + Math.round(x * 7 + z * 13) + 17) >>> 0;
    let state = this.#seed;
    const random = (): number => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const pair = ride(x, z, random, this.#last);
    if (!pair) return;
    const [from, to] = pair;
    const metres = Math.hypot(to.road[0] - from.road[0], to.road[2] - from.road[2]);
    const goal = { x: 0, y: 0, z: 0 };
    const marker = world.createEntity();
    world.attach(marker, 'mapMarker', { kind: 'objective', label: 'Taxi stop', position: goal });
    this.#ride = { from, to, fare: undefined, pay: fareFor(metres), time: timeFor(metres), left: Infinity, marker, goal, lead: () => undefined };
    this.#aim(this.#ride, from);
    notices.say({ about: 'Taxi', title: from.place, text: `Someone wants to go to ${to.place}.`, seconds: 3.5 });
  }

  #aim(each: Ride, { road: [x, y, z] }: Stop): void {
    [each.goal.x, each.goal.y, each.goal.z] = [x, y, z];
    each.lead();
    each.lead = guidance.lead(each.goal);
  }

  #drive(dt: number, world: World, { vehicle }: Shift, each: Ride): void {
    const { position } = vehicle;
    const away = Math.hypot(each.goal.x - position.x, each.goal.z - position.z);
    if (!each.fare) {
      if (away < APPEARS) each.fare = new Fare(each.from, each.to, this.#seed);
      return;
    }
    const { fare } = each;
    if (!fare.well(world)) {
      this.#lose('Your passenger has gone.');
      return;
    }
    const stands = away < NEAR && Math.abs(vehicle.speed) < STILL;
    if (!fare.inside) {
      fare.person.visible = away < 110;
      if (!fare.board(dt, vehicle, stands)) return;
      each.left = each.time;
      this.#aim(each, each.to);
      notices.replace({ about: 'Taxi', title: each.to.place, text: `${minutes(each.time)} to get there.`, seconds: 3 });
      return;
    }
    each.left -= dt;
    if (stands) this.#arrive(world, each, fare);
    else if (each.left <= 0) this.#lose('Too slow. Your passenger gets out without paying.');
  }

  #arrive(world: World, each: Ride, fare: Fare): void {
    const tip = Math.round((each.pay * TIP * each.left) / each.time);
    this.#streak++;
    const bonus = this.#streak % ROW === 0 ? (this.#streak / ROW) * BONUS : 0;
    const pay = each.pay + tip + bonus;
    this.#rides++;
    this.#longest = Math.max(this.#longest, this.#streak);
    this.#earned += pay;
    this.#most = Math.max(this.#most, this.#earned);
    wallet.earn(pay);
    fare.leave(world);
    each.fare = undefined;
    this.#drop();
    notices.replace({ about: 'Taxi', title: pounds(pay), text: `${tip > 0 ? `With a tip of ${pounds(tip)}.` : 'No tip.'}${bonus > 0 ? ` ${pounds(bonus)} on top for ${String(this.#streak)} in a row.` : ''}`, seconds: 3.5 });
  }

  /** No money for this one. The next one may call. */
  #lose(why: string): void {
    this.#streak = 0;
    this.#drop();
    notices.replace({ about: 'Taxi', title: 'No fare', text: why, seconds: 3.5 });
  }

  #drop(): void {
    const each = this.#ride;
    if (!each) return;
    this.#ride = undefined;
    this.#rest = REST;
    this.#last = each.to;
    each.lead();
    this.#world?.destroyEntity(each.marker);
    if (this.#world) each.fare?.leave(this.#world);
  }

  #finish(why: string): void {
    const text = `${why} You earned ${pounds(this.#earned)}.`;
    this.#end();
    notices.replace({ about: 'Taxi', title: 'Shift over', text });
  }

  /** Whatever happened, nothing of it is left. */
  #end(): void {
    this.#drop();
    this.#shift?.end();
    this.#shift = undefined;
  }

  update(dt: number): void {
    const [stage, world, shift, each] = [this.#stage, this.#world, this.#shift, this.#ride];
    if (!stage || !world) return;
    stage.hint.update(dt, '');
    const playing = gameState.current === 'playing';
    stage.gates.mark(world.camera.camera.position, playing || gameState.current === 'paused' ? each?.goal : undefined);
    if (!shift || !playing) {
      stage.tally.show();
      return;
    }
    const inside = each?.fare?.inside === true;
    stage.tally.show([
      ...(each ? [['Fare', pounds(each.pay)] as const] : []),
      ...(each && inside ? [['Time', minutes(each.left)] as const] : []),
      ['In a row', String(this.#streak)],
      ['Shift', pounds(this.#earned)],
    ], shift.foot);
  }

  dispose(): void {
    this.#end();
    for (const stop of this.#stop) stop();
    this.#stage?.gates.dispose();
    this.#stage?.tally.dispose();
    this.#stage?.hint.dispose();
  }
}

// Before the races, so that whoever gives one up does not start work with the same press.
systems.register({ id: 'gameplay/taxi', order: SystemOrder.gameplay + 44, create: () => new Taxi() });
