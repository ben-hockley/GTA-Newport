/** A race with real rivals, traffic and streets, and someone who drives for the player. */
import '../../../src/ai/racing/racing.system.ts';
import '../../../src/gameplay/activities/races.system.ts';
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Cars } from '../../../src/ai/crowd/cars.ts';
import { type Around, Pilot } from '../../../src/ai/police/pilot.ts';
import { perception } from '../../../src/ai/perception/perception.ts';
import type { InputAction } from '../../../src/engine/contracts.ts';
import { guidance } from '../../../src/engine/guidance.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { racing } from '../../../src/engine/racing.ts';
import type { Vehicle } from '../../../src/engine/vehicles.ts';
import { type Course, COURSES } from '../../../src/gameplay/activities/courses.ts';
import { running } from '../../../src/gameplay/activities/running.ts';
import { PoliceTown } from '../../ai/police/town.ts';

export class Circuit {
  readonly town: PoliceTown;
  readonly course: Course;
  readonly car: Vehicle;
  readonly pilot: Pilot;
  readonly #cars = new Cars();
  readonly #top: number;
  #press: InputAction | undefined;
  hold: InputAction | undefined;
  /** Nobody else is about, so the driver keeps to the line. */
  alone = false;

  private constructor(town: PoliceTown, course: Course, model: string, top: number, nerve: number) {
    this.town = town;
    this.course = course;
    this.#top = top;
    const [at, way] = [course.at(course.start), course.wayAt(course.start)];
    this.car = town.fleet.spawn(model, { x: at.x, y: at.y + 0.05, z: at.z }, Math.atan2(way.x, -way.z));
    town.car = this.car;
    town.board(this.car);
    this.pilot = new Pilot(this.car, 1);
    for (const { x, y, z } of course.line) this.pilot.route.add(x, y, z);
    this.pilot.route.pace(top, nerve, 4);
    Object.assign(town.world.input, { pressed: (action: InputAction) => action === this.#press, held: (action: InputAction) => action === this.hold });
  }

  /** In the light at the start of a course. `top` is in m/s and `nerve` in m/s² to the side. */
  static async open(id: string, { model = 'sports', top = 40, nerve = 6, traffic = true, city = undefined as PhysicsWorld | undefined } = {}): Promise<Circuit> {
    const course = COURSES.find((each) => each.id === id);
    if (!course) throw new Error(`There is no race ${id}`);
    const { x, z } = course.at(course.start);
    return new Circuit(await PoliceTown.open(x, z, traffic, city), course, model, top, nerve);
  }

  /** What a race has put into the world, and what it holds back. */
  get traces(): { rivals: number; goals: number; running: string | undefined; guided: boolean; traffic: number } {
    const found = { rivals: 0, goals: 0, running: running.id, guided: guidance.goal !== undefined, traffic: racing.traffic };
    this.town.world.each('mapMarker', ({ kind }) => {
      if (kind === 'enemy') found.rivals++;
      if (kind === 'objective') found.goals++;
    });
    return found;
  }

  /** Presses the button in the light. */
  async enter(): Promise<void> {
    await this.town.run(0.5, () => false);
    this.#press = 'interact';
    this.town.step();
    this.#press = undefined;
  }

  /** Steers and brakes for one step. */
  drive(): void {
    const { pilot, car, town } = this;
    pilot.feel();
    town.look = Math.atan2(pilot.fx, -pilot.fz);
    this.#cars.look(town.world, car.position, 90);
    const around: Around = { cars: this.alone ? [] : this.#cars.near, walkers: [], walking: 0, blocked: (from, to) => !perception.clear(from, to) };
    pilot.follow(FIXED_STEP, around, this.#top);
    const back = pilot.lost ? pilot.route.points[Math.min(pilot.route.count - 1, pilot.route.at + 2)] : undefined;
    if (back) pilot.aim(FIXED_STEP, around, back.x, back.z, 7);
  }
}
