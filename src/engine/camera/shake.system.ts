import type { System, World } from '../contracts.ts';
import { SystemOrder, systems } from '../registry.ts';

/** Explosions are felt up to this many times as far as they do damage. */
const FELT = 6;
/** Health points of a blow that shakes the camera as hard as it can. */
const WORST = 80;

/** Shakes the camera when something big happens near it or to the player. */
class Shake implements System {
  #stop: (() => void)[] = [];

  init({ events, camera, player }: World): void {
    this.#stop = [
      events.on('explosion', ({ position, radius }) => {
        const eye = camera.camera.position;
        const distance = Math.hypot(position.x - eye.x, position.y - eye.y, position.z - eye.z);
        const strength = 1 - distance / Math.max(1, radius * FELT);
        if (strength > 0) camera.shake(strength, 0.4 + 0.6 * strength);
      }),
      events.on('damage', ({ target, healthLost }) => {
        if (target === player) camera.shake(Math.min(1, 0.15 + healthLost / WORST), 0.3);
      }),
    ];
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
  }
}

systems.register({ id: 'engine/shake', order: SystemOrder.camera, create: () => new Shake() });
