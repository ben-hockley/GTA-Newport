import { Vector3 } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';

const MODELS = ['saloon', 'hatchback', 'van', 'hatchback', 'saloon', 'hatchback', 'saloon', 'hatchback'] as const;
/** Metres from the player to the first row. */
const AWAY = 11;
/** Seconds in the street before the first car goes off, and how long is measured from then. */
const [WAIT, MEASURED] = [10, 8];

const at = new Vector3();

/** Eight cars blow up in front of the player, one after another, and the frame rate is written down. Never in the normal game. */
class Demo implements System {
  #world: World | undefined;
  readonly #cars: Vehicle[] = [];
  readonly #frames: number[] = [];
  readonly #note = document.createElement('p');
  #time = 0;
  #explosions = 0;
  #last = 0;
  #stop: (() => void) | undefined;

  init(world: World): void {
    this.#world = world;
    this.#stop = world.events.on('explosion', () => { this.#explosions++; });
    this.#note.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);margin:0;padding:10px 16px;background:#000c;color:#fff;font:16px/1.4 sans-serif;z-index:50;text-align:center';
    document.body.append(this.#note);
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    const player = world?.get(world.player, 'transform')?.position;
    if (!world || !player) return;
    const before = this.#time;
    this.#time += dt;
    if (before < 2 && this.#time >= 2) {
      // North of the player, in two rows.
      MODELS.forEach((model, i) => {
        at.set(player.x + (i % 4) * 2.9 - 4.35, player.y, player.z - AWAY - (i < 4 ? 0 : 6));
        this.#cars.push(vehicles.spawn(model, at, i < 4 ? 0 : Math.PI));
      });
    }
    const [first] = this.#cars;
    if (before < WAIT && this.#time >= WAIT && first) {
      at.copy(first.position).setY(first.position.y + 0.7);
      world.get(first.entity, 'damageable')?.applyDamage({ amount: 400, type: 'explosion', source: null, point: at, impulse: { x: 0, y: 0, z: 0 } });
    }
  }

  update(): void {
    const now = performance.now();
    const running = this.#time >= WAIT && this.#time < WAIT + MEASURED;
    if (running && this.#last > 0) this.#frames.push(now - this.#last);
    this.#last = now;
    if (this.#time < WAIT) this.#note.textContent = `Eight cars explode in ${String(Math.ceil(WAIT - this.#time))} s. Stay where you are.`;
    else if (running) this.#note.textContent = 'Measuring…';
    else if (this.#frames.length > 0) {
      const sorted = this.#frames.toSorted((a, b) => b - a);
      const worst = sorted.slice(0, Math.max(1, Math.floor(sorted.length / 100)));
      const fps = (values: readonly number[]): string => (1000 / (values.reduce((sum, value) => sum + value, 0) / values.length)).toFixed(1);
      this.#note.textContent = `${String(this.#explosions)} explosions: ${fps(sorted)} fps on average, ${fps(worst)} fps in the slowest 1% of frames, at ${String(window.innerWidth)} × ${String(window.innerHeight)}.`;
      this.#frames.length = 0;
    }
  }

  dispose(): void {
    this.#stop?.();
    this.#note.remove();
    for (const car of this.#cars) vehicles.remove(car.entity);
  }
}

// The tests load every system without a page.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('blast-demo')) {
  systems.register({ id: 'vehicles/damage-demo', order: SystemOrder.ai, create: () => new Demo() });
}
