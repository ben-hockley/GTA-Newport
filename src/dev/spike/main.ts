/**
 * The renderer test for issue #4: a made-up city with about as much in it as the game will have,
 * and a benchmark that switches one thing at a time. Nothing here is art or part of the game.
 */
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import {
  AgXToneMapping,
  Color,
  DirectionalLight,
  FogExp2,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGPURenderer,
} from 'three/webgpu';
import cameras from '../../../data/cameras.json';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { installFrames } from '../../../tools/shot/frames.ts';
import type { CameraPose } from '../../../tools/shot/pose.ts';
import { createStaticWorld, night } from './buildings.ts';
import { placeBuildings } from './city.ts';
import { createCars, createPeople } from './movers.ts';
import { CHOICES, OPTION_NAMES, parseOptions, RUNS, type Options } from './options.ts';
import { addShadows, createPipeline, OUTPUT } from './pipeline.ts';
import {
  createReport,
  describeOutcome,
  flight,
  measureCurrent,
  recordFailure,
  startSuite,
  stopSuite,
  suiteRunning,
} from './suite.ts';

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`index.html has no ${selector}`);
  return element;
}

const status = find('#status', HTMLParagraphElement);
const say = (text: string): void => {
  status.textContent = text;
  status.hidden = text === '';
};

const { points, seconds: ROUTE_SECONDS } = cameras.routes.centre;
const route = flight(points as CameraPose[], ROUTE_SECONDS * 10);

async function start(options: Options): Promise<void> {
  // `npm run bench` and `npm run shot` have done this already.
  if (!window.__frames) installFrames({ frozen: false, seed: 1 });

  const canvas = find('#game', HTMLCanvasElement);
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  if (!adapter.features.has('texture-compression-bc')) throw new Error('This graphics card has no BC textures.');
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(OUTPUT.width, OUTPUT.height, false);
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 0.8;
  renderer.shadowMap.enabled = true;
  if (options.lights === 'on') renderer.lighting = new ClusteredLighting(256);
  await renderer.init();

  const scene = new Scene();
  const fog = new FogExp2(0xffffff, 0.0016);
  scene.fog = fog;
  const camera = new PerspectiveCamera(60, OUTPUT.width / OUTPUT.height, 0.1, 2000);

  const buildings = placeBuildings(
    Number(options.buildings),
    route.map(({ position: [x, , z] }) => [x, z] as const),
  );
  const world = createStaticWorld(options, buildings);
  const cars = createCars(150);
  const people = createPeople(80);
  scene.add(world.group, cars.group, people.group);
  if (options.lights === 'on') scene.add(world.lights);

  const sky = new SkyMesh();
  sky.scale.setScalar(1500);
  sky.cloudCoverage.value = 0.5;
  scene.add(sky);
  /** The sun by day and the moon at night. */
  const sun = new DirectionalLight();
  scene.add(sun, sun.target);
  const beforeFrame = addShadows(sun, options);

  // Reflections and sky light come from the sky alone.
  const surroundings = new PMREMGenerator(renderer);
  const skyScene = new Scene();
  const setTime = (hours: number): void => {
    const angle = ((hours - 6) / 12) * Math.PI;
    const isDay = Math.sin(angle) > 0;
    sun.position.set(Math.cos(angle), Math.sin(angle), 0.45);
    sky.sunPosition.value.copy(sun.position).normalize();
    if (!isDay) sun.position.set(0.5, 0.9, 0.55);
    sun.position.normalize().multiplyScalar(300);
    sun.color.set(isDay ? 0xfff1de : 0x9db8e0);
    sun.intensity = isDay ? 4 : 0.35;
    night.value = isDay ? 0 : 1;
    world.lights.visible = !isDay;
    fog.color.set(isDay ? 0xa9b6c2 : 0x0a0e15);
    // Added to the sky, which is almost black at night. The glow of a town lights the clouds.
    scene.background = isDay ? null : new Color(0x0a0e15);
    sky.visible = isDay;
    if (isDay) {
      skyScene.add(sky);
      skyScene.background = null;
    } else {
      skyScene.background = new Color(0x18202e);
    }
    // The sun is its own light, and too bright for the reflections' number format.
    sky.showSunDisc.value = 0;
    scene.environment = surroundings.fromScene(skyScene, 0, 0.1, 2000).texture;
    scene.environmentIntensity = isDay ? 0.22 : 2.5;
    sky.showSunDisc.value = 1;
    scene.add(sky);
  };
  setTime(options.time === 'day' ? 14 : 23);

  const pipeline = createPipeline(renderer, scene, camera, options);
  const look = ({ position, target, fov }: CameraPose): void => {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.fov = fov ?? 60;
    camera.updateProjectionMatrix();
  };
  let held = false;
  const began = performance.now();
  await renderer.setAnimationLoop((now: number) => {
    const seconds = (now - began) / 1000;
    if (!held) {
      const pose = route[Math.floor(seconds * 10) % route.length];
      if (pose) look(pose);
    }
    cars.update(seconds);
    people.update(seconds);
    beforeFrame();
    pipeline.render();
  });

  exposeGame({
    renderer,
    setTime,
    teleport(pose) {
      held = true;
      look(pose);
    },
  });
}

