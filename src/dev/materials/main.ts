/**
 * /dev/materials: every material and decal of the library, under stand-in light.
 *
 * The address holds what is on screen: `view` is sheet, wall, along, street or decals; `light` is
 * noon, overcast or dusk; `wet` goes from 0 to 1; `name` is the wall's material; `panel=0` hides the
 * panel. `npm run shot -- --page "/dev/materials?view=street&panel=0"` takes a picture of it.
 */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AgXToneMapping, PerspectiveCamera, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { MATERIAL_NAMES } from '../../engine/materials.ts';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { surfaceState } from '../../render/materials/surface.ts';
import { createLighting, LIGHTS } from './light.ts';
import { along, decalSheet, sheet, street, type View, wall } from './scenes.ts';

const VIEWS = ['sheet', 'wall', 'along', 'street', 'decals'] as const;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const choose = <T extends string>(key: string, options: readonly T[], fallback: T): T =>
  options.find((option) => option === query.get(key)) ?? fallback;

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  // As the game will be seen: a filmic curve that mutes strong colours.
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  await renderer.init();

  const view = choose('view', VIEWS, 'sheet');
  const light = choose('light', LIGHTS, 'noon');
  const name = choose('name', MATERIAL_NAMES, 'red-brick');
  surfaceState.wetness.value = Math.min(1, Math.max(0, Number(query.get('wet') ?? 0) || 0));

  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  const fill = (key: string, options: readonly string[], value: string): void => {
    find(`#panel [name=${key}]`, HTMLSelectElement).replaceChildren(
      ...options.map((option) => new Option(option, option, false, option === value)),
    );
  };
  fill('view', VIEWS, view);
  fill('light', LIGHTS, light);
  fill('name', MATERIAL_NAMES, name);
  const wet = find('#panel [name=wet]', HTMLInputElement);
  wet.value = String(surfaceState.wetness.value);
  wet.addEventListener('input', () => {
    surfaceState.wetness.value = wet.valueAsNumber;
  });
  panel.addEventListener('change', (event) => {
    for (const [key, value] of new FormData(panel)) if (typeof value === 'string') query.set(key, value);
    history.replaceState(null, '', `?${query.toString()}`);
    if (event.target !== wet) location.reload();
  });

  const scene = new Scene();
  const lighting = createLighting(renderer, scene);
  lighting.set(light, view === 'street' ? 0.35 : 0);
  const camera = new PerspectiveCamera(50, 1, 0.1, 500);
  const controls = new OrbitControls(camera, canvas);

  const library = new MaterialLibrary(renderer);
  const load: Record<typeof view, () => Promise<View>> = {
    sheet: () => sheet(library),
    wall: () => wall(library, name),
    along: () => along(library, name),
    street: () => street(library),
    decals: () => decalSheet(library),
  };
  const ready = load[view]().then((shown) => {
    scene.add(shown.object);
    camera.position.set(...shown.position);
    camera.fov = shown.fov;
    controls.target.set(...shown.target);
    controls.update();
    lighting.aim(new Vector3(...shown.target), shown.shadows);
    resize();
    status.textContent = '';
  });

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();
  // For `npm run shot`. `--pos` and `--target` move the camera; the named cameras are of the game.
  exposeGame({
    renderer,
    ready,
    setWeather: (weather) => {
      surfaceState.wetness.value = ['drizzle', 'heavyRain', 'storm'].includes(weather) ? 1 : 0;
    },
    teleport: ({ position, target, fov }) => {
      if (position[0] === 0 && position[2] === 40) return; // The shot tool's default camera.
      camera.position.set(...position);
      controls.target.set(...target);
      if (fov) camera.fov = fov;
      camera.updateProjectionMatrix();
      controls.update();
    },
  });
  await ready;
  await renderer.setAnimationLoop(() => {
    renderer.render(scene, camera);
  });
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
