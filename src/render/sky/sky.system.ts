import type { System, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { graphics } from '../../engine/graphics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { numberIn, record, saves } from '../../engine/saves.ts';
import { time } from '../../engine/time.ts';
import { WEATHER_LOOKS } from './look.ts';
import { clock, SEASONS, type Season } from './clock.ts';
import type { Sky } from './sky.ts';

/** Keeps the time. */
class Timekeeper implements System {
  #stop: (() => void) | undefined;

  init({ events }: World): void {
    readAddress();
    clock.connect(events);
    time.provide(clock);
    this.#stop = saves.add('clock', {
      read: () => ({ day: clock.day, hours: clock.hours }),
      write: (data) => {
        const { day, hours } = record(data);
        clock.set(numberIn(hours, 0, 23.999, clock.hours), Math.floor(numberIn(day, 0, 1e6, clock.day)));
      },
    });
  }

  fixedUpdate(dt: number): void {
    clock.advance(dt);
  }

  dispose(): void {
    this.#stop?.();
    clock.connect(undefined);
    time.provide(undefined);
  }
}

/** `/?time=17:30&season=summer&day-minutes=4`, to see another hour without waiting for it. See docs/sky.md. */
function readAddress(): void {
  if (typeof window === 'undefined') return;
  const query = new URLSearchParams(window.location.search);
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(query.get('time') ?? '') ?? [];
  if (hours !== undefined && minutes !== undefined) clock.set(Number(hours) + Number(minutes) / 60);
  const season = query.get('season');
  if (season !== null && season in SEASONS) clock.season = season as Season;
  const length = Number(query.get('day-minutes'));
  if (length > 0) clock.dayMinutes = length;
}

let sky: Sky | undefined;

/** The running game's sky, for the shot tool and the lighting pipeline. */
export function currentSky(): Sky | undefined {
  return sky;
}

/** Draws the sky and lights the scene. */
class SkySystem implements System {
  #unsubscribe: (() => void) | undefined;

  async init({ scene, events }: World): Promise<void> {
    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const { Sky } = await import('./sky.ts');
    const created = new Sky(graphics.renderer, scene, clock);
    sky = created;
    const wanted = new URLSearchParams(window.location.search).get('weather');
    if (wanted !== null && wanted in WEATHER_LOOKS) created.setWeather(wanted as Weather, true);
    this.#unsubscribe = events.on('weatherChanged', ({ weather }: { weather: Weather }) => {
      created.setWeather(weather);
    });
  }

  update(dt: number): void {
    sky?.update(dt);
  }

  dispose(): void {
    this.#unsubscribe?.();
    sky?.dispose();
    sky = undefined;
  }
}

systems.register({ id: 'render/clock', order: SystemOrder.world, create: () => new Timekeeper() });
systems.register({ id: 'render/sky', order: SystemOrder.render, create: () => new SkySystem() });
