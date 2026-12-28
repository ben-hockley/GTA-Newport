/// <reference types="vite/client" />
import { actors } from '../../engine/actors.ts';
import type { EntityId, System, Vec3, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { people, type PersonRole } from '../../engine/people.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { sounds } from '../../engine/sounds.ts';
import { gameState } from '../../engine/state.ts';
import { time } from '../../engine/time.ts';
import { wallet } from '../../engine/wallet.ts';
import { CashOnGround, type HidingPlace, MOST_DROPS } from './cash.ts';
import { purseOf } from './loot.ts';
import type { NotesMesh } from './notes.ts';
import { tills } from './tills.ts';

/** Marked places of every district: quiet ones that one finds by looking around. */
const SPAWNS = import.meta.glob<readonly HidingPlace[]>('../../../data/districts/*/spots.json', { eager: true, import: 'spawns' });
/** The player starts, wakes up, sleeps or is let go here, and would walk into it. */
const BUSY: ReadonlySet<string> = new Set(['old-green', 'westgate-square', 'royal-gwent-hospital', 'celtic-doors']);
export const HIDING_PLACES: readonly HidingPlace[] = Object.values(SPAWNS).flatMap((spawns) => spawns.filter(({ id }) => !BUSY.has(id)));

const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
/** Metres from which money is drawn, and that the camera moves before that is worked out again. */
const [FAR, MOVED] = [70, 8];

const isRecord = (data: unknown): data is Record<string, unknown> => typeof data === 'object' && data !== null && !Array.isArray(data);

/** Money that lies about, and what there is to save of it. docs/economy.md explains it. */
class Economy implements System {
  #world: World | undefined;
  readonly #cash = new CashOnGround(HIDING_PLACES);
  /** What everyone does who still has their money. Nobody drops it twice. */
  readonly #roles = new Map<EntityId, PersonRole>();
  #steps = 0;
  #notes: NotesMesh | undefined;
  readonly #hit = new CastHit();
  readonly #from = { x: 0, y: 0, z: 0 };
  readonly #shown = { version: -1, x: NaN, z: NaN, hour: -1 };
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    this.#stop = [
      people.onCreate(({ entity, role }) => {
        this.#roles.set(entity, role);
      }),
      world.events.on('death', ({ entity, cause, position }) => {
        const role = this.#roles.get(entity);
        if (role && this.#roles.delete(entity)) this.#drop(world, position, purseOf(entity, role, cause), entity);
      }),
      saves.add('money', {
        read: () => wallet.balance,
        write: (data) => {
          if (typeof data === 'number') wallet.restore(data);
        },
      }),
      saves.add('cash', {
        read: () => ({ taken: this.#cash.taken, tills: tills.shut }),
        write: (data) => {
          if (!isRecord(data)) return;
          this.#cash.restore(isRecord(data.taken) ? data.taken : {});
          tills.restore(isRecord(data.tills) ? data.tills : {});
        },
      }),
    ];
    if (typeof document === 'undefined') return;
    // `/?money=5000`, to try the shops.
    const start = Number(new URLSearchParams(window.location.search).get('money') ?? NaN);
    if (start >= 0) wallet.restore(start);
    const { NotesMesh } = await import('./notes.ts');
    this.#notes = new NotesMesh(MOST_DROPS + HIDING_PLACES.length);
    world.scene.add(this.#notes.mesh);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    this.#cash.step(dt);
    // Those who have left the city.
    if (++this.#steps % 1800 === 0) for (const entity of this.#roles.keys()) if (!actors.of(entity)) this.#roles.delete(entity);
    const player = actors.of(world.player);
    if (!player || player.held || gameState.current !== 'playing') return;
    const pounds = this.#cash.take(player.feet, time.total);
    if (pounds === 0) return;
    wallet.earn(pounds);
    sounds.play('shell-case', { volume: 0.8, rate: 0.7 });
  }

  update(): void {
    const [world, notes, shown] = [this.#world, this.#notes, this.#shown];
    if (!world || !notes) return;
    const { x, z } = world.camera.camera.position;
    const hour = Math.floor(time.total);
    if (shown.version === this.#cash.version && shown.hour === hour && Math.abs(x - shown.x) < MOVED && Math.abs(z - shown.z) < MOVED) return;
    shown.version = this.#cash.version;
    shown.hour = hour;
    shown.x = x;
    shown.z = z;
    notes.show(this.#cash.all(time.total), shown, FAR + MOVED);
  }

  #drop({ physics }: World, { x, y, z }: Readonly<Vec3>, pounds: number, seed: number): void {
    if (pounds === 0) return;
    const [from, turn] = [this.#from, seed * 2.4];
    from.x = x + Math.sin(turn) * 0.6;
    from.y = y + 1;
    from.z = z + Math.cos(turn) * 0.6;
    if (castRay(physics, from, DOWN, 30, GROUND, this.#hit)) this.#cash.drop(this.#hit.point, pounds, turn);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#notes?.dispose();
  }
}

// After health, which says who has died.
systems.register({ id: 'gameplay/economy', order: SystemOrder.gameplay + 30, create: () => new Economy() });
