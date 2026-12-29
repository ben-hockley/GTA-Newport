import { actors } from '../../engine/actors.ts';
import type { EntityId, System, World } from '../../engine/contracts.ts';
import { health } from '../../engine/health.ts';
import { people } from '../../engine/people.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { wallet } from '../../engine/wallet.ts';
import { Reactions } from './reactions.ts';
import { type DeathScreen, Respawn } from './respawn.ts';
import { Strikes } from './strikes.ts';
import { VESTS, Vitals } from './vitals.ts';

/** Seconds that people who cannot swim last in the river. */
const DROWN = 5;
/** Someone limp who hits something at more than so many m/s loses so many points for each m/s above it. */
const LANDING = { safe: 7, per: 30 } as const;
const NO_PUSH = { x: 0, y: 0, z: 0 } as const;
const SILENT: DeathScreen = { words: () => undefined, dark: () => undefined, clear: () => undefined };

/** Gives everyone health, hurts whom vehicles hit, and brings the player back. docs/health.md explains it. */
class Health implements System {
  readonly #everyone = new Map<EntityId, Vitals>();
  #world: World | undefined;
  #reactions: Reactions | undefined;
  #strikes: Strikes | undefined;
  #respawn: Respawn | undefined;
  #stop: (() => void)[] = [];
  #announced = false;

  async init(world: World): Promise<void> {
    this.#world = world;
    const reactions = new Reactions(world);
    this.#reactions = reactions;
    this.#strikes = new Strikes(world);
    const add = (entity: EntityId, armour: number): Vitals => {
      const vitals = new Vitals(world, entity, armour, reactions.react);
      this.#everyone.set(entity, vitals);
      world.attach(entity, 'damageable', vitals);
      return vitals;
    };
    const player = add(world.player, 0);
    let screen = SILENT;
    if (typeof document !== 'undefined') {
      const { DeathOverlay } = await import('./screen.ts');
      const overlay = new DeathOverlay();
      screen = overlay;
      this.#stop.push(() => {
        overlay.dispose();
      });
    }
    const respawn = new Respawn(world, player, screen);
    this.#respawn = respawn;
    health.provide({
      heal: (entity, points) => this.#everyone.get(entity)?.heal(points),
      protect: (entity, armour) => this.#everyone.get(entity)?.protect(armour),
    });
    ragdolls.onLand = (entity, speed, point) => {
      if (speed > LANDING.safe) this.#everyone.get(entity)?.applyDamage({ amount: (speed - LANDING.safe) * LANDING.per, type: 'fall', source: null, point, impulse: NO_PUSH });
    };
    this.#stop.push(
      saves.add('health', {
        read: () => ({ health: player.health, armour: player.armour }),
        write: (data) => {
          player.restore(data);
        },
      }),
      people.onCreate(({ entity, role }) => {
        add(entity, VESTS[role] ?? 0);
      }),
      world.events.on('death', ({ entity, cause }) => {
        if (entity === world.player) respawn.begin(cause);
      }),
      () => {
        health.provide(undefined);
        ragdolls.onLand = () => undefined;
      },
    );
  }

  fixedUpdate(dt: number): void {
    this.#reactions?.fixedUpdate(dt);
    this.#strikes?.fixedUpdate(this.#everyone.values());
    for (const [entity, vitals] of this.#everyone) {
      // They were disposed of.
      if (!actors.of(entity) && entity !== this.#world?.player) {
        this.#everyone.delete(entity);
        continue;
      }
      vitals.fixedUpdate(dt);
      this.#drown(vitals, dt);
    }
    this.#respawn?.fixedUpdate(dt);
  }

  #drown(vitals: Vitals, dt: number): void {
    vitals.soaked = vitals.health > 0 && ragdolls.wet(vitals.entity) ? vitals.soaked + dt : 0;
    if (vitals.soaked < DROWN) return;
    const point = this.#world?.get(vitals.entity, 'transform')?.position ?? NO_PUSH;
    vitals.applyDamage({ amount: vitals.maxHealth, type: 'drowning', source: null, point, impulse: NO_PUSH });
  }

  update(): void {
    // The first update, when everyone listens.
    if (this.#announced || !this.#world) return;
    this.#announced = true;
    this.#stop.push(wallet.announce(this.#world.events));
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    for (const entity of this.#everyone.keys()) this.#world?.detach(entity, 'damageable');
    this.#everyone.clear();
  }
}

systems.register({ id: 'gameplay/health', order: SystemOrder.gameplay, create: () => new Health() });
