/**
 * Takes charge of the page's animation frames, and of its clock when `frozen`, before any game code
 * runs. Playwright copies `installFrames` into the page as text, so it must not use anything
 * from outside its own body.
 */

export interface FrameControl {
  /** Called around all of a frame's callbacks. For the benchmark. */
  before: ((now: number) => void) | null;
  after: ((now: number) => void) | null;
  /** True once `hold` has been called: frames are then drawn only by `step` and `capture`. */
  readonly held: boolean;
  /** Stops the browser from drawing frames, and restarts `Math.random` from the seed. */
  hold(): void;
  /** Draws `count` frames, each 1/60 s after the last. */
  step(count: number): Promise<void>;
  /**
   * Steps, and returns the last frame as a PNG data URL. A WebGPU canvas can be read only in the
   * same task that drew it: later it is blank.
   */
  capture(count: number, canvas: HTMLCanvasElement): Promise<string>;
}

declare global {
  interface Window {
    __frames?: FrameControl;
  }
}

export function installFrames({ frozen, seed }: { frozen: boolean; seed: number }): void {
  const FRAME_MS = 1000 / 60;
  const realRequest = window.requestAnimationFrame.bind(window);
  const callbacks = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  let requested = false;
  let held = false;
  let virtualNow = 1000;

  const run = (now: number): void => {
    control.before?.(now);
    // Callbacks added while running belong to the next frame. Cancelled ones must not run.
    for (const [id, callback] of [...callbacks]) {
      if (!callbacks.delete(id)) continue;
      try {
        callback(now);
      } catch (error) {
        reportError(error);
      }
    }
    control.after?.(now);
  };

  const request = (): void => {
    if (requested || held) return;
    requested = true;
    realRequest((now) => {
      requested = false;
      if (held) return;
      run(frozen ? virtualNow : now);
    });
  };

  window.requestAnimationFrame = (callback) => {
    const id = nextId++;
    callbacks.set(id, callback);
    request();
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    callbacks.delete(id);
  };

  let restartRandom = (): void => undefined;

  if (frozen) {
    const RealDate = Date;
    const epoch = RealDate.UTC(2026, 5, 21, 12);
    performance.now = () => virtualNow;
    window.Date = new Proxy(RealDate, {
      construct: (target, args: unknown[], newTarget) =>
        Reflect.construct(target, args.length > 0 ? args : [epoch + virtualNow], newTarget) as Date,
      get: (target, key, receiver) =>
        key === 'now' ? () => epoch + virtualNow : (Reflect.get(target, key, receiver) as unknown),
    });

    // mulberry32
    let state = seed;
    restartRandom = () => {
      state = seed;
    };
    Math.random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const stepOnce = (): void => {
    virtualNow += FRAME_MS;
    run(virtualNow);
  };
  // Lets promises, workers and the GPU process move on between frames.
  const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  const control: FrameControl = {
    before: null,
    after: null,
    get held() {
      return held;
    },
    hold() {
      if (!frozen) throw new Error('Only a frozen page can be held');
      held = true;
      restartRandom();
    },
    async step(count) {
      for (let i = 0; i < count; i++) {
        stepOnce();
        await breathe();
      }
    },
    async capture(count, canvas) {
      await control.step(count - 1);
      stepOnce();
      return canvas.toDataURL('image/png');
    },
  };
  window.__frames = control;
}
