/**
 * /dev/props: every street prop and plant, under stand-in light.
 *
 * The address holds what is on screen: `view` is shops, homes, pedestrian, crash, sheet, thousand or one; `name` is the prop
 * for `one`; `light` is noon, overcast or dusk; `night=1` lights the lamps; `wet` goes from 0 to 1;
 * `at` starts the crash that many seconds in; `cascades` sets the number of shadow maps; `panel=0` hides the panel. `npm run shot -- --page "/dev/props?view=shops&panel=0"` takes a
 * picture of it.
 */
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AgXToneMapping, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { surfaceState } from '../../render/materials/surface.ts';
import { PROP_LIST, PROP_NAMES, type PropName } from '../../world/props/catalogue.ts';
import { PropField } from '../../world/props/field.ts';
import { buildMeshes } from '../../world/props/library.ts';
import { loadPropTextures, propState } from '../../world/props/material.ts';
import { PropRenderer } from '../../world/props/renderer.ts';
import { createLighting, LIGHTS } from '../materials/light.ts';
import { crash } from './crash.ts';
import { crashSite, one, sheet, street, thousand, type View } from './scenes.ts';

const VIEWS = ['shops', 'homes', 'pedestrian', 'crash', 'sheet', 'thousand', 'one'] as const;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const choose = <T extends string>(key: string, options: readonly T[], fallback: T): T =>
  options.find((option) => option === query.get(key)) ?? fallback;

function build(library: MaterialLibrary, view: (typeof VIEWS)[number], name: PropName): Promise<View> {
  switch (view) {
    case 'sheet': return sheet(library);
    case 'thousand': return thousand(library);
    case 'one': return one(library, name);
    case 'crash': return crashSite(library);
    default: return street(library, view);
  }
}

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  await renderer.init();

  const view = choose('view', VIEWS, 'shops');
  const light = choose('light', LIGHTS, 'overcast');
  const name = choose('name', PROP_NAMES, 'bin-litter');
  const wetness = Math.min(1, Math.max(0, Number(query.get('wet') ?? 0) || 0));
  const setWetness = (value: number): void => {
    surfaceState.wetness.value = value;
    propState.wetness.value = value;
  };
  setWetness(wetness);
  propState.night.value = query.get('night') === '1' ? 1 : 0;

  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  const fill = (key: string, options: readonly string[], value: string): void => {
    find(`#panel [name=${key}]`, HTMLSelectElement).replaceChildren(
      ...options.map((option) => new Option(option, option, false, option === value)),
    );
  };
  fill('view', VIEWS, view);
  fill('light', LIGHTS, light);
  fill('name', PROP_NAMES, name);
  const wet = find('#panel [name=wet]', HTMLInputElement);
  wet.value = String(wetness);
  wet.addEventListener('input', () => {
    setWetness(wet.valueAsNumber);
  });
  const night = find('#panel [name=night]', HTMLInputElement);
  night.checked = propState.night.value === 1;
  panel.addEventListener('change', (event) => {
    if (event.target === night) {
      propState.night.value = night.checked ? 1 : 0;
      return;
    }
    for (const [key, value] of new FormData(panel)) if (typeof value === 'string') query.set(key, value);
    history.replaceState(null, '', `?${query.toString()}`);
    if (event.target !== wet) location.reload();
  });

  const scene = new Scene();
  const lighting = createLighting(renderer, scene);
  lighting.set(light, view === 'sheet' || view === 'one' ? 0 : 0.25);
  // The game's shadows, as decided in docs/decisions/001-renderer.md. The simple light has one map.
  const cascades = Math.min(4, Math.max(1, Number(query.get('cascades')) || 1));
  const sun = scene.children.find((child) => child instanceof DirectionalLight);
  if (cascades > 1 && sun) {
    const csm = new CSMShadowNode(sun, { cascades, maxFar: 220, lightMargin: 200 });
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    sun.shadow.shadowNode = csm;
  }
  const camera = new PerspectiveCamera(50, 1, 0.1, 1500);
  const controls = new OrbitControls(camera, canvas);

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();

  const library = new MaterialLibrary(renderer);
  let field: PropField | undefined;
  let props: PropRenderer | undefined;
  let stepCrash: (() => void) | undefined;
  const ready = (async () => {
    const meshes = buildMeshes(PROP_LIST);
    field = new PropField(meshes, () => 0);
    const [textures, shown] = await Promise.all([loadPropTextures(renderer), build(library, view, name)]);
    props = new PropRenderer(renderer, field, meshes, textures);
    field.add(shown.placements);
    scene.add(shown.object, props.object);
    if (view === 'crash') {
      const { car, step } = await crash(field, new Vector3(0, 0, 6), 15);
      scene.add(car);
      stepCrash = step;
      for (let i = 0; i < (Number(query.get('at')) || 0) * 60; i++) step();
    }
    camera.position.set(...shown.position);
    camera.fov = shown.fov;
    controls.target.set(...shown.target);
    controls.update();
    lighting.aim(new Vector3(...shown.target), shown.shadows);
    resize();
    status.textContent = '';
  })();

  exposeGame({
    renderer,
    ready,
    setTime: (hours) => {
      propState.night.value = hours < 7 || hours > 17 ? 1 : 0;
    },
    setWeather: (weather) => {
      setWetness(['drizzle', 'heavyRain', 'storm'].includes(weather) ? 1 : 0);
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
  let frames = 0;
  await renderer.setAnimationLoop(() => {
    stepCrash?.();
    props?.update(camera, 1);
    renderer.render(scene, camera);
    if (++frames % 30 === 0 && field) {
      const { drawCalls, triangles } = renderer.info.render;
      status.textContent = panel.hidden ? '' : `${String(field.stats.visible)} props, ${String(drawCalls)} draw calls with shadows and ground, ${String(Math.round(triangles / 1000))}k triangles`;
    }
  });
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
