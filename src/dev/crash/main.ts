/**
 * /dev/crash: cars that are crashed, shot at, burnt and blown up.
 *
 * `demo` is one of the names in `demos.ts`, `car` a name from `data/handling/` and `speed` in km/h. `from` skips the first
 * seconds, which makes it work with the shot tool:
 * `npm run shot -- --page "/dev/crash?demo=wall&speed=60&from=1.5&view=front&panel=0"`.
 * `view` is one of the names below, and otherwise it is the game's camera. `panel=0` hides the panel. `repair=1` puts all
 * back before the picture is taken. `time`, `season` and `weather` work as in the game.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, CylinderGeometry, Mesh, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import '../../audio/audio.system.ts';
import '../../characters/animation/animation.system.ts';
import '../../characters/people/people.system.ts';
import '../../characters/player/player.system.ts';
import '../../characters/ragdoll/ragdoll.system.ts';
import { runInBrowser } from '../../engine/browser.ts';
import '../../engine/camera/shake.system.ts';
import type { System, World } from '../../engine/contracts.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { lamps } from '../../engine/lamps.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { materials, type MaterialName } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { armoury } from '../../engine/weapons.ts';
import '../../gameplay/health/health.system.ts';
import '../../gameplay/weapons/weapons.system.ts';
import { WEAPONS } from '../../gameplay/weapons/catalogue.ts';
import '../../render/effects/effects.system.ts';
import '../../render/materials/materials.system.ts';
import '../../render/pipeline/pipeline.system.ts';
import { clock } from '../../render/sky/clock.ts';
import '../../render/sky/sky.system.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import '../../ui/hud.system.ts';
import '../../vehicles/damage/damage.system.ts';
import '../../vehicles/interaction/interaction.system.ts';
import '../../vehicles/physics/vehicles.system.ts';
import '../../vehicles/visual/visual.system.ts';
import { installOverlay } from '../overlay.ts';
import { giveEveryWeapon } from '../weapons.ts';
import { DEMOS, PARK, POST, type Stage } from './demos.ts';

/** Middle and half size. The ground is flat, at 0. */
const BOXES: readonly (readonly [MaterialName, readonly [number, number, number], readonly [number, number, number], surface?: string])[] = [
  ['asphalt-worn', [0, -0.5, 0], [90, 0.5, 90], 'asphalt'],
  ['concrete-cast', [0, 1.1, -0.4], [5, 1.1, 0.4]],
  // Houses behind, so that smoke is seen against something.
  ['red-brick', [-4, 4, -24], [22, 4, 4]],
  ['render', [24, 3.4, -24], [6, 3.4, 4]],
  ['bath-stone', [44, 5, -25], [14, 5, 4]],
  ['red-brick-old', [-44, 3.2, -14], [5, 3.2, 20]],
  ['yellow-brick', [62, 4.2, 4], [4, 4.2, 24]],
];
/** Where the camera is and looks, from what happens. */
const VIEWS: Readonly<Record<string, readonly [at: readonly [number, number, number], to: readonly [number, number, number], fov: number]>> = {
  front: [[4.3, 2, 0.5], [0, 0.6, 1.3], 55],
  side: [[6, 1.7, 0.8], [0, 0.8, 0.5], 45],
  left: [[-4.6, 1.9, -1.4], [0, 0.7, 0.8], 48],
  nose: [[1.9, 1.5, -4.4], [0, 0.6, -0.8], 45],
  rear: [[3.8, 1.9, 5.5], [0, 0.8, 1], 48],
  across: [[-5.2, 2.3, 4.2], [0, 0.6, 0.2], 50],
  wide: [[9.5, 2.6, 8.5], [0, 1.4, 0], 55],
  far: [[17, 3.4, 20], [0, 3, -1], 52],
  street: [[4, 1.7, 26], [0, 3, 0], 55],
  top: [[2, 7.5, 5], [0, 0, 0], 50],
};
const START = new Vector3(52, 0, 14);

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const status = find('#status', HTMLParagraphElement);
const chosen = { car: query.get('car') ?? 'hatchback', speed: Number(query.get('speed') ?? 60) };

