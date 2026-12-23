import {
  Color,
  Fog,
  GridHelper,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  WebGPURenderer,
} from 'three/webgpu';
import { exposeGame } from '../tools/shot/expose.ts';
import type { CameraPose } from '../tools/shot/pose.ts';
import { installOverlay } from './dev/overlay.ts';
import { runInBrowser } from './engine/browser.ts';
import { Game } from './engine/game.ts';
import { graphics } from './engine/graphics.ts';
import { loadSystems, systems } from './engine/registry.ts';
import { gameState } from './engine/state.ts';

const SKY = 0x9fb1bd;
const GROUND = 0x59645f;
const GRID = 0x7d8983;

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

  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  return renderer;
}

function addPlaceholderScene({ scene, camera: { camera } }: Game): void {
  // Bare ground at Old Green, the world origin, with 10 m squares. The camera faces north.
  scene.background = new Color(SKY);
  scene.fog = new Fog(SKY, 10, 400);

  const ground = new Mesh(new PlaneGeometry(1000, 1000), new MeshBasicMaterial({ color: GROUND }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Kept in front of the camera: SwiftShader, used for headless shots, drops lines that pass behind it.
  const grid = new GridHelper(400, 40, GRID, GRID);
  grid.position.set(0, 0.02, -190);
  scene.add(grid);

  camera.position.set(0, 6, 17);
  camera.lookAt(0, 0, -20);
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

async function start(canvas: HTMLCanvasElement): Promise<void> {
  graphics.renderer = await createRenderer(canvas);
  await loadSystems();
  const game = new Game({ systems: systems.list() });
  addPlaceholderScene(game);
  await game.start();
  installOverlay(game);
  runInBrowser(game, canvas, showError);
  exposeGame({ renderer: graphics.renderer, teleport: holdCamera(game) });
}

const status = find('#status', HTMLParagraphElement);

function showError(error: unknown): void {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
  status.hidden = false;
}

// Out of the way once the player has clicked into the game.
document.addEventListener('pointerlockchange', () => {
  status.hidden = document.pointerLockElement !== null;
});

gameState.onChange((state) => {
  if (state === 'playing') {
    status.textContent =
      'There is nothing to play yet. Press F4 to fly around and F3 for performance figures.';
  } else if (state === 'paused') {
    status.textContent = 'Paused. Click the game or press Esc to carry on.';
  }
});

try {
  await start(find('#game', HTMLCanvasElement));
} catch (error) {
  showError(error);
}
