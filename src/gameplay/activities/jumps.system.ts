import RAPIER, { type Collider } from '@dimforge/rapier3d-compat';
import type { EntityId, System, World } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { pace } from '../../engine/pace.ts';
import { records } from '../../engine/records.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { gameState } from '../../engine/state.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import { JumpBook } from './book.ts';
import { JumpView } from './jump-view.ts';
import { Flight, HEIGHT, type Jump, JUMPS, type Outcome, solidOf } from './jumps.ts';
import { medalOfJump, nextJump } from './medals.ts';
import { notices } from './notices.ts';
import type { Ramps } from './ramps.ts';
import { drivenBy } from './wheel.ts';

/** Pounds for the first jump at a place, for a longer one there, and for all of them. */
export const [FIRST, FURTHER, EVERY] = [500, 100, 15_000];
/** How slow the world is meanwhile. */
const SLOW = 0.4;

const metresOf = (metres: number): string => `${metres.toFixed(1)} m`;
const pounds = (amount: number): string => `£${amount.toLocaleString('en-GB')}`;

/** The stunt jumps. docs/activities.md explains them. */
class Jumps implements System {
  #world: World | undefined;
  readonly #book = new JumpBook(JUMPS.map(({ id }) => id));
  readonly #flight = new Flight();
  readonly #ball = new RAPIER.Ball(JumpView.room);
  #vehicle: Vehicle | undefined;
  #colliders: Collider[] = [];
  readonly #markers: EntityId[] = [];
  #ramps: Ramps | undefined;
  /** Ends the slow motion and the view from the side. */
  #normal: (() => void) | undefined;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const book = this.#book;
    for (const jump of JUMPS) {
      if (!jump.built) {
        const { points, index } = solidOf(jump);
        const solid = RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static'));
        this.#colliders.push(world.physics.createCollider(solid));
      }
      const marker = world.createEntity();
      this.#markers.push(marker);
      world.attach(marker, 'mapMarker', {
        kind: 'jump',
        label: `Stunt jump: ${jump.name}`,
        get description() {
          const best = book.best(jump.id);
          return best === undefined ? `Take a fast car over the ramp and land on your wheels. ${nextJump(best, jump.medals)}` : `Your longest jump here is ${metresOf(best)}. ${nextJump(best, jump.medals)}`.trimEnd();
        },
        get medal() {
          return medalOfJump(book.best(jump.id), jump.medals);
        },
        position: { x: jump.x, y: jump.lip + HEIGHT, z: jump.z },
      });
    }
    this.#stop = [
      gameState.onChange((state) => {
        if (state !== 'playing' && state !== 'paused') this.#end();
      }),
      saves.add('jumps', {
        read: () => book.saved,
        write: (data) => {
          this.#end();
          book.restore(data);
        },
      }),
      records.add('jumps', () => ({
        title: 'Stunt jumps',
        text: `${String(book.done)} of ${String(book.all)} done. The map shows where they are.`,
        rows: JUMPS.map(({ id, name, medals }) => {
          const best = book.best(id);
          const medal = medalOfJump(best, medals);
          return [name, best === undefined ? 'Not yet' : `${metresOf(best)}${medal === 'none' ? '' : `, ${medal}`}`] as const;
        }),
      })),
    ];
    if (typeof document === 'undefined') return;
    const { Ramps } = await import('./ramps.ts');
    this.#ramps = await Ramps.build(JUMPS.filter(({ built }) => !built));
    world.scene.add(this.#ramps.object);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    const vehicle = drivenBy(world);
    if (vehicle !== this.#vehicle) this.#end();
    this.#vehicle = vehicle;
    if (!vehicle) return;
    const was = this.#flight.jump;
    const outcome = this.#flight.step(dt, vehicle);
    const jump = this.#flight.jump;
    if (jump && !was) this.#begin(world, jump, vehicle);
    else if (!jump && was) this.#back();
    if (outcome) this.#tell(outcome);
  }

  update(): void {
    if (this.#world) this.#ramps?.update(this.#world.camera.camera.position);
  }

  #begin(world: World, jump: Jump, vehicle: Vehicle): void {
    this.#back();
    const normal = pace.slow(SLOW);
    const view = JumpView.of(world, jump, vehicle, this.#ball);
    const leave = view && world.camera.pushView(view);
    this.#normal = () => {
      normal();
      leave?.();
    };
  }

  #back(): void {
    this.#normal?.();
    this.#normal = undefined;
  }

  #end(): void {
    this.#flight.cancel();
    this.#back();
  }

  #tell(outcome: Outcome): void {
    const { name, id, medals } = outcome.jump;
    if (outcome.kind === 'crashed') {
      notices.say({ about: 'Stunt jump', title: 'Wrong way up', text: 'It only counts if you land on your wheels.' });
      return;
    }
    const { metres } = outcome;
    const before = this.#book.best(id);
    const news = this.#book.add(id, metres);
    if (news === 'nothing') {
      notices.say({ about: 'Stunt jump', title: metresOf(metres), text: `Your best here is ${metresOf(before ?? 0)}. ${nextJump(before, medals)}`.trimEnd() });
      return;
    }
    const reward = news === 'first' ? FIRST : FURTHER;
    wallet.earn(reward);
    const text = news === 'first' ? `${name}. Jump ${String(this.#book.done)} of ${String(this.#book.all)}, and ${pounds(reward)}.` : `A new record. It was ${metresOf(before ?? 0)}. You earn ${pounds(reward)}.`;
    const medal = medalOfJump(metres, medals);
    const won = medal !== medalOfJump(before, medals) ? `, ${medal}` : '';
    notices.say({ about: 'Stunt jump', title: `${metresOf(metres)}${won}`, text: `${text} ${nextJump(metres, medals)}`.trimEnd() });
    if (news !== 'first' || this.#book.done < this.#book.all) return;
    wallet.earn(EVERY);
    notices.say({ about: 'Stunt jumps', title: 'All fifteen', text: `Nobody in Port City has flown further without wings. You earn ${pounds(EVERY)}.`, seconds: 7 });
  }

  dispose(): void {
    this.#end();
    for (const stop of this.#stop) stop();
    for (const collider of this.#colliders) this.#world?.physics.removeCollider(collider, false);
    this.#colliders = [];
    for (const marker of this.#markers) this.#world?.destroyEntity(marker);
    this.#ramps?.dispose();
  }
}

// After the places, which take someone out of the car.
systems.register({ id: 'gameplay/jumps', order: SystemOrder.gameplay + 50, create: () => new Jumps() });
