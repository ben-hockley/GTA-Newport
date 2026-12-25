/**
 * /dev/vehicles: the vehicles up close, parked in a street, with the game's own sky, weather and lighting.
 *
 * The address holds what is on screen: `car` is a name from `data/handling/`, `view` one of the names below, `paint` the
 * name of a colour, `dirt` and `open` go from 0 to 1, `lights` lists some of head, brake, reverse, left, right and beacons, and
 * `panel=0` hides the panel. `time`, `weather`, `season` and `graphics` work as in the game. For example:
 * `npm run shot -- --page "/dev/vehicles?car=saloon&view=rear&time=20:30&weather=heavyRain&lights=head,brake&panel=0"`.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { runInBrowser } from '../../engine/browser.ts';
import type { System, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { lamps } from '../../engine/lamps.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { loadSystems, SystemOrder, systems } from '../../engine/registry.ts';
import { settings } from '../../engine/settings.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { clock } from '../../render/sky/clock.ts';
import { KINDS } from '../../render/weather/climate.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import { lightsOf } from '../../street-lamps.ts';
import { LOOKS, MODELS, type ModelName, OPENING } from '../../vehicles/visual/catalogue.ts';
import { HANDLING } from '../../vehicles/physics/handling.ts';
import { visuals } from '../../vehicles/visual/visuals.ts';
import { BuildingFactory, BuildingField } from '../../world/buildings/block.ts';
import { addBuildings } from '../../world/buildings/collision.ts';
import { ground, street } from '../buildings/scenes.ts';
import { installOverlay } from '../overlay.ts';
import { PROP_LIST } from '../../world/props/catalogue.ts';
import { PropField } from '../../world/props/field.ts';
import { buildMeshes } from '../../world/props/library.ts';
import { loadPropTextures } from '../../world/props/material.ts';
import { PropRenderer } from '../../world/props/renderer.ts';
import { dress } from '../../world/props/scatter.ts';

type Triple = readonly [x: number, y: number, z: number];

/** Camera and target on the car, in metres: right, up and back from the middle of its axles. */
const VIEWS = {
  'front': [[2.7, 1.55, -4.4], [0, 0.65, -0.3]],
  'rear': [[2.7, 1.6, 4.5], [0, 0.7, 0.3]],
  'side': [[4.9, 1.2, -0.2], [0, 0.72, 0]],
  'left': [[-2.9, 1.3, -4.3], [0, 0.7, -0.3]],
  'nose': [[0.4, 1.1, -4.9], [0, 0.65, 0]],
  'door': [[3, 1.5, 0.9], [0.6, 0.85, -0.2]],
  'wheel': [[1.9, 0.75, -2.3], [0.75, 0.4, -1.25]],
  'headlight': [[1.15, 1.0, -3.4], [0.62, 0.68, -1.9]],
  'tail-light': [[1.35, 1.1, 3.4], [0.62, 0.8, 1.9]],
  'cabin': [[1.15, 1.25, 0.5], [0, 0.95, -0.7]],
  'above': [[3.2, 3.4, -4.2], [0, 0.5, 0]],
  'row': [[4.6, 1.8, -6.4], [-0.4, 0.7, 4]],
  'back': [[-0.5, 1.5, 6.2], [0, 0.9, 0]],
  'far': [[6, 2.2, -28], [0, 0.8, 0]],
} as const satisfies Record<string, readonly [Triple, Triple]>;
type View = keyof typeof VIEWS;

/** All face east on the left of the road at z = -160, whose surface is 12 cm below the pavement. */
const HEADING = Math.PI / 2;
const [ROAD, KERB_LANE] = [-0.12, -163.1];
const lengthOf = (model: ModelName): number => HANDLING.get(model)?.size.length ?? 5;
/** One behind the other, with room for a door that opens to the back. */
const PLACES = new Map<ModelName, number>();
let back = -8;
for (const model of MODELS) {
  // The trailer comes with its lorry.
  if (model === 'trailer') continue;
  PLACES.set(model, back - lengthOf(model) / 2);
  back -= lengthOf(model) + (model === 'articulated-lorry' ? 10 : 2.2);
}

