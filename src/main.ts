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
import { currentSky } from './render/sky/sky.system.ts';
import { currentClimate, holdWeather } from './render/weather/weather.system.ts';
import { measurePreset } from './ui/settings/benchmark.ts';
import { FIELDS } from './ui/settings/fields.ts';
import { preferences } from './ui/settings/preferences.ts';
import { exit } from './ui/title/exit.ts';
import { loadingScreen } from './ui/title/loading-screen.ts';
import { noGraphics } from './ui/title/problem.ts';
import { streaming } from './world/streaming/index.ts';

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`index.html has no ${selector}`);
  return element;
}

async function createRenderer(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
  // WebGPURenderer would silently fall back to WebGL2, which the game does not support.
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw noGraphics('gpu' in navigator, window.isSecureContext);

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

/** The shot and bench tools need the game itself, and so does an address that tries something out, such as `?wanted=2`. */
const skipsTitle = navigator.webdriver || isTrial(query);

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

/** The title screen, over the running game, or over a new one after `begin`. Resolves when there is something to see. */
async function openTitle({ camera, world }: Game, surround: (x: number, z: number) => Promise<unknown>, begin?: () => Promise<void>): Promise<void> {
  // First, so that nothing comes between the new game and the title screen.
  const { TitleScreen, whenStanding } = await import('./ui/title/title-screen.ts');
  isTitleUp = true;
  await begin?.();
  await new Promise<void>((resolve, reject) => {
    whenStanding(world, () => {
      const title = new TitleScreen({
        camera,
        surround,
        setTime: (hours) => {
          clock.set(hours);
        },
        setWeather: (weather, atOnce) => {
          const climate = currentClimate();
          climate.set(weather, atOnce);
          // Or it would turn by itself when the clock jumps.
          climate.held = true;
          if (atOnce) currentSky()?.setWeather(weather, true);
        },
        freeWeather: () => {
          currentClimate().held = false;
        },
      }, () => {
        isTitleUp = false;
        describe(gameState.current);
      });
      title.open().then(resolve, reject);
    });
  });
}

/** For the Exit game button. */
function leaveGame(game: Game, surround: (x: number, z: number) => Promise<unknown>): void {
  if (isTrial(query)) {
    // The game behind that title would not save by itself either.
    const lasting = new URLSearchParams([...query].filter(([name, value]) => !isTrial(new URLSearchParams([[name, value]]))));
    window.location.href = `${window.location.pathname}?${lasting.toString()}`;
    return;
  }
  // It says what to do in a game.
  status.textContent = '';
  // A new game takes the player out of whatever they are in, and there is nothing of the old one behind the title.
  openTitle(game, surround, async () => saves.games?.begin()).catch(showError);
}

async function start(canvas: HTMLCanvasElement): Promise<void> {
  const { progress } = loadingScreen;
  progress.begin('renderer');
  graphics.renderer = await createRenderer(canvas);
  const isNew = readSettings();
  progress.begin('code');
  await loadSystems();
  const definitions = systems.list();
  progress.plan(['page', 'renderer', 'code', ...definitions.map(({ id }) => id), 'lamps', 'picture', ...(isNew ? ['preset'] : []), ...(skipsTitle ? [] : ['title'])]);
  // They start one after the other, so each one that is made means that the one before it is ready.
  const game = new Game({
    systems: definitions.map((definition) => ({
      ...definition,
      create: () => {
        progress.begin(definition.id);
        return definition.create();
      },
    })),
  });
  placeCamera(game);
  const [{ lightStreets }] = await Promise.all([import('./street-lamps.ts'), game.start()]);
  progress.begin('lamps');
  await lightStreets();
  installOverlay(game);
  runInBrowser(game, canvas, showError);
  progress.begin('picture');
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
  if (isNew) {
    progress.begin('preset');
    await choosePreset();
  }
  if (!skipsTitle) {
    progress.begin('title');
    await openTitle(game, surround);
  }
  exit.way = {
    autosaves: !isTrial(query),
    leave: () => {
      leaveGame(game, surround);
    },
  };
  loadingScreen.hide();
  describe(gameState.current);
}

const status = find('#status', HTMLParagraphElement);
/** An error message stays. */
let failed = false;
let isTitleUp = false;

function showError(error: unknown): void {
  console.error(error);
  failed = true;
  if (loadingScreen.isUp) {
    loadingScreen.fail(error);
    status.hidden = true;
    return;
  }
  status.textContent = error instanceof Error ? error.message : String(error);
  status.hidden = false;
}

// Out of the way once the player has clicked into the game.
document.addEventListener('pointerlockchange', () => {
  status.hidden = document.pointerLockElement !== null;
});

/** Says in the corner what to do next. */
function describe(state: GameState): void {
  if (failed || loadingScreen.isUp || isTitleUp) return;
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
