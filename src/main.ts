import { WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../tools/shot/expose.ts';
import type { CameraPose } from '../tools/shot/pose.ts';
import { crowd } from './ai/crowd/index.ts';
import { installOverlay } from './dev/overlay.ts';
import { runInBrowser } from './engine/browser.ts';
import { Game } from './engine/game.ts';
import { graphics } from './engine/graphics.ts';
import { loadSystems, systems } from './engine/registry.ts';
import { saves } from './engine/saves.ts';
import { settings } from './engine/settings.ts';
import { gameState, type GameState } from './engine/state.ts';
import { isTrial } from './gameplay/save/address.ts';
import { clock } from './render/sky/clock.ts';
import { holdWeather } from './render/weather/weather.system.ts';
import { measurePreset } from './ui/settings/benchmark.ts';
import { FIELDS } from './ui/settings/fields.ts';
import { preferences } from './ui/settings/preferences.ts';
import { loadingScreen } from './ui/title/loading-screen.ts';
import { streaming } from './world/streaming/index.ts';

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`index.html has no ${selector}`);
  return element;
}

async function createRenderer(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
  // WebGPURenderer would silently fall back to WebGL2, which the game does not support.
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) {
    throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  }

  // No multisampling: the picture is drawn into textures first, and upscaling smooths the edges.
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  return renderer;
}

const query = new URLSearchParams(window.location.search);

/** What the player has set, and `/?graphics=low` for this once. Returns whether nobody has chosen a preset yet. */
function readSettings(): boolean {
  preferences.load();
  const wanted = query.get('graphics');
  if (wanted === 'low' || wanted === 'medium' || wanted === 'high') {
    settings.graphics.preset = wanted;
    return false;
  }
  // The shot and bench tools must draw the same everywhere.
  return !preferences.hasPreset && !navigator.webdriver;
}

/** The first time, behind the loading screen. */
async function choosePreset(): Promise<void> {
  const preset = await measurePreset();
  const field = FIELDS.find(({ id }) => id === 'preset');
  if (field) preferences.set(field, preset);
}

/** Goes on with the latest game, if there is one. The title screen (#56) will ask first. */
async function carryOn(): Promise<void> {
  if (isTrial(query)) return;
  try {
    const [latest] = (await saves.games?.list()) ?? [];
    if (latest) await saves.games?.load(latest.slot);
  } catch (error) {
    // A new game is better than none.
    console.error(error);
  }
}

/** Where the city loads first. The player's own camera takes over once they are on their feet. */
function placeCamera({ camera: { camera } }: Game): void {
  camera.far = 6000;
  camera.updateProjectionMatrix();
  camera.position.set(0, 7, 17);
  camera.lookAt(0, 1, -20);
}

/** For the shot and bench tools: keeps the camera at a pose until the next one. */
function holdCamera({ camera: rig }: Game): (pose: CameraPose) => void {
  let release: (() => void) | undefined;
  return ({ position, target, fov = 60 }) => {
    release?.();
    release = rig.pushView({
      update(camera) {
        camera.position.set(...position);
        camera.lookAt(...target);
        camera.fov = fov;
      },
    });
  };
}

function nextFrame(): Promise<unknown> {
  return new Promise(requestAnimationFrame);
}

async function start(canvas: HTMLCanvasElement): Promise<void> {
  graphics.renderer = await createRenderer(canvas);
  const isNew = readSettings();
  await loadSystems();
  const game = new Game({ systems: systems.list() });
  placeCamera(game);
  const [{ lightStreets }] = await Promise.all([import('./street-lamps.ts'), game.start()]);
  await lightStreets();
  installOverlay(game);
  runInBrowser(game, canvas, showError);
  const surround = (x: number, z: number): Promise<unknown> => Promise.all([streaming.arrive(x, z), crowd.arrive(x, z)]);
  saves.prepare = surround;
  const hold = holdCamera(game);
  exposeGame({
    renderer: graphics.renderer,
    teleport: async (pose) => {
      hold(pose);
      const [x, , z] = pose.position;
      await surround(x, z);
    },
    look: hold,
    setTime: (hours) => {
      clock.set(hours);
    },
    setWeather: holdWeather,
  });
  // Drawing the first frame can take a while, and it is on the screen only when the next one begins.
  await nextFrame();
  await nextFrame();
  await carryOn();
  if (isNew) await choosePreset();
  loadingScreen.hide();
  describe(gameState.current);
}

const status = find('#status', HTMLParagraphElement);
/** An error message stays. */
let failed = false;

function showError(error: unknown): void {
  console.error(error);
  failed = true;
  loadingScreen.fail();
  status.textContent = error instanceof Error ? error.message : String(error);
  status.hidden = false;
}

// Out of the way once the player has clicked into the game.
document.addEventListener('pointerlockchange', () => {
  status.hidden = document.pointerLockElement !== null;
});

/** Says in the corner what to do next. */
function describe(state: GameState): void {
  if (failed || loadingScreen.isUp) return;
  if (state === 'playing') {
    status.textContent = 'Click to play. W A S D to walk, Shift to run, Space to jump and climb.';
  } else if (state === 'paused') {
    status.textContent = 'Paused. Click the game or press Esc to carry on.';
  }
}
gameState.onChange(describe);

try {
  await start(find('#game', HTMLCanvasElement));
} catch (error) {
  showError(error);
}
