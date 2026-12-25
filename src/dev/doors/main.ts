/**
 * /dev/doors: a row of vehicles to get into: open ones, a locked one, one with a driver, and one beside a wall.
 *
 * `demo` presses the keys by itself: see `demos.ts` for its names. `from` skips the first seconds, which makes it work
 * with the shot tool: `npm run shot -- --page "/dev/doors?demo=enter&from=2.1&view=side&panel=0"`.
 * `view` is `side`, `front`, `cabin` or `top` for a camera beside the car, and otherwise a camera of the game: `chase`,
 * `close`, `bonnet` or `cinematic`. `panel=0` hides the panel. `time`, `season` and `weather` work as in the game.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, Mesh, Object3D, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import '../../audio/audio.system.ts';
import '../../characters/animation/animation.system.ts';
import { CharacterAnimator } from '../../characters/animation/animator.ts';
import { loadClips } from '../../characters/animation/clips.ts';
import { animators } from '../../characters/animation/crowd.ts';
import { createAppearance } from '../../characters/appearance/outfits.ts';
import '../../characters/player/player.system.ts';
import { actors } from '../../engine/actors.ts';
import { runInBrowser } from '../../engine/browser.ts';
import '../../engine/camera/shake.system.ts';
import type { CameraView, System, World } from '../../engine/contracts.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { materials, type MaterialName } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import '../../render/materials/materials.system.ts';
import '../../render/pipeline/pipeline.system.ts';
import { clock } from '../../render/sky/clock.ts';
import '../../render/sky/sky.system.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import { MODES } from '../../vehicles/camera/driving-view.ts';
import '../../vehicles/interaction/interaction.system.ts';
import '../../vehicles/physics/vehicles.system.ts';
import '../../vehicles/visual/visual.system.ts';
import { installOverlay } from '../overlay.ts';
import { type Demo, DEMOS } from './demos.ts';
import { Driver } from './driver.ts';

const ROW = [
  { model: 'hatchback', x: -14 },
  { model: 'saloon', x: -8, locked: true },
  { model: 'van', x: 0 },
  { model: 'saloon', x: 6.5, driven: true },
  { model: 'hatchback', x: 14 },
  { model: 'golf-buggy', x: 20 },
  { model: 'golf-buggy', x: 25, driven: false },
  { model: 'supermini', x: 31 },
  { model: 'estate', x: 37 },
  { model: 'suv', x: 43 },
  { model: 'executive', x: 49 },
  { model: 'sports', x: 55 },
  { model: 'hot-hatch', x: 61 },
  { model: 'taxi', x: 67 },
  { model: 'police-car', x: 73 },
  { model: 'bus', x: 80 },
  { model: 'double-decker', x: 88 },
  { model: 'box-lorry', x: 96 },
  { model: 'flatbed', x: 104 },
  { model: 'articulated-lorry', x: 112 },
  { model: 'ambulance', x: 120 },
  { model: 'motorbike', x: 127 },
] as const;
const START = new Vector3(-4, 0, 9);
/** Middle and half size. The first is the ground, and the second stands beside the last car's right door. */
const BOXES: readonly (readonly [MaterialName, readonly [number, number, number], readonly [number, number, number]])[] = [
  ['asphalt', [0, -0.5, -60], [120, 0.5, 200]],
  ['red-brick', [15.4, 1.2, 0], [0.12, 1.2, 3.4]],
];
/** Where the camera is and looks, in the space of the vehicle where it began. */
const SIDES: Readonly<Record<string, readonly [at: readonly [number, number, number], to: readonly [number, number, number], fov: number]>> = {
  side: [[4.2, 1.7, -2.6], [0.6, 0.85, 0.1], 38],
  back: [[3.8, 1.7, 3.4], [0.6, 0.85, 0.1], 38],
  left: [[-4.2, 1.7, -2.6], [-0.6, 0.85, 0.1], 38],
  front: [[0.45, 1.6, -4], [0.3, 0.95, 0], 28],
  cabin: [[-0.2, 1.22, 0.02], [0.4, 0.9, -0.28], 70],
  top: [[1.4, 5.4, 0.6], [1.1, 0, 0.3], 40],
};

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const status = find('#status', HTMLParagraphElement);