const LABELS: Record<keyof Options, string> = {
  resolution: 'Drawn at',
  world: 'Buildings as',
  buildings: 'Buildings',
  cascades: 'Shadow maps',
  refresh: 'Redraw them',
  ao: 'Occlusion',
  taau: 'Upscaling',
  lights: 'Lamp light',
  bloom: 'Bloom',
  time: 'Time',
};

function showPanel(options: Options): void {
  const panel = find('#panel', HTMLFormElement);
  const begin = document.createElement('button');
  begin.type = 'button';
  begin.textContent = 'Start the benchmark';
  begin.addEventListener('click', startSuite);
  const length = RUNS.reduce((sum, { seconds }) => sum + seconds + 10, 0);
  const note = document.createElement('p');
  note.textContent = `Takes about ${String(Math.ceil(length / 60))} minutes. Plug the laptop in and close other programs first.`;
  panel.append(begin, note);
  for (const name of OPTION_NAMES) {
    const label = document.createElement('label');
    label.textContent = LABELS[name];
    const select = document.createElement('select');
    select.name = name;
    for (const choice of CHOICES[name]) {
      select.add(new Option(choice, choice, false, options[name] === choice));
    }
    label.append(select);
    panel.append(label);
  }
  panel.addEventListener('change', () => {
    panel.submit();
  });
  panel.hidden = false;
}

async function showReport(): Promise<void> {
  const report = find('#report', HTMLElement);
  const json = find('#json', HTMLTextAreaElement);
  const copy = find('#copy', HTMLButtonElement);
  json.value = await createReport();
  find('#summary', HTMLParagraphElement).textContent = describeOutcome();
  find('#close', HTMLButtonElement).addEventListener('click', stopSuite);
  copy.addEventListener('click', () => {
    navigator.clipboard.writeText(json.value).then(
      () => (copy.textContent = 'Copied'),
      () => {
        json.select();
        copy.textContent = 'Press Ctrl+C';
      },
    );
  });
  report.hidden = false;
}

try {
  const search = new URLSearchParams(location.search);
  if (search.has('done')) {
    say('');
    await showReport();
  } else {
    const options = parseOptions(search);
    if (suiteRunning()) {
      document.addEventListener('keydown', ({ key }) => {
        if (key === 'Escape') stopSuite();
      });
      try {
        await start(options);
        await measureCurrent(options, route, (text) => {
          say(`${text} Press Esc to stop.`);
        });
      } catch (error) {
        console.error(error);
        recordFailure(error);
      }
    } else {
      await start(options);
      showPanel(options);
      say('');
    }
  }
} catch (error) {
  console.error(error);
  say(error instanceof Error ? error.message : String(error));
}
