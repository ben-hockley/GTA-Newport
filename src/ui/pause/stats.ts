import type { World } from '../../engine/contracts.ts';
import { numberIn, record, saves } from '../../engine/saves.ts';
import { count, distance, duration, money } from '../format.ts';

/** Moving further than this in one step is a teleport or respawn, in metres. */
const JUMP = 5;

const COUNTED = ['seconds', 'onFoot', 'driven', 'earned', 'spent', 'shots', 'crimes', 'killed', 'deaths', 'vehicles', 'highestWanted'] as const;

/** Counts what the player does, from events. */
export class Stats {
  seconds = 0;
  onFoot = 0;
  driven = 0;
  earned = 0;
  spent = 0;
  shots = 0;
  crimes = 0;
  killed = 0;
  deaths = 0;
  vehicles = 0;
  highestWanted = 0;

  readonly #world: World;
  readonly #unsubscribe: readonly (() => void)[];
  #driving = false;
  #x = NaN;
  #z = NaN;

  constructor(world: World) {
    this.#world = world;
    const { events, player } = world;
    this.#unsubscribe = [
      events.on('shotFired', ({ shooter }) => {
        if (shooter === player) this.shots++;
      }),
      events.on('crime', ({ offender }) => {
        if (offender === player) this.crimes++;
      }),
      events.on('death', ({ entity, killer }) => {
        if (entity === player) this.deaths++;
        // Cars and lamp posts are destroyed, not killed.
        else if (killer === player && !world.get(entity, 'drivable')) this.killed++;
      }),
      events.on('wantedChanged', ({ level }) => {
        this.highestWanted = Math.max(this.highestWanted, level);
      }),
      events.on('moneyChanged', ({ balance, previous }) => {
        if (balance > previous) this.earned += balance - previous;
        else this.spent += previous - balance;
      }),
      events.on('vehicleEntered', ({ occupant }) => {
        if (occupant !== player) return;
        this.#driving = true;
        this.vehicles++;
      }),
      events.on('vehicleExited', ({ occupant }) => {
        if (occupant === player) this.#driving = false;
      }),
      saves.add('stats', {
        read: () => Object.fromEntries(COUNTED.map((name) => [name, this[name]])),
        write: (data) => {
          const saved = record(data);
          for (const name of COUNTED) this[name] = numberIn(saved[name], 0, Number.MAX_SAFE_INTEGER, 0);
        },
      }),
    ];
  }

  fixedUpdate(dt: number): void {
    this.seconds += dt;
    const position = this.#world.get(this.#world.player, 'transform')?.position;
    if (!position) return;
    const moved = Math.hypot(position.x - this.#x, position.z - this.#z);
    this.#x = position.x;
    this.#z = position.z;
    // Also false for the first step, when there is nothing to compare with.
    if (!(moved < JUMP)) return;
    if (this.#driving) this.driven += moved;
    else this.onFoot += moved;
  }

  rows(): readonly (readonly [label: string, value: string])[] {
    return [
      ['Time played', duration(this.seconds)],
      ['Distance on foot', distance(this.onFoot)],
      ['Distance in vehicles', distance(this.driven)],
      ['Vehicles entered', count(this.vehicles)],
      ['Money earned', money(this.earned)],
      ['Money spent', money(this.spent)],
      ['Highest wanted level', count(this.highestWanted)],
      ['Crimes', count(this.crimes)],
      ['Shots fired', count(this.shots)],
      ['People killed', count(this.killed)],
      ['Times died', count(this.deaths)],
    ];
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe) unsubscribe();
  }
}
