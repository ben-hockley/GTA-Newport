import type { System, World } from '../../engine/contracts.ts';
import { guidance } from '../../engine/guidance.ts';
import { people } from '../../engine/people.ts';
import { police } from '../../engine/police.ts';
import { records } from '../../engine/records.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { numberIn, record, saves } from '../../engine/saves.ts';
import { type SoundHandle, sounds } from '../../engine/sounds.ts';
import { gameState } from '../../engine/state.ts';
import { wallet } from '../../engine/wallet.ts';
import { Hunt, rewardOf } from './hunt.ts';
import { notices } from './notices.ts';
import type { Tally } from './screen/tally.ts';
import { minutes, Shift, Whistle } from './shift.ts';
import { markStand } from './stands.ts';

/** Seconds for which the player may be out of the car, such as to shoot. */
const PATIENCE = 45;
/** Seconds between two levels. */
const REST = 4;
/** The way to a suspect is looked for again after so many seconds. */
const AGAIN = 2;

const pounds = (amount: number): string => `£${amount.toLocaleString('en-GB')}`;

/** Chases for money in a police car, each harder than the last. docs/activities.md explains them. */
class Vigilante implements System {
  #world: World | undefined;
  #stage: { readonly tally: Tally; readonly hint: { update(dt: number, offer: string): void; tell(text: string, seconds?: number): void; dispose(): void } } | undefined;
  readonly #whistle = new Whistle('police-car');
  #shift: Shift | undefined;
  #hunt: Hunt | undefined;
  #level = 0;
  #rest = 0;
  #look = 0;
  #lead: (() => void) | undefined;
  /** Ends the time in which the police leave the player alone. */
  #resign: (() => void) | undefined;
  #siren: SoundHandle | undefined;
  // Of this shift.
  #earned = 0;
  // The records.
  #caught = 0;
  #highest = 0;
  #most = 0;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    this.#stop = [
      markStand(world, 'vigilante'),
      gameState.onChange((state) => { if (state !== 'playing' && state !== 'paused') this.#end(); }),
      saves.add('vigilante', {
        read: () => ({ caught: this.#caught, highest: this.#highest, most: this.#most }),
        write: (data) => {
          this.#end();
          const saved = record(data);
          const whole = (value: unknown): number => Math.round(numberIn(value, 0, 1e7, 0));
          [this.#caught, this.#highest, this.#most] = [whole(saved.caught), whole(saved.highest), whole(saved.most)];
        },
      }),
      records.add('vigilante', () => ({
        title: 'Vigilante',
        rows: [['Suspects stopped', String(this.#caught)], ['Highest level', String(this.#highest)], ['Best shift', pounds(this.#most)]],
      })),
    ];
    if (typeof document === 'undefined') return;
    const [{ Tally }, { Hint }] = await Promise.all([import('./screen/tally.ts'), import('../places/screen/hint.ts')]);
    this.#stage = { tally: new Tally(), hint: new Hint() };
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    const at = world?.get(world.player, 'transform')?.position;
    if (!world || !at || gameState.current !== 'playing') return;
    const pressed = this.#whistle.step(dt, world, () => this.#stage?.hint.tell('Hold Z to go after criminals.', 5));
    const shift = this.#shift;
    if (!shift) {
      const { vehicle } = this.#whistle;
      if (!pressed || !vehicle || !people.ready) return;
      this.#shift = Shift.begin('vigilante', vehicle, PATIENCE);
      if (!this.#shift) return;
      this.#resign = police.deputise();
      [this.#earned, this.#level, this.#rest] = [0, 0, 0];
      this.#stage?.hint.tell('', 0);
      return;
    }
    const over = shift.step(dt, world, pressed);
    if (over !== undefined) {
      this.#finish(over);
      return;
    }
    const hunt = this.#hunt;
    if (!hunt) {
      if ((this.#rest -= dt) <= 0) this.#start(world);
      return;
    }
    // Blue lights and the siren, for as long as there is somebody to chase.
    const { lights, position } = shift.vehicle;
    lights.beacons = true;
    this.#siren ??= sounds.play('siren', { at: position, volume: 0.5 });
    this.#siren.move(position);
    const caught = hunt.step(dt, at);
    if (caught > 0) this.#pay(hunt, caught);
    if (hunt.caught === hunt.all) {
      this.#drop();
      this.#rest = REST;
    } else if (hunt.left <= 0) this.#finish('They got away.');
    else if ((this.#look -= dt) <= 0 || caught > 0) {
      const to = hunt.nearest(at);
      // They may still be on their way.
      this.#look = to ? AGAIN : 0;
      this.#lead?.();
      this.#lead = to && guidance.lead(to);
    }
  }

  #start(world: World): void {
    this.#level++;
    this.#hunt = new Hunt(world, this.#level);
    this.#look = 0;
    const { all, left } = this.#hunt;
    notices.replace({ about: 'Vigilante', title: `Level ${String(this.#level)}`, text: `Stop ${all === 1 ? 'the suspect' : `all ${String(all)} suspects`} within ${minutes(left)}. Box them in, wreck their car or pull them out.`, seconds: 4 });
  }

  #pay(hunt: Hunt, caught: number): void {
    this.#caught += caught;
    const isDone = hunt.caught === hunt.all;
    if (!isDone) {
      notices.replace({ about: 'Vigilante', title: 'Stopped', text: `${String(hunt.all - hunt.caught)} to go.`, seconds: 2.5 });
      return;
    }
    const reward = rewardOf(hunt.level);
    this.#earned += reward;
    this.#highest = Math.max(this.#highest, hunt.level);
    this.#most = Math.max(this.#most, this.#earned);
    wallet.earn(reward);
    notices.replace({ about: 'Vigilante', title: pounds(reward), text: `Level ${String(hunt.level)} is done.`, seconds: 3 });
  }

  #drop(): void {
    this.#siren?.stop(0.4);
    this.#siren = undefined;
    if (this.#shift) this.#shift.vehicle.lights.beacons = false;
    this.#lead?.();
    this.#lead = undefined;
    this.#hunt?.end();
    this.#hunt = undefined;
  }

  #finish(why: string): void {
    const text = `${why} You earned ${pounds(this.#earned)}.`;
    this.#end();
    notices.replace({ about: 'Vigilante', title: 'Shift over', text });
  }

  /** Whatever happened, nothing of it is left. */
  #end(): void {
    this.#drop();
    this.#shift?.end();
    this.#shift = undefined;
    this.#resign?.();
    this.#resign = undefined;
  }

  update(dt: number): void {
    const [stage, shift, hunt] = [this.#stage, this.#shift, this.#hunt];
    if (!stage) return;
    stage.hint.update(dt, '');
    if (!shift || gameState.current !== 'playing') {
      stage.tally.show();
      return;
    }
    stage.tally.show([
      ['Level', String(this.#level)],
      ...(hunt ? [['Stopped', `${String(hunt.caught)}/${String(hunt.all)}`], ['Time', minutes(hunt.left)]] as const : []),
      ['Shift', pounds(this.#earned)],
    ], shift.foot);
  }

  dispose(): void {
    this.#end();
    for (const stop of this.#stop) stop();
    this.#stage?.tally.dispose();
    this.#stage?.hint.dispose();
  }
}

// Before the races, so that whoever gives one up does not start work with the same press.
systems.register({ id: 'gameplay/vigilante', order: SystemOrder.gameplay + 43, create: () => new Vigilante() });
