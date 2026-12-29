/** Runs the views behind the title screen, in the real game. One is up at a time, and the picture is dark in between. */
import type { PerspectiveCamera } from 'three/webgpu';
import type { CameraRig } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { turnOf, type View, VIEWS } from './views.ts';

/** Seconds that a view is up, and that the picture takes to go dark or come back. Also in title.css. */
const [UP, FADE] = [22, 0.8];
/** Seconds of view after which the weather begins to turn. It takes about 25. */
const TURNS = 2;
/** Frames and seconds to draw in the dark after a jump, because the first ones are slow and the light has to settle. */
const [FRAMES, SECONDS] = [4, 0.5];

/** What the show needs from the parts of the game that the interface cannot import. */
export interface Stage {
  readonly camera: CameraRig;
  /** Loads the surroundings of a place, and resolves when they are there. */
  surround(x: number, z: number): Promise<unknown>;
  setTime(hours: number): void;
  /** The weather stays as it is until the next call. */
  setWeather(weather: Weather, atOnce: boolean): void;
  /** Lets the weather change by itself again. A saved game brings its own only then. */
  freeWeather(): void;
}

export class Show {
  readonly #stage: Stage;
  readonly #veil: (dark: boolean) => void;
  readonly #still: boolean;
  readonly #first: number;
  readonly #pop: () => void;
  #turn = 0;
  #view: View | undefined;
  #then: Weather | undefined;
  /** Seconds since the view came up. Undefined while it is loading. */
  #time: number | undefined;
  /** What has been drawn in the dark since then. Undefined once the picture is back. */
  #settled: { frames: number; seconds: number } | undefined;
  #onUp: (() => void) | undefined;
  #stopped = false;
  /** Whatever is on its way for the view. */
  #loading: Promise<unknown> = Promise.resolve();

  /** `veil` makes the picture dark, or brings it back. `still` keeps the camera where it is. */
  constructor(stage: Stage, veil: (dark: boolean) => void, still: boolean, first = Math.floor(Math.random() * VIEWS.length)) {
    this.#stage = stage;
    this.#veil = veil;
    this.#still = still;
    this.#first = first;
    this.#pop = stage.camera.pushView({
      update: (camera, dt) => {
        this.#update(camera, dt);
      },
    });
  }

  /** Resolves when the first view is on screen. */
  start(): Promise<void> {
    return new Promise((resolve) => {
      this.#onUp = resolve;
      this.#load();
    });
  }

  /**
   * Gives the camera back, for good. The time and the player stay as they are until a game is loaded. Resolves when
   * nothing is on its way any more that could get mixed up with that game.
   */
  async stop(): Promise<void> {
    this.#stopped = true;
    this.#pop();
    await this.#loading;
    this.#stage.freeWeather();
  }

  #load(): void {
    const { view, conditions } = turnOf(this.#turn++, this.#first);
    this.#view = view;
    this.#time = undefined;
    this.#then = conditions.then;
    this.#stage.setTime(conditions.hours);
    this.#stage.setWeather(conditions.weather, true);
    const [x, y, z] = view.player;
    teleportPlayer({ x, y, z });
    const [eyeX, , eyeZ] = view.from.eye;
    const ready = (): void => {
      if (this.#stopped) return;
      this.#settled = { frames: 0, seconds: 0 };
      this.#time = 0;
    };
    this.#loading = this.#stage.surround(eyeX, eyeZ).then(ready, (error: unknown) => {
      // Half a view is better than none, and the menu works all the same.
      console.error(error);
      ready();
    });
  }

  #update(camera: PerspectiveCamera, dt: number): void {
    const view = this.#view;
    if (!view) return;
    const time = this.#time;
    this.#place(camera, view, time ?? 0);
    if (time === undefined) return;
    const settled = this.#settled;
    if (settled) {
      settled.frames++;
      settled.seconds += dt;
      if (settled.frames < FRAMES || settled.seconds < SECONDS) return;
      this.#settled = undefined;
      this.#veil(false);
      this.#onUp?.();
      this.#onUp = undefined;
    }
    this.#time = time + dt;
    if (this.#then && this.#time > TURNS) {
      this.#stage.setWeather(this.#then, false);
      this.#then = undefined;
    }
    if (time < UP && this.#time >= UP) this.#veil(true);
    if (this.#time > UP + FADE) this.#load();
  }

  #place(camera: PerspectiveCamera, { from, to, fov }: View, time: number): void {
    const share = this.#still ? 0.5 : Math.min(1, time / (UP + FADE));
    const between = (a: number, b: number): number => a + (b - a) * share;
    camera.fov = fov;
    camera.position.set(between(from.eye[0], to.eye[0]), between(from.eye[1], to.eye[1]), between(from.eye[2], to.eye[2]));
    camera.lookAt(between(from.target[0], to.target[0]), between(from.target[1], to.target[1]), between(from.target[2], to.target[2]));
  }
}