class Yard implements System {
  readonly cars: Vehicle[] = [];
  #world: World | undefined;
  #driver: Driver | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    for (const [material, at, half] of BOXES) {
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at));
      body.userData = { surface: 'asphalt' };
      world.physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups('static')), body);
      const mesh = new Mesh(new BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2), await materials.get(material, { mapping: 'world' }));
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      world.scene.add(mesh);
    }
    const { PeopleFactory } = await import('../../characters/appearance/person.ts');
    const [factory, clips] = await Promise.all([PeopleFactory.shared(graphics.renderer), loadClips()]);
    const person = factory.create(createAppearance(5));
    world.scene.add(person.object);
    const animator = new CharacterAnimator(person, clips);
    animators.add(animator, true);
    this.#driver = new Driver(world.createEntity(), animator, clips);
    actors.add(this.#driver);
    this.reset();
  }

  /** Everything back to where it began. */
  reset(): void {
    const driver = this.#driver;
    for (const car of this.cars.splice(0)) vehicles.remove(car.entity);
    for (const spot of ROW) {
      const car = vehicles.spawn(spot.model, { x: spot.x, y: 0, z: 0 }, 0);
      car.locked = 'locked' in spot;
      if ('driven' in spot && driver) {
        driver.animator.stop();
        driver.hold();
        car.occupants[0] = driver.entity;
      }
      this.cars.push(car);
    }
  }

  update(dt: number): void {
    this.#driver?.update(dt);
    const hours = clock.hours;
    if (this.#world && this.#driver?.held) for (const car of this.cars) if (car.occupants[0] === this.#driver.entity) car.lights.head = hours < 7 || hours > 17.5;
  }

  dispose(): void {
    // The page goes with it.
  }
}
const yard = new Yard();

/** Presses the keys of a demo. */
function play(game: Game, demo: Demo, time: number, held: Set<string>): void {
  const wanted = new Set(demo.keys.filter(([, from, to]) => time >= from && time < to).map(([key]) => key));
  for (const key of held) if (!wanted.has(key)) game.input.set(key, 0);
  for (const key of wanted) if (!held.has(key)) game.input.set(key, 1);
  held.clear();
  for (const key of wanted) held.add(key);
}

async function start(): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;

  systems.register({ id: 'dev/doors', order: SystemOrder.vehicles + 60, create: () => yard });
  const game = new Game({ systems: systems.list() });
  game.camera.camera.far = 1000;
  await game.start();
  const { world } = game;
  installOverlay(game);

  const demo = DEMOS[query.get('demo') ?? ''];
  if (demo) teleportPlayer({ x: demo.at[0], y: 0, z: demo.at[1] });
  else teleportPlayer(START);

  let time = 0;
  /** The game has cameras of its own, which come on top of the one that was asked for. */
  let stayOnTop: (() => void) | undefined;
  const held = new Set<string>();
  const advance = (dt: number): void => {
    if (demo) play(game, demo, (time += dt), held);
  };
  const view = query.get('view') ?? '';
  const mode = MODES.findIndex((name) => name === view);
  if (demo) {
    // Skips into it without drawing, so everything has settled and the picture is always the same.
    const release = graphics.setDraw(() => undefined);
    const steps = Math.round(Number(query.get('from') ?? 0) * 60);
    let chosen = false;
    for (let i = -45; i <= steps; i++) {
      if (i >= 0) advance(1 / 60);
      const driving = world.get(world.player, 'transform') === yard.cars[demo.car];
      // The camera of the game that was asked for.
      if (mode > 0 && driving && !chosen && i > 200) {
        const presses = (i - 200) >> 2;
        game.input.set('KeyV', (i - 200) % 4 < 2 && presses < mode ? 1 : 0);
        chosen = presses >= mode;
      }
      game.frame(1000 + ((i + 45) * 1000) / 60);
    }
    release();
    const side = SIDES[view];
    const car = yard.cars[demo.car];
    if (side && car) {
      const body = new Object3D();
      const [at, to, fov] = side;
      const point = new Vector3();
      const beside: CameraView = {
        update: (own, _, alpha) => {
          car.applyBody(body, alpha);
          own.position.set(...at).applyQuaternion(body.quaternion).add(body.position);
          own.lookAt(point.set(...to).applyQuaternion(body.quaternion).add(body.position));
          own.fov = fov;
          own.near = 0.05;
        },
      };
      let release = game.camera.pushView(beside);
      stayOnTop = () => {
        release();
        release = game.camera.pushView(beside);
      };
    }
  }
  runInBrowser(game, canvas, fail);
  let release: (() => void) | undefined;
  exposeGame({
    renderer,
    setTime: (hours) => {
      clock.set(hours);
    },
    setWeather: holdWeather,
    teleport: ({ position, target, fov = 60 }) => {
      if (position[0] === 0 && position[2] === 40) return; // The shot tool's default camera.
      release?.();
      release = game.camera.pushView({
        update(own) {
          own.position.set(...position);
          own.lookAt(...target);
          own.fov = fov;
        },
      });
    },
  });

  find('#panel', HTMLDivElement).hidden = query.get('panel') === '0';
  const button = find('#reset', HTMLButtonElement);
  button.addEventListener('click', () => {
    button.blur();
    yard.reset();
    teleportPlayer(START);
  });
  let before = performance.now();
  const tick = (now: number): void => {
    advance(Math.min(0.1, (now - before) / 1000));
    before = now;
    stayOnTop?.();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  status.textContent = '';
  gameState.onChange((now) => {
    status.textContent = now === 'paused' ? 'Paused. Click the picture to carry on.' : '';
  });
}

function fail(error: unknown): void {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
}

start().catch(fail);
