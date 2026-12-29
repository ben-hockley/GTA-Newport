import type { System, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { graphics } from '../../engine/graphics.ts';
import { lamps } from '../../engine/lamps.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { clock } from '../sky/clock.ts';
import { currentSky } from '../sky/sky.system.ts';
import { Climate, KINDS } from './climate.ts';
import type { Precipitation } from './precipitation.ts';

/** `/?weather=heavyRain` keeps one weather. See docs/weather.md. */
function wantedWeather(): Weather | undefined {
  if (typeof window === 'undefined') return undefined;
  const wanted = new URLSearchParams(window.location.search).get('weather');
  return wanted !== null && wanted in KINDS ? (wanted as Weather) : undefined;
}

let climate = new Climate();

/** The running game's weather, for `src/main.ts` and the folders of `src/render/`. Others listen for `weatherChanged`. */
export function currentClimate(): Climate {
  return climate;
}

/** Changes to a weather at once, and keeps it. */
export function holdWeather(weather: Weather): void {
  climate.set(weather, true);
  climate.held = true;
  currentSky()?.setWeather(weather, true);
}

/** Decides what the weather is, and tells everyone. */
class WeatherSystem implements System {
  #world: World | undefined;
  #total = 0;
  #stop: (() => void) | undefined;

  init(world: World): void {
    this.#world = world;
    const wanted = wantedWeather();
    climate = new Climate(wanted);
    climate.held = wanted !== undefined;
    this.#total = clock.total;
    this.#stop = saves.add('weather', {
      read: () => climate.saved,
      write: (data) => {
        climate.restore(data);
        // The clock may have been put back, or far ahead.
        this.#total = clock.total;
        currentSky()?.setWeather(climate.weather, true);
      },
    });
  }

  fixedUpdate(): void {
    // By the game's clock, so that a night's sleep dries the streets.
    climate.advance(clock.total - this.#total);
    this.#total = clock.total;
    const news = climate.news();
    if (news) this.#world?.events.emit('weatherChanged', news);
  }

  dispose(): void {
    this.#stop?.();
    this.#world = undefined;
  }
}

/** Draws the rain. */
class WeatherView implements System {
  #world: World | undefined;
  #precipitation: Precipitation | undefined;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    // Loaded here so that importing this file stays quick: it brings in most of three.js.
    const { Precipitation } = await import('./precipitation.ts');
    const precipitation = new Precipitation(graphics.renderer, world.scene);
    this.#precipitation = precipitation;
    const refresh = (): void => {
      precipitation.refresh();
    };
    this.#stop = [world.events.on('chunkLoaded', refresh), world.events.on('chunkUnloaded', refresh)];
  }

  update(dt: number): void {
    const world = this.#world;
    if (world) this.#precipitation?.update(world.camera.camera, climate, lamps.all, currentSky()?.darkness ?? 0, dt);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#precipitation?.dispose();
  }
}

// Right after the clock, whose time it follows.
systems.register({ id: 'render/weather', order: SystemOrder.world + 1, create: () => new WeatherSystem() });
// After the sky and everything that is drawn, and before the picture.
systems.register({ id: 'render/weather-view', order: SystemOrder.render + 15, create: () => new WeatherView() });
