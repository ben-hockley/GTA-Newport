import { barks } from '../../engine/barks.ts';
import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import type { Talks } from './talk.ts';

/** Gives people something to say. */
class Voices implements System {
  #talks: Talks | undefined;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    // Pages without people have nobody who could talk.
    if (!systems.list().some(({ id }) => id === 'characters/people')) return;
    const [{ Talks }, { Clips }] = await Promise.all([import('./talk.ts'), import('./clips.ts')]);
    const clips = new Clips();
    // Nobody waits for it.
    void clips.load();
    const talks = new Talks(world, clips, Math.random);
    this.#talks = talks;
    const { events } = world;
    this.#stop = [
      events.on('timeChanged', ({ hours }) => { talks.hour = hours; }),
      events.on('weatherChanged', ({ weather }) => { talks.weather = weather; }),
      events.on('death', ({ entity }) => { talks.hush(entity); }),
      events.on('crime', ({ type, offender, victim }) => {
        if (type === 'vehicleTheft' && victim !== null && offender === world.player) talks.say(victim, 'theft');
      }),
    ];
    barks.provide(talks);
  }

  fixedUpdate(dt: number): void {
    this.#talks?.step(dt);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    barks.provide(undefined);
    this.#talks?.dispose();
    this.#talks = undefined;
  }
}

systems.register({ id: 'ai/barks', order: SystemOrder.ai + 5, create: () => new Voices() });
