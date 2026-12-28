import type { Game } from './game.ts';
import { graphics } from './graphics.ts';
import { InputDevices } from './input/devices.ts';
import { menus } from './menus.ts';

/** Esc frees the mouse, which pauses. The same key press must not also end the pause. */
const ESCAPE_GRACE_MS = 300;

/**
 * Connects a started game to the page: devices, window size, pausing and the frame loop.
 * `graphics.renderer` must be ready. If a frame fails, the game stops and `onError` is called.
 */
export function runInBrowser(
  game: Game,
  canvas: HTMLCanvasElement,
  onError: (error: unknown) => void,
): void {
  const { renderer } = graphics;
  const { input, state } = game;
  let lockLostAt = -Infinity;

  const devices = new InputDevices(input, canvas, {
    clicked: () => {
      if (state.current === 'paused') state.set('playing');
      if (state.simulating) devices.lock();
    },
    lockLost: () => {
      // A menu needs the mouse, and has let go of it by itself.
      if (menus.isOpen) return;
      lockLostAt = performance.now();
      state.set('paused');
    },
  });

  const listeners = new AbortController();
  const { signal } = listeners;
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) state.set('paused');
    },
    { signal },
  );

  const resize = (): void => {
    const { camera } = game.camera;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize, { signal });
  resize();

  const unsubscribe = state.onChange((next) => {
    if (next === 'paused') devices.unlock();
  });

  menus.watch((open) => {
    if (open) devices.unlock();
    else if (state.simulating) devices.lock();
  });

  const togglePause = (): void => {
    if (menus.isOpen) {
      menus.back();
      return;
    }
    if (state.set('paused')) return;
    if (performance.now() - lockLostAt < ESCAPE_GRACE_MS) return;
    if (state.current === 'paused' && state.set('playing')) devices.lock();
  };

  const stop = (): void => {
    void renderer.setAnimationLoop(null);
    listeners.abort();
    unsubscribe();
    menus.watch(undefined);
    devices.dispose();
  };

  void renderer.setAnimationLoop((time: number) => {
    try {
      devices.poll();
      game.frame(time);
      // Read here and not from `world.input`, which is blocked while the free camera is in use.
      if (input.pressed('pause')) togglePause();
    } catch (error) {
      // Carrying on would repeat the error 60 times a second.
      stop();
      onError(error);
    }
  });
}