/** The views are made for cars. They move closer for something smaller, and away from something longer. */
const scaleOf = (model: ModelName): number => (model === 'motorbike' ? 0.5 : lengthOf(model) < 3 ? 0.68 : Math.max(1, lengthOf(model) / 4.8));

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const choose = <T extends string>(key: string, options: readonly T[], fallback: T): T => options.find((option) => option === query.get(key)) ?? fallback;
const VIEW_NAMES = Object.keys(VIEWS) as View[];

const shown = {
  car: choose('car', MODELS, 'hatchback'),
  view: choose('view', VIEW_NAMES, 'front'),
  paint: query.get('paint') ?? '',
  dirt: Number(query.get('dirt') ?? 0.3),
  open: Number(query.get('open') ?? 0),
  lights: new Set((query.get('lights') ?? '').split(',')),
};

/** Shops, houses, pavements and lamps on both sides of a few roads. */
class Street implements System {
  #world: World | undefined;
  #field: BuildingField | undefined;
  #props: PropRenderer | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    const town = street('district', 3, 0.45);
    this.#field = new BuildingField(await BuildingFactory.load(), town.plots);
    const meshes = buildMeshes(PROP_LIST);
    const props = new PropField(meshes, () => 0);
    this.#props = new PropRenderer(graphics.renderer, props, meshes, await loadPropTextures(graphics.renderer));
    const placements = town.roads.flatMap((z) => ([1, -1] as const).flatMap((side) =>
      dress([{ id: `dev-${String(z)}-${String(side)}`, line: [[-220, z], [220, z]], side, look: 'shops', offset: 5, width: 2, against: side === -1, wear: 0.45 }])));
    props.add(placements);
    for (const placement of placements) for (const light of lightsOf(placement, 0)) lamps.add(light);
    world.scene.add(this.#field.object, this.#props.object, await ground(town));
    addBuildings(world.physics, town.plots);
    world.physics.createCollider(RAPIER.ColliderDesc.cuboid(600, 1, 600).setTranslation(0, ROAD - 1, 0).setCollisionGroups(collisionGroups('static')));
    for (const minX of [-256, 0]) for (const minZ of [-384, -128]) world.events.emit('chunkLoaded', { chunk: { id: `${String(minX)} ${String(minZ)}`, minX, minZ, size: 256 } });
  }

  update(): void {
    const camera = this.#world?.camera.camera;
    if (!camera) return;
    this.#field?.update(camera);
    this.#props?.update(camera, 1);
  }

  settle(): Promise<unknown> {
    return this.#world && this.#field ? this.#field.settle(this.#world.camera.camera) : Promise.resolve();
  }

  dispose(): void {
    // The page goes with it.
  }
}

/** Parks one of each, and keeps them as the panel says. */
class Parked implements System {
  readonly cars = new Map<ModelName, Vehicle>();

  init(world: World): void {
    for (const [model, x] of PLACES) this.cars.set(model, vehicles.spawn(model, { x, y: ROAD, z: KERB_LANE }, HEADING));
    const trailer = this.cars.get('articulated-lorry')?.trailer;
    if (trailer) this.cars.set('trailer', trailer);
    world.camera.pushView({
      update: (camera) => {
        const car = this.cars.get(shown.car);
        if (!car) return;
        const [from, to] = VIEWS[shown.view];
        const scale = scaleOf(shown.car);
        place(car, from, camera.position, scale);
        camera.lookAt(place(car, to, target, scale));
        camera.fov = 45;
      },
    });
  }

  fixedUpdate(): void {
    const { lights } = shown;
    for (const [model, car] of this.cars) {
      const on = model === shown.car;
      car.lights.head = on && lights.has('head');
      car.lights.beacons = on && lights.has('beacons');
      const [left, right] = [on && lights.has('left'), on && lights.has('right')];
      car.lights.indicators = left && right ? 'hazard' : left ? 'left' : right ? 'right' : 'off';
      // These follow the pedals, and nobody is in the car.
      Object.assign(car.lights, { brake: on && lights.has('brake'), reverse: on && lights.has('reverse') });
    }
  }

