/**
 * /dev/buildings: streets put together by the building generator, under stand-in light.
 *
 * The address holds what is on screen. `view` is a style or a street, `light` is overcast, noon, dusk
 * or night, `detail` is auto or a level from 0 to 3, `wear` goes from 0 to 1, `seed` picks other
 * buildings and `panel=0` hides the panel. `draw` is merged, batched or separate: other ways to draw
 * the same buildings, to compare costs. `shadows=one` swaps the cascades for one map. For example:
 * `npm run shot -- --page "/dev/buildings?view=high-street&light=night&panel=0"`.
 */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AgXToneMapping, FogExp2, Frustum, type Group, Matrix4, PerspectiveCamera, PointLight, Scene, Sphere, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { graphics } from '../../engine/graphics.ts';
import { materials } from '../../engine/materials.ts';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { surfaceState } from '../../render/materials/surface.ts';
import { BuildingFactory, BuildingField } from '../../world/buildings/block.ts';
import type { Level } from '../../world/buildings/builder.ts';
import { setBuildingHour, windowLight } from '../../world/buildings/night.ts';
import { createLighting, LIGHTS } from '../materials/light.ts';
import { ground, street, VIEWS } from './scenes.ts';
import { addCascades } from './shadows.ts';
import { eachBuilding, WAYS } from './ways.ts';

const DETAILS = ['auto', '0', '1', '2', '3'] as const;
const TIMES = { overcast: 11, noon: 12, dusk: 17.2, night: 20.5 } as const;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const choose = <T extends string>(key: string, options: readonly T[], fallback: T): T =>
  options.find((option) => option === query.get(key)) ?? fallback;
const number = (key: string, fallback: number): number => {
  const value = Number(query.get(key) ?? fallback);
  return Number.isFinite(value) ? value : fallback;
};

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  await renderer.init();
  graphics.renderer = renderer;
  materials.provide(new MaterialLibrary(renderer));

  const view = choose('view', VIEWS, 'high-street');
  const light = choose('light', ['overcast', 'noon', 'dusk', 'night'] as const, 'overcast');
  const detail = choose('detail', DETAILS, 'auto');
  const way = choose('draw', WAYS, 'merged');
  const seed = number('seed', 1);
  const wear = Math.min(1, Math.max(0, number('wear', 0.45)));
  const wet = Math.min(1, Math.max(0, number('wet', 0)));
  surfaceState.wetness.value = windowLight.wetness.value = wet;
  setBuildingHour(TIMES[light]);

  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  for (const [key, options, value] of [['view', VIEWS, view], ['light', Object.keys(TIMES), light], ['detail', DETAILS, detail]] as const) {
    find(`#panel [name=${key}]`, HTMLSelectElement).replaceChildren(...options.map((option) => new Option(option, option, false, option === value)));
  }
  find('#panel [name=wear]', HTMLInputElement).value = String(wear);
  find('#panel [name=seed]', HTMLInputElement).value = String(seed);
  panel.addEventListener('change', () => {
    for (const [key, value] of new FormData(panel)) if (typeof value === 'string') query.set(key, value);
    location.search = query.toString();
  });

  const scene = new Scene();
  const lighting = createLighting(renderer, scene);
  const shown = street(view, seed, wear);
  lighting.set(light === 'night' ? 'dusk' : (LIGHTS.find((name) => name === light) ?? 'overcast'), view === 'city' ? 0 : 0.35);
  // The stand-in lights have the haze of a close view. This one looks down whole streets.
  if (scene.fog instanceof FogExp2) scene.fog.density *= 0.35;
  lighting.aim(new Vector3(...shown.target), shown.shadows);
  const beforeFrame = choose('shadows', ['cascades', 'one'], 'cascades') === 'cascades' ? addCascades(scene) : undefined;
  if (light === 'night') nightfall(scene, renderer, shown.roads, shown.front);

  const camera = new PerspectiveCamera(shown.fov, 1, 0.1, 1500);
  camera.position.set(...shown.position);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...shown.target);
  controls.update();

  const factory = await BuildingFactory.load();
  const field = new BuildingField(factory, shown.plots);
  let others: Group | undefined;
  scene.add(field.object, await ground(shown));
  const settle = async (): Promise<void> => {
    if (way !== 'merged') {
      others?.removeFromParent();
      others = await eachBuilding(factory, shown.plots, way, camera.position.x, camera.position.z);
      scene.add(others);
    } else if (detail === 'auto') await field.settle(camera);
    else await field.fix(Number(detail) as Level);
  };
  const ready = settle();

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();
  exposeGame({
    renderer,
    ready,
    teleport: async ({ position, target, fov }) => {
      if (position[0] === 0 && position[2] === 40) return; // The shot tool's default camera.
      camera.position.set(...position);
      controls.target.set(...target);
      if (fov) camera.fov = fov;
      camera.updateProjectionMatrix();
      controls.update();
      await settle();
    },
  });
  await ready;
  status.textContent = '';
  const stats = find('#stats', HTMLParagraphElement);
  const [seen, sight, ball, middle] = [new Frustum(), new Matrix4(), new Sphere(), new Vector3()];
  // Shadow maps take turns, so only the worst of several frames says what a view costs.
  let [frame, spent, worstCalls, worstTriangles] = [0, 0, 0, 0];
  await renderer.setAnimationLoop(() => {
    if (detail === 'auto' && way === 'merged') field.update(camera);
    beforeFrame?.();
    const begun = performance.now();
    renderer.render(scene, camera);
    spent += performance.now() - begun;
    worstCalls = Math.max(worstCalls, renderer.info.render.drawCalls);
    worstTriangles = Math.max(worstTriangles, renderer.info.render.triangles);
    if (++frame % 32 !== 0) return;
    seen.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const inView = shown.plots.filter(({ x, y, z, width, depth }) => seen.intersectsSphere(ball.set(middle.set(x, y + 4, z), Math.hypot(width, depth) / 2))).length;
    stats.textContent = `${String(inView)} of ${String(shown.plots.length)} buildings in view, up to ${String(worstCalls)} draw calls and ${(worstTriangles / 1e6).toFixed(2)} million triangles, with ground and shadows. ${(spent / 32).toFixed(1)} ms of main thread to draw`;
    [spent, worstCalls, worstTriangles] = [0, 0, 0];
  });
}

/** Turns the dusk light down to night and puts lamps along the roads. */
function nightfall(scene: Scene, renderer: WebGPURenderer, roads: readonly number[], front: number): void {
  scene.environmentIntensity = 0.1;
  scene.backgroundIntensity = 0.05;
  scene.traverse((object) => {
    if ('isDirectionalLight' in object && 'intensity' in object) object.intensity = 0;
  });
  if (scene.fog && 'color' in scene.fog) scene.fog.color.multiplyScalar(0.05);
  renderer.toneMappingExposure = 1.5;
  for (const z of roads.slice(0, 2)) {
    for (const [i, x] of [-30, -10, 10, 30].entries()) {
      const lamp = new PointLight(0xffa860, 70, 26);
      lamp.position.set(x, 6.2, z + (i % 2 ? 1 : -1) * (front - 3));
      scene.add(lamp);
    }
  }
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
