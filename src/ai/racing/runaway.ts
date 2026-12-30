/** Someone who flees from the player by car, over the roads and away from them. */
import type { World } from '../../engine/contracts.ts';
import type { Suspect, SuspectPlan } from '../../engine/suspects.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { type Random } from '../crowd/random.ts';
import type { Around } from '../police/pilot.ts';
import type { Roads } from '../police/roads.ts';
import { createSpot } from '../traffic/network.ts';
import { Motorist } from './motorist.ts';

/** Metres to where they go next, and how much it may vary. */
const [FAR, MORE] = [320, 380];
/** Places that they think of. */
const CHOICES = 12;
/** Metres left of the way at which they think of the next. */
const SOON = 35;
const BRAKING = 4.5;
/** Seconds between two thoughts. */
const PAUSE = 1;
/** Metres from the player beyond which they feel safe, and how fast they go then. A chase needs somebody to chase. */
const [SAFE, STROLL] = [210, 9];
/** Metres a second at which they come back to the road. */
const BACK = 8;
/** The map ends there. */
const [WEST, EAST, NORTH, SOUTH] = [-1050, 1250, -700, 1450];

export class Runaway extends Motorist implements Suspect {
  readonly #roads: Roads;
  readonly #random: Random;
  readonly #top: number;
  readonly #nerve: number;
  readonly #spot = createSpot();
  readonly #goal = { x: 0, y: 5, z: 0 };
  #wait = 0;
  #yields = false;
  released = false;

  constructor(world: World, vehicle: Vehicle, number: number, roads: Roads, random: Random, { top, nerve }: SuspectPlan) {
    super(world, vehicle, number);
    this.#roads = roads;
    this.#random = random;
    this.#top = top;
    this.#nerve = nerve;
    vehicle.lights.head = true;
  }

  yield(): void {
    this.#yields = true;
    this.vehicle.lights.indicators = 'hazard';
  }

  release(): void {
    this.released = true;
  }

  protected drive(dt: number, around: Around, _: number, away: number): void {
    const { pilot } = this;
    const { route } = pilot;
    if (this.#yields) {
      pilot.stop();
      return;
    }
    this.#wait -= dt;
    if (this.#wait <= 0 && this.#roads.free && (route.count === 0 || pilot.left < SOON || pilot.lost || pilot.tries > 3)) {
      this.#wait = PAUSE;
      pilot.tries = 0;
      this.#plan();
    }
    if (route.count < 2) {
      pilot.stop();
      return;
    }
    pilot.follow(dt, around, away > SAFE ? STROLL : this.#top);
    this.comeBack(dt, around, BACK);
  }

  /** Away from the player, and rather straight on than back. */
  #plan(): void {
    const { pilot, vehicle: { position: { x, y, z } } } = this;
    const from = this.world.get(this.world.player, 'transform')?.position ?? { x, z };
    let least = Infinity;
    for (let i = 0; i < CHOICES; i++) {
      const [angle, far] = [this.#random() * Math.PI * 2, FAR + this.#random() * MORE];
      const [tx, tz] = [x + Math.cos(angle) * far, z + Math.sin(angle) * far];
      if (tx < WEST || tx > EAST || tz < NORTH || tz > SOUTH) continue;
      const cost = (Math.cos(angle) * pilot.fx + Math.sin(angle) * pilot.fz) * -160 - Math.hypot(tx - from.x, tz - from.z) * 0.6;
      if (cost >= least) continue;
      const place = this.#roads.nearest({ x: tx, y, z: tz }, 0, 0, 90);
      if (!place) continue;
      least = cost;
      place.track.at(place.s, this.#spot);
      [this.#goal.x, this.#goal.y, this.#goal.z] = [this.#spot.x, this.#spot.y, this.#spot.z];
    }
    if (least === Infinity || !this.#roads.plan({ x, y, z }, pilot.fx, pilot.fz, this.#goal, pilot.route)) return;
    pilot.route.pace(this.#top, this.#nerve, BRAKING);
  }
}
