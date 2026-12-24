/**
 * /dev/lighting: the real sky, lighting and post-processing on a whole town centre of generated buildings, until
 * the game has streets of its own.
 *
 * The address holds what is on screen: `view` is one of the names below, `graphics` is low, medium or high, `time`
 * is in hours, `season` is
 * spring, summer, autumn or winter, `weather` is one of the sky's, `wet` goes from 0 to 1 and follows the weather if left out, `car=1`
 * sends a car past at 100 km/h, `panel=0` hides the panel, and `with` and `without` switch effects: see docs/lighting.md.
 * For example: `npm run shot -- --page "/dev/lighting?view=street&time=20.5&weather=heavyRain&panel=0"`.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import type { Weather } from '../../engine/events.ts';
import { graphics } from '../../engine/graphics.ts';
import { lamps } from '../../engine/lamps.ts';
import { collisionGroups, queryGroups } from '../../engine/layers.ts';
import { materials } from '../../engine/materials.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../engine/physics.ts';
import { settings } from '../../engine/settings.ts';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { surfaceState } from '../../render/materials/surface.ts';
import { Precipitation } from '../../render/weather/precipitation.ts';
import { KINDS } from '../../render/weather/climate.ts';
import { Picture } from '../../render/pipeline/picture.ts';
import { readSwitches } from '../../render/pipeline/quality.ts';
import { clock, SEASONS, type Season } from '../../render/sky/clock.ts';
import { WEATHER_LOOKS } from '../../render/sky/look.ts';
import { Sky } from '../../render/sky/sky.ts';
import { lightsOf } from '../../street-lamps.ts';
import { BuildingFactory, BuildingField } from '../../world/buildings/block.ts';
import { addBuildings } from '../../world/buildings/collision.ts';
import { paintState } from '../../world/roads/paint-material.ts';
import { setBuildingHour, windowLight } from '../../world/buildings/night.ts';
import { PROP_LIST } from '../../world/props/catalogue.ts';
import { PropField } from '../../world/props/field.ts';
import { buildMeshes } from '../../world/props/library.ts';
import { loadPropTextures, propState } from '../../world/props/material.ts';
import { PropRenderer } from '../../world/props/renderer.ts';
import { dress } from '../../world/props/scatter.ts';
import { ground, street } from '../buildings/scenes.ts';
import { createCar, SPEED } from './car.ts';

type Triple = [x: number, y: number, z: number];

/** Roads run along x at every 40 m of z. The one at -160 has shops on one side. */
const VIEWS: Readonly<Record<string, { position: Triple; target: Triple; fov?: number }>> = {
  street: { position: [-60, 1.7, -156.4], target: [-20, 3.4, -162] },
  corner: { position: [-10, 1.7, -164.2], target: [-22, 2.6, -157] },
  sun: { position: [30, 1.7, -161], target: [-20, 4, -161.5] },
  above: { position: [-70, 24, -120], target: [0, 0, -175] },
  car: { position: [-30, 1.6, -155.6], target: [-20, 1, -161], fov: 60 },
};
const PRESETS = ['low', 'medium', 'high'] as const;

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
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;
  materials.provide(new MaterialLibrary(renderer));

  const name = choose('view', Object.keys(VIEWS), 'street');
  const weather = choose('weather', Object.keys(WEATHER_LOOKS) as Weather[], 'brokenCloud');
  settings.graphics.preset = choose('graphics', PRESETS, 'medium');
  clock.season = choose('season', Object.keys(SEASONS) as Season[], 'autumn');
  clock.set(Number(query.get('time') ?? 12.5));

  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.1, 6000);
  const controls = new OrbitControls(camera, canvas);
  const sky = new Sky(renderer, scene, clock);

  const conditions = { weather, rain: 0, wetness: 0 };
  const setWetness = (value: number): void => {
    conditions.wetness = value;
    surfaceState.wetness.value = windowLight.wetness.value = propState.wetness.value = paintState.wetness.value = value;
  };
  const setWeather = (next: Weather): void => {
    sky.setWeather(next, true);
    conditions.weather = next;
    conditions.rain = Number(query.get('rain') ?? KINDS[next].rain);
    setWetness(Number(query.get('wet') ?? KINDS[next].soak));
  };
  setWeather(weather);

  const physics = await createPhysicsWorld();
  const groups = queryGroups('static');
  const hit = new CastHit();
  const precipitation = new Precipitation(renderer, scene);
  const picture = new Picture({
    renderer,
    scene,
    sky,
    clock,
    cast: (origin, direction, reach, into) => {
      if (!castRay(physics, origin, direction, reach, groups, hit)) return false;
      into.distance = hit.distance;
      Object.assign(into.normal, { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z });
      return true;
    },
    lamps: lamps.all,
    settings,
    adjust: readSwitches(query),
  });

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();
  const look = ({ position, target, fov = 60 }: { position: readonly [number, number, number]; target: readonly [number, number, number]; fov?: number | undefined }): void => {
    camera.position.set(...position);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    controls.target.set(...target);
    controls.update();
  };
  look(VIEWS[name] ?? { position: [0, 2, 0], target: [0, 2, -10] });

  const town = street('district', 3, 0.45);
  const factory = await BuildingFactory.load();
  const field = new BuildingField(factory, town.plots);
  const meshes = buildMeshes(PROP_LIST);
  const props = new PropField(meshes, () => 0);
  const propView = new PropRenderer(renderer, props, meshes, await loadPropTextures(renderer));
  const car = query.get('car') === '1' ? createCar(lamps, -162, -0.12) : undefined;
  if (car) scene.add(car.object);
  scene.add(field.object, propView.object, await ground(town));

  // Pavements are 2 m wide and end 5 m from the middle of the road.
  const placements = town.roads.flatMap((z) => ([1, -1] as const).flatMap((side) =>
    dress([{ id: `dev-${String(z)}-${String(side)}`, line: [[-220, z], [220, z]], side, look: 'shops', offset: 5, width: 2, against: side === -1, wear: 0.45 }])));
  props.add(placements);
  for (const placement of placements) for (const light of lightsOf(placement, 0)) lamps.add(light);

  addBuildings(physics, town.plots);
  physics.createCollider(RAPIER.ColliderDesc.cuboid(600, 1, 600).setTranslation(0, -1, 0).setCollisionGroups(collisionGroups('static')));
  physics.step();
  for (const minX of [-256, 0]) for (const minZ of [-384, -128]) picture.lighting.addChunk({ id: `${String(minX)} ${String(minZ)}`, minX, minZ, size: 256 });

  const ready = field.settle(camera);
  exposeGame({
    renderer,
    ready,
    setTime: (hours) => { clock.set(hours); },
    setWeather,
    teleport: async (pose) => {
      if (pose.position[0] === 0 && pose.position[2] === 40) return; // The shot tool's default camera.
      look(pose);
      await field.settle(camera);
    },
  });
  await ready;
  picture.prepare();
  status.textContent = '';

  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  for (const [key, options, value] of [['view', Object.keys(VIEWS), name], ['graphics', PRESETS, settings.graphics.preset], ['weather', Object.keys(WEATHER_LOOKS), weather]] as const) {
    find(`#panel [name=${key}]`, HTMLSelectElement).replaceChildren(...options.map((option) => new Option(option, option, false, option === value)));
  }
  find('#panel [name=time]', HTMLInputElement).value = String(clock.hours);
  find('#panel [name=wet]', HTMLInputElement).value = String(surfaceState.wetness.value);
  panel.addEventListener('input', () => {
    const chosen = new FormData(panel);
    const read = (key: string): string => { const value = chosen.get(key); return typeof value === 'string' ? value : ''; };
    settings.graphics.preset = PRESETS.find((preset) => preset === read('graphics')) ?? 'medium';
    clock.set(Number(read('time')));
    const next = read('weather') as Weather;
    if (next !== conditions.weather) {
      setWeather(next);
      find('#panel [name=wet]', HTMLInputElement).value = String(conditions.wetness);
    } else setWetness(Number(read('wet')));
  });
  find('#panel [name=view]', HTMLSelectElement).addEventListener('change', ({ target }) => {
    const chosen = target instanceof HTMLSelectElement ? VIEWS[target.value] : undefined;
    if (chosen) look(chosen);
  });

  const stats = find('#stats', HTMLParagraphElement);
  let [last, driven, frame] = [0, Number(query.get('from') ?? -90), 0];
  await renderer.setAnimationLoop((time: number) => {
    const dt = Math.min(0.1, last > 0 ? (time - last) / 1000 : 0);
    last = time;
    clock.advance(0);
    if (car) {
      driven += dt * SPEED;
      if (driven > 200) driven = -200;
      car.place(driven);
    }
    sky.update(dt);
    setBuildingHour(clock.hours, sky.darkness);
    propState.night.value = sky.darkness > 0.4 ? 1 : 0;
    field.update(camera);
    propView.update(camera, 1);
    precipitation.update(camera, conditions, lamps.all, sky.darkness, dt);
    picture.draw(camera, dt);
    if (++frame % 30 === 0) {
      const { drawCalls, triangles } = renderer.info.render;
      stats.textContent = `${String(drawCalls)} draw calls and ${(triangles / 1e6).toFixed(2)} million triangles`;
    }
  });
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
