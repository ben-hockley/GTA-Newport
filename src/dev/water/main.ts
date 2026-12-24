/**
 * /dev/water: the game's river without the rest of the city, things to throw into it, and a speed test.
 *
 * The address holds what is on screen: `view` is one of the names below, `tide` is `high`, `low` or 0 to 1, `time` is
 * `17:30`, `weather` one of the sky's, `drop` one of `car`, `person` or `crate` to throw in at once, and `panel=0`
 * hides the panel. For example: `npm run shot -- --page "/dev/water?view=piers&tide=low&panel=0"`.
 *
 * The speed test draws the finished picture with the river, without its reflections and without any of it in turns, in
 * every view. `riverMs` is the difference between the first and the last, foam left out. `?measure` starts it at once.
 */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUTimer, PerspectiveCamera, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import type { CameraPose } from '../../../tools/shot/pose.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { systems } from '../../engine/registry.ts';
import { clock } from '../../render/sky/clock.ts';
import '../../render/sky/sky.system.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import '../../render/materials/materials.system.ts';
import '../../render/pipeline/pipeline.system.ts';
import '../../world/roads/roads.system.ts';
import '../../world/terrain/ground.system.ts';
import '../../world/terrain/terrain.system.ts';
import { currentRiver } from '../../world/water/water.system.ts';
import { createPiers, drop, type Kind, KINDS, type Thing } from './things.ts';

const VIEWS: Readonly<Record<string, CameraPose>> = {
  bridge: { position: [105, 8.9, 13], target: [175, -4, 180] },
  quay: { position: [62, 1.2, 62], target: [120, -8, 120] },
  piers: { position: [64, 1.4, 34], target: [104, -5, -4] },
  drop: { position: [96, -0.4, 76], target: [106, -4.5, 88] },
  slipway: { position: [226, 1.4, 632], target: [262, -7, 616] },
  surface: { position: [110, -0.6, 60], target: [130, -6, 100] },
};
/** Where things land in the `drop` view. */
const TARGET = { x: 106, z: 88 };

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const median = (values: readonly number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  return ((sorted[(sorted.length - 1) >> 1] ?? 0) + (sorted[sorted.length >> 1] ?? 0)) / 2;
};
const round = (value: number): number => Number(value.toFixed(3));

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;

  const game = new Game({ systems: systems.list() });
  const { camera } = game.camera;
  camera.far = 6000;
  await game.start();
  const { world } = game;

  // The panel's own camera, which the game's follows.
  const own = new PerspectiveCamera(60, 1, 0.1, 6000);
  const controls = new OrbitControls(own, canvas);
  const look = ({ position, target, fov = 60 }: CameraPose): void => {
    own.position.set(...position);
    own.fov = fov;
    controls.target.set(...target);
    controls.update();
  };
  const name = query.get('view') ?? 'bridge';
  look(VIEWS[name] ?? { position: [105, 8.9, 13], target: [175, -4, 180] });
  game.camera.pushView({
    update(into) {
      into.position.copy(own.position);
      into.quaternion.copy(own.quaternion);
      into.fov = own.fov;
    },
  });
  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();

  world.scene.add(createPiers());
  const things: Thing[] = [];
  const throwIn = (kind: Kind): void => {
    const [x, z] = name === 'drop' || kind !== 'car' ? [TARGET.x, TARGET.z] : [controls.target.x, controls.target.z];
    const thing = drop(world.physics, kind, { x, y: currentRiver().tide.level + 3, z: z - 3 }, { x: 0, y: -1, z: 4 });
    things.push(thing);
    world.scene.add(thing.object);
  };
  const first = KINDS.find((kind) => kind === query.get('drop'));
  if (first) throwIn(first);

  let measuring = false;
  const advance = (time: number): void => {
    game.frame(time);
    for (const { object, body } of things) {
      object.position.copy(body.translation());
      object.quaternion.copy(body.rotation());
    }
  };
  exposeGame({
    renderer,
    setTime: (hours) => {
      clock.set(hours);
    },
    setWeather: holdWeather,
    teleport: (pose) => {
      if (pose.position[0] !== 0 || pose.position[2] !== 40) look(pose); // The shot tool's default camera.
    },
  });
  status.textContent = '';

  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  const views = find('#panel [name=view]', HTMLSelectElement);
  views.replaceChildren(...Object.keys(VIEWS).map((view) => new Option(view, view, false, view === name)));
  views.addEventListener('change', () => {
    const chosen = VIEWS[views.value];
    if (chosen) look(chosen);
  });
  const hours = find('#panel [name=time]', HTMLInputElement);
  hours.value = String(clock.hours);
  hours.addEventListener('input', () => {
    clock.set(Number(hours.value));
  });
  const tide = find('#panel [name=tide]', HTMLInputElement);
  tide.addEventListener('input', () => {
    currentRiver().tide.hold(Number(tide.value));
  });
  for (const kind of KINDS) {
    find(`#panel [name=${kind}]`, HTMLButtonElement).addEventListener('click', () => {
      throwIn(kind);
    });
  }

  const results = find('#results', HTMLPreElement);
  const measure = async (): Promise<void> => {
    if (measuring) return;
    measuring = true;
    if (!query.has('weather')) holdWeather('clear');
    await renderer.setAnimationLoop(null);
    panel.hidden = true;
    const report = await measureRiver({ renderer, look, advance, show: (text) => { status.textContent = text; }, gpu: [adapter.info.vendor, adapter.info.architecture, adapter.info.description].filter(Boolean).join(' ') });
    results.textContent = JSON.stringify(report, null, 2);
    results.hidden = false;
    Object.assign(results.style, { position: 'fixed', top: '0', left: '0', margin: '12px', padding: '12px', background: '#1d1f20', maxHeight: '90vh', overflow: 'auto' });
    status.textContent = 'Finished.';
  };
  find('#panel [name=speed]', HTMLButtonElement).addEventListener('click', () => {
    void measure();
  });
  await renderer.setAnimationLoop(advance);
  if (query.has('measure')) await measure();
}

