/**
 * /dev/streaming: the game with a made-up city in it, to test loading. The buttons drive round the
 * ring road at 180 km/h and measure every frame.
 *
 * `depth` is how many rows of houses stand behind those on the roads: 0 to 3, normally 1. `laps`
 * starts driving at once. `draw=0` leaves out the drawing, so that a computer without a graphics
 * card can test the loading alone at full speed. `without` leaves out systems, such as `render/sky`,
 * to find out what they cost. `walk` puts the player in the city. `panel=0` hides the panel.
 * `graphics`, `with` and the names of effects in `without` work as in docs/lighting.md. For example:
 * `npm run shot -- --page "/dev/streaming?panel=0" --cam city-aerial`.
 */
import { WebGPURenderer } from 'three/webgpu';
import { cameras } from '../../../data/cameras.json';
import districts from '../../../data/map/districts.json';
import landmarks from '../../../data/map/landmarks.json';
import rail from '../../../data/map/rail.json';
import river from '../../../data/map/river.json';
import roads from '../../../data/map/roads.json';
import profiles from '../../../data/terrain/profiles.json';
import type { MapData } from '../../../tools/map/types.ts';
import { exposeGame } from '../../../tools/shot/expose.ts';
import type { CameraPose } from '../../../tools/shot/pose.ts';
import { runInBrowser } from '../../engine/browser.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { loadSystems, SystemOrder, systems } from '../../engine/registry.ts';
import { settings } from '../../engine/settings.ts';
import { clock } from '../../render/sky/clock.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import { streaming } from '../../world/streaming/index.ts';
import { lightStreets } from '../../street-lamps.ts';
import { loadTerrain } from '../../world/terrain/load.ts';
import { installOverlay } from '../overlay.ts';
import { city, ringRoad } from './city.ts';
import { drive } from './drive.ts';

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const status = find('#status', HTMLParagraphElement);
const results = find('#results', HTMLPreElement);
const copy = find('#copy', HTMLButtonElement);
const starts = [find('#start', HTMLButtonElement), find('#short', HTMLButtonElement)] as const;
// The JSON's strings and pairs are wider than the types, which the map's tests check.
const map = { districts, landmarks, rail, river, roads } as unknown as MapData;
/** Where the shot tool stands. */
const VIEWPOINTS = Object.values(cameras).map(({ position: [x = 0, , z = 0] }): [number, number] => [x, z]);
let buildings = 0;

systems.register({
  id: 'dev/city',
  order: SystemOrder.world + 80,
  create: () => ({
    async init() {
      const { near } = await loadTerrain();
      const depth = Math.min(Math.max(Number(query.get('depth') ?? 1) || 0, 0), 3);
      const plots = city(map, (x, z) => near.heightAt(x, z), depth, VIEWPOINTS);
      buildings = plots.length;
      streaming.addBuildings(plots);
    },
    dispose: () => undefined,
  }),
});

async function start(): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;
  const preset = query.get('graphics');
  if (preset === 'low' || preset === 'medium' || preset === 'high') settings.graphics.preset = preset;
  find('#panel', HTMLDivElement).hidden = query.get('panel') === '0';

  await loadSystems();
  // The sky and the other views use the graphics card outside the drawing too.
  const drawn = query.get('draw') !== '0';
  const without = (query.get('without') ?? '').split(',');
  // The tests load the city around the camera. `?walk` puts the player into it instead.
  if (!query.has('walk')) without.push('characters/player');
  const game = new Game({ systems: systems.list().filter(({ id, order }) => (drawn || order < SystemOrder.render) && !without.includes(id)) });
  const { camera } = game.camera;
  camera.far = 6000;
  camera.position.set(0, 7, 17);
  camera.lookAt(0, 1, -20);
  camera.updateProjectionMatrix();
  await game.start();
  if (drawn) await lightStreets();
  installOverlay(game);
  if (!drawn) graphics.setDraw(() => undefined);
  runInBrowser(game, canvas, fail);

  let release: (() => void) | undefined;
  exposeGame({
    renderer,
    teleport: ({ position, target, fov = 60 }: CameraPose) => {
      release?.();
      release = game.camera.pushView({
        update(own) {
          own.position.set(...position);
          own.lookAt(...target);
          own.fov = fov;
        },
      });
      return streaming.arrive(position[0], position[2]);
    },
    setTime: (hours) => {
      clock.set(hours);
    },
    setWeather: holdWeather,
  });

  const ring = ringRoad(map, profiles);
  const run = (laps: number): void => {
    for (const button of starts) button.disabled = true;
    copy.hidden = true;
    drive(game, ring, laps, (text) => {
      status.textContent = text;
    })
      .then((measured) => {
        const { vendor, architecture, description } = adapter.info;
        const report = { date: new Date().toISOString(), gpu: [vendor, architecture, description].filter(Boolean).join(' '), size: [window.innerWidth, window.innerHeight, window.devicePixelRatio].join(' x '), buildings, laps: measured };
        results.textContent = JSON.stringify(report, null, 1);
        results.hidden = copy.hidden = false;
        status.textContent = 'Finished.';
        for (const button of starts) button.disabled = false;
      })
      .catch(fail);
  };
  status.textContent = `${String(buildings)} buildings. F4 to fly, F3 for performance figures.`;
  for (const button of starts) button.disabled = false;
  starts[0].addEventListener('click', () => { run(10); });
  starts[1].addEventListener('click', () => { run(1); });
  const laps = Number(query.get('laps') ?? 0);
  if (laps > 0) run(laps);
}

copy.addEventListener('click', () => {
  navigator.clipboard.writeText(results.textContent).then(
    () => {
      status.textContent = 'Copied.';
    },
    fail,
  );
});

function fail(error: unknown): void {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
}

start().catch(fail);