class Crashes implements System {
  #world: World | undefined;
  #stage: Stage | undefined;
  #demo: string | undefined;
  #time = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    const solid = (at: readonly [number, number, number], shape: RAPIER.ColliderDesc, surface?: string): void => {
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at));
      if (surface) body.userData = { surface };
      world.physics.createCollider(shape.setCollisionGroups(collisionGroups('static')), body);
    };
    for (const [material, at, half, surface] of BOXES) {
      solid(at, RAPIER.ColliderDesc.cuboid(...half), surface);
      const mesh = new Mesh(new BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2), await materials.get(material, { mapping: 'world' }));
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      world.scene.add(mesh);
    }
    solid([POST, 3, -0.09], RAPIER.ColliderDesc.cylinder(3, 0.09), 'metal');
    const post = new Mesh(new CylinderGeometry(0.06, 0.09, 6, 16), await materials.get('painted-metal'));
    post.position.set(POST, 3, -0.09);
    post.castShadow = true;
    world.scene.add(post);
    for (const [x, z] of [[POST, 0.4], [30, -8], [PARK.x, 14], [44, 12]] as const) lamps.add({ position: [x, 6, z], colour: '#ffd9a0', candela: 22, range: 26 });
  }

  play(name: string): void {
    const [world, demo] = [this.#world, DEMOS[name]];
    if (!world || !demo) return;
    this.clear();
    this.#demo = name;
    this.#time = 0;
    this.#stage = { world, model: chosen.car, speed: chosen.speed / 3.6, cars: [], people: [] };
    demo.setUp(this.#stage);
  }

  clear(): void {
    for (const car of this.#stage?.cars ?? []) vehicles.remove(car.entity);
    for (const person of this.#stage?.people ?? []) person.dispose();
    this.#stage = undefined;
  }

  repair(): void {
    for (const car of this.#stage?.cars ?? []) vehicles.repair(car);
  }

  get health(): string {
    return (this.#stage?.cars ?? []).map(({ entity }) => String(Math.round(this.#world?.get(entity, 'damageable')?.health ?? 0))).join(', ');
  }

  fixedUpdate(dt: number): void {
    if (!this.#stage || this.#demo === undefined) return;
    DEMOS[this.#demo]?.run?.(this.#stage, this.#time, dt);
    this.#time += dt;
  }

  update(): void {
    for (const { weapon, spare } of armoury.carried()) if (spare !== null && spare < 5) armoury.give(weapon, 30);
    for (const { id, thrown } of WEAPONS) if (thrown && !armoury.carried().some(({ weapon }) => weapon === id)) armoury.give(id, 5);
  }

  dispose(): void {
    // The page goes with it.
  }
}

async function start(): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;
  const crashes = new Crashes();
  systems.register({ id: 'dev/crash', order: SystemOrder.ai, create: () => crashes });
  const game = new Game({ systems: systems.list() });
  game.camera.camera.far = 1500;
  await game.start();
  installOverlay(game);
  teleportPlayer(START);
  giveEveryWeapon();
  armoury.hold(query.get('weapon') ?? 'pistol');

  const name = query.get('demo') ?? '';
  const demo = DEMOS[name];
  const side = VIEWS[query.get('view') ?? ''];
  let stayOnTop: (() => void) | undefined;
  if (side) {
    const [at, to, fov] = side;
    const [x, z] = demo?.at ?? [32, 0];
    const watch = (): (() => void) => game.camera.pushView({
      update: (camera) => {
        camera.position.set(x + at[0], at[1], z + at[2]);
        camera.lookAt(x + to[0], to[1], z + to[2]);
        camera.fov = fov;
      },
    });
    let release = watch();
    stayOnTop = () => {
      release();
      release = watch();
    };
  }
  if (demo) {
    // Skips into it without drawing, so that the picture is always the same.
    const release = graphics.setDraw(() => undefined);
    const steps = Math.round(Number(query.get('from') ?? 0) * 60);
    for (let i = -45; i <= steps; i++) {
      if (i === 0) crashes.play(name);
      game.frame(1000 + ((i + 45) * 1000) / 60);
    }
    if (query.get('repair') === '1') crashes.repair();
    release();
  } else crashes.play('shots');

  runInBrowser(game, canvas, fail);
  exposeGame({ renderer, setTime: (hours) => { clock.set(hours); }, setWeather: holdWeather, teleport: () => undefined });

  const panel = find('#panel', HTMLDivElement);
  panel.hidden = query.get('panel') === '0';
  const cars = find('#panel [name=car]', HTMLSelectElement);
  cars.replaceChildren(...vehicles.models.map((model) => new Option(model, model, false, model === chosen.car)));
  cars.addEventListener('change', () => { chosen.car = cars.value; });
  const speed = find('#panel [name=speed]', HTMLInputElement);
  const shown = find('#panel output', HTMLOutputElement);
  const setSpeed = (): void => {
    chosen.speed = Number(speed.value);
    shown.value = `${speed.value} km/h`;
  };
  speed.value = String(chosen.speed);
  setSpeed();
  speed.addEventListener('input', setSpeed);
  const press = (button: HTMLButtonElement, act: () => void): void => {
    button.addEventListener('click', () => {
      button.blur();
      act();
    });
  };
  for (const [id, each] of Object.entries(DEMOS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = each.name;
    press(button, () => {
      crashes.play(id);
      teleportPlayer({ x: each.at[0] + 8, y: 0, z: each.at[1] + 11 });
    });
    find('#demos', HTMLDivElement).append(button);
  }
  press(find('#repair', HTMLButtonElement), () => { crashes.repair(); });
  press(find('#reset', HTMLButtonElement), () => {
    crashes.play('shots');
    teleportPlayer(START);
  });
  const state = find('#state', HTMLParagraphElement);
  const tick = (): void => {
    stayOnTop?.();
    state.textContent = `Health: ${crashes.health}`;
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