  update(): void {
    const car = this.cars.get(shown.car);
    const look = car && visuals.of(car);
    if (!look) return;
    const paint = LOOKS[shown.car].colours.find(({ name }) => name === shown.paint);
    if (paint) {
      look.paint.set(paint.colour);
      look.metallic = paint.metallic;
    }
    look.dirt = shown.dirt;
    for (const part of OPENING) look.open[part] = shown.open;
  }

  dispose(): void {
    for (const car of this.cars.values()) vehicles.remove(car.entity);
  }
}

const target = new Vector3();
function place({ position }: Vehicle, [right, up, back]: Triple, out: Vector3, scale: number): Vector3 {
  const [sin, cos] = [Math.sin(HEADING), Math.cos(HEADING)];
  return out.set(position.x + (right * cos - back * sin) * scale, position.y + up * Math.max(scale, Math.min(1, scale * 1.35)), position.z + (right * sin + back * cos) * scale);
}

function connectPanel(panel: HTMLFormElement): void {
  const fill = (name: string, options: readonly string[], value: string): void => {
    find(`#panel [name=${name}]`, HTMLSelectElement).replaceChildren(...options.map((option) => new Option(option, option, false, option === value)));
  };
  const colours = (): void => { fill('paint', ['as it came', ...LOOKS[shown.car].colours.map(({ name }) => name)], shown.paint); };
  fill('car', MODELS, shown.car);
  fill('view', VIEW_NAMES, shown.view);
  fill('weather', Object.keys(KINDS), query.get('weather') ?? 'brokenCloud');
  colours();
  find('#panel [name=dirt]', HTMLInputElement).value = String(shown.dirt);
  find('#panel [name=open]', HTMLInputElement).value = String(shown.open);
  find('#panel [name=time]', HTMLInputElement).value = String(clock.hours);
  for (const box of panel.querySelectorAll<HTMLInputElement>('[name=lights]')) box.checked = shown.lights.has(box.value);
  panel.addEventListener('input', ({ target: changed }) => {
    const form = new FormData(panel);
    const read = (key: string): string => { const value = form.get(key); return typeof value === 'string' ? value : ''; };
    const car = MODELS.find((name) => name === read('car')) ?? 'hatchback';
    const other = car !== shown.car;
    Object.assign(shown, { car, view: VIEW_NAMES.find((name) => name === read('view')) ?? 'front', paint: read('paint'), dirt: Number(read('dirt')), open: Number(read('open')), lights: new Set(form.getAll('lights')) });
    if (other) colours();
    if (!(changed instanceof HTMLElement)) return;
    if (changed.getAttribute('name') === 'time') clock.set(Number(read('time')));
    if (changed.getAttribute('name') === 'weather') holdWeather(read('weather') as Weather);
  });
}

async function start(): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;
  const preset = query.get('graphics');
  if (preset === 'low' || preset === 'medium' || preset === 'high') settings.graphics.preset = preset;

  await loadSystems();
  const surroundings = new Street();
  systems.register({ id: 'dev/street', order: SystemOrder.world + 50, create: () => surroundings });
  const parked = new Parked();
  // After the vehicles, which would otherwise switch the brake lights off again.
  systems.register({ id: 'dev/parked', order: SystemOrder.gameplay, create: () => parked });
  const game = new Game({ systems: systems.list().filter(({ id }) => !/^(world|ui)\//.test(id)) });
  game.camera.camera.far = 6000;
  await game.start();
  installOverlay(game);
  connectPanel(find('#panel', HTMLFormElement));
  runInBrowser(game, canvas, fail);
  const look = (): Promise<unknown> => surroundings.settle();
  exposeGame({
    renderer,
    ready: look(),
    setTime: (hours) => { clock.set(hours); },
    setWeather: holdWeather,
    // The address says where the camera is.
    teleport: look,
  });
  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  status.textContent = '';
}

const status = find('#status', HTMLParagraphElement);
function fail(error: unknown): void {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
}

start().catch(fail);