interface Bench {
  renderer: WebGPURenderer;
  look: (pose: CameraPose) => void;
  advance: (time: number) => void;
  show: (text: string) => void;
  gpu: string;
}

const quick = query.get('measure') === 'quick';
/** Frames in a turn, of which the first few are left out, and turns with and without the river in each view. */
const TURN = quick ? 3 : 12;
const SETTLE = quick ? 1 : 4;
const TURNS = quick ? 1 : 18;
/** All of it, without the reflections of the banks, and none. */
const WAYS = ['whole', 'bare', 'none'] as const;
type Way = (typeof WAYS)[number];

async function measureRiver({ renderer, look, advance, show, gpu }: Bench): Promise<object> {
  const timer = new GPUTimer(renderer);
  let pending: Promise<{ delta: number } | null> | undefined;
  graphics.probe = {
    begin: () => {
      timer.begin();
    },
    end: () => {
      pending = timer.end();
    },
  };
  const frame = async (): Promise<number> => {
    advance(await new Promise<number>(requestAnimationFrame));
    const time = await pending;
    if (!time) throw new Error('This browser cannot measure GPU time.');
    return time.delta;
  };
  const report: Record<string, object> = {};
  const costs: number[] = [];
  for (const share of [1, 0]) {
    currentRiver().tide.hold(share);
    for (const [view, pose] of Object.entries(VIEWS)) {
      const key = `${view}, ${share === 1 ? 'high' : 'low'} tide`;
      show(`Measuring: ${key}`);
      look(pose);
      for (let i = 0; i < (quick ? 2 : 60); i++) await frame();
      const samples: Record<Way, number[]> = { whole: [], bare: [], none: [] };
      const cost: Record<'whole' | 'bare', number[]> = { whole: [], bare: [] };
      for (let turn = 0; turn < TURNS; turn++) {
        const own: Record<Way, number> = { whole: 0, bare: 0, none: 0 };
        // Each way goes first in turn, so that a laptop that slows down does not favour one of them.
        for (let k = 0; k < WAYS.length; k++) {
          const way = WAYS[(turn + k) % WAYS.length] ?? 'whole';
          const { view: seen } = currentRiver();
          if (seen) {
            seen.visible = way !== 'none';
            seen.bare = way === 'bare';
          }
          const times: number[] = [];
          for (let i = 0; i < TURN; i++) {
            const time = await frame();
            if (i >= SETTLE) times.push(time);
          }
          samples[way].push(...times);
          own[way] = median(times);
        }
        cost.whole.push(own.whole - own.none);
        cost.bare.push(own.bare - own.none);
      }
      const river = median(cost.whole);
      costs.push(river);
      report[key] = {
        frameMs: round(median(samples.whole)), withoutRiverMs: round(median(samples.none)), riverMs: round(river),
        withoutReflectionsMs: round(median(cost.bare)), turns: cost.whole.map(round),
      };
    }
  }
  const { view } = currentRiver();
  if (view) {
    view.visible = true;
    view.bare = false;
  }
  graphics.probe = undefined;
  const { width, height } = renderer.domElement;
  return { date: new Date().toISOString(), gpu, canvas: `${String(width)}x${String(height)}`, worstRiverMs: round(Math.max(...costs)), averageRiverMs: round(costs.reduce((sum, value) => sum + value, 0) / costs.length), views: report };
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
