/**
 * /dev/range: a shooting range, with people and boards at 5, 25 and 80 m, things to hide behind, and two cars.
 *
 * `demo` presses the keys by itself: see `demos.ts` for its names. `from` skips the first seconds, which makes it work
 * with the shot tool: `npm run shot -- --page "/dev/range?demo=rifle&from=1&view=side&panel=0"`.
 * `view` is `side`, `left`, `front`, `hands` or `top` for a camera beside the player, and otherwise it is the game's.
 * `panel=0` hides the panel. `time`, `season` and `weather` work as in the game.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, CanvasTexture, Mesh, MeshStandardNodeMaterial, PlaneGeometry, SRGBColorSpace, Vector3, WebGPURenderer } from 'three/webgpu';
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
import { vehicles } from '../../engine/vehicles.ts';
import { armoury } from '../../engine/weapons.ts';
import '../../gameplay/weapons/weapons.system.ts';
import { WEAPONS } from '../../gameplay/weapons/catalogue.ts';
import '../../render/materials/materials.system.ts';
import '../../render/pipeline/pipeline.system.ts';
import { clock } from '../../render/sky/clock.ts';
import '../../render/sky/sky.system.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import '../../ui/hud.system.ts';
import '../../vehicles/interaction/interaction.system.ts';
import '../../vehicles/physics/vehicles.system.ts';
import '../../vehicles/visual/visual.system.ts';
import { installOverlay } from '../overlay.ts';
import { type Demo, DEMOS } from './demos.ts';
import { Target } from './target.ts';

const START = new Vector3(0, 0, 0);
/** Where people and boards stand. */
const PEOPLE = [[-2, -5], [0, -25], [-3, -80], [2.2, -25]] as const;
const BOARDS = [[1.6, -5], [4.4, -25], [2, -80]] as const;
const CARS = [{ model: 'hatchback', x: -9.5, z: -1.2, heading: Math.PI / 2 }, { model: 'saloon', x: -20, z: 0, heading: 0 }] as const;
/** Middle and half size. */
const BOXES: readonly (readonly [MaterialName, readonly [number, number, number], readonly [number, number, number], surface?: string])[] = [
  ['asphalt', [0, -0.5, -40], [60, 0.5, 90], 'asphalt'],
  ['grass', [-30, 0.02, -20], [6, 0.05, 20], 'grass'],
  ['red-brick', [0, 3, -86], [60, 3, 0.3]],
  // To crouch behind, to stand behind, and a pair of pillars to run between.
  ['red-brick', [8, 0.55, 0], [1.6, 0.55, 0.16]],
  ['red-brick', [15.8, 1.35, 0], [1.6, 1.35, 0.16]],
  ['bath-stone', [8.6, 0.55, -6], [1.2, 0.55, 0.3]],
  ['concrete-cast', [13.4, 1.2, -7], [0.4, 1.2, 0.4]],
];
/** Where the camera is and looks, in the space of the player: right, up, ahead. */
const SIDES: Readonly<Record<string, readonly [at: readonly [number, number, number], to: readonly [number, number, number], fov: number]>> = {
  side: [[2.6, 1.5, 1.6], [0, 1.1, 0.3], 40],
  left: [[-2.6, 1.5, 1.4], [0, 1.1, 0.3], 40],
  front: [[0.7, 1.5, 3], [0, 1.1, 0], 40],
  back: [[-0.8, 1.7, -2.6], [0, 1.1, 0.4], 45],
  hands: [[0.9, 1.65, 1.1], [0, 1.4, 0.3], 34],
  fist: [[1.3, 1.1, 0.9], [0.25, 0.95, 0.1], 34],
  wide: [[5, 2.4, 3], [0, 0.9, 0.5], 45],
  // Over the roof, to see an arm out of the right window. Shots go where the camera looks.
  over: [[-1.9, 2.9, 0.4], [1.1, 1.1, 0], 45],
  top: [[1.2, 5.4, -0.6], [0, 0, 0.6], 40],
};

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

/** Of the mouse, for each pixel. */
const RADIANS = 0.0022;
const query = new URLSearchParams(location.search);
const status = find('#status', HTMLParagraphElement);

/** Rings, each 10 cm wide. */
function board(): MeshStandardNodeMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  context.fillStyle = '#d8d2bf';
  context.fillRect(0, 0, 512, 512);
  for (let ring = 5; ring > 0; ring--) {
    context.beginPath();
    context.arc(256, 256, ring * 51.2, 0, 2 * Math.PI);
    context.fillStyle = ring % 2 === 1 ? '#26313a' : '#d8d2bf';
    context.fill();
  }
  context.fillStyle = '#c8452f';
  context.beginPath();
  context.arc(256, 256, 18, 0, 2 * Math.PI);
  context.fill();
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return new MeshStandardNodeMaterial({ map, roughness: 0.8 });
}

class Range implements System {
  readonly #targets: Target[] = [];

  async init(world: World): Promise<void> {
    for (const [material, at, half, surface] of BOXES) {
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at));
      if (surface) body.userData = { surface };
      world.physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups('static')), body);
      const mesh = new Mesh(new BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2), await materials.get(material, { mapping: 'world' }));
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      world.scene.add(mesh);
    }
    const paint = board();
    for (const [x, z] of BOARDS) {
      const mesh = new Mesh(new PlaneGeometry(1, 1), paint);
      mesh.position.set(x, 1.5, z + 0.031);
      mesh.receiveShadow = true;
      world.scene.add(mesh);
      const back = new Mesh(new BoxGeometry(1.06, 2.03, 0.06), new MeshStandardNodeMaterial({ color: '#6d5a41', roughness: 0.9 }));
      back.position.set(x, 1.015, z);
      back.castShadow = true;
      world.scene.add(back);
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 1.015, z));
      world.physics.createCollider(RAPIER.ColliderDesc.cuboid(0.53, 1.015, 0.03).setCollisionGroups(collisionGroups('static')), body);
    }
    const { PeopleFactory } = await import('../../characters/appearance/person.ts');
    const [factory, clips] = await Promise.all([PeopleFactory.load(graphics.renderer), loadClips()]);
    PEOPLE.forEach(([x, z], i) => {
      const person = factory.create(createAppearance(5 + i));
      // Towards the player.
      person.object.position.set(x, 0, z);
      person.object.rotation.y = Math.PI;
      world.scene.add(person.object);
      const animator = new CharacterAnimator(person, clips);
      animators.add(animator, true);
      this.#targets.push(new Target(world, animator, x, z));
    });
    for (const { model, x, z, heading } of CARS) vehicles.spawn(model, { x, y: 0, z }, heading);
  }

  update(dt: number): void {
    for (const target of this.#targets) target.update(dt);
    for (const { weapon, spare } of armoury.carried()) if (spare !== null && spare < 5) armoury.give(weapon, 30);
    for (const { id, thrown } of WEAPONS) if (thrown && !armoury.carried().some(({ weapon }) => weapon === id)) armoury.give(id, 5);
  }

  dispose(): void {
    // The page goes with it.
  }
}

/** In a car the camera is another one, so this moves the mouse. */
function turn(game: Game, yaw: number, pitch: number): void {
  const way = game.camera.camera.getWorldDirection(new Vector3());
  const left = yaw - Math.atan2(-way.x, -way.z);
  game.input.look(-Math.atan2(Math.sin(left), Math.cos(left)) / RADIANS, (Math.asin(way.y) - pitch) / RADIANS);
}

/** Presses the keys of a demo. */
function play(game: Game, demo: Demo, time: number, held: Set<string>): void {
  const wanted = new Set(demo.keys.filter(([, from, to]) => time >= from && time < to).map(([key]) => key));
  for (const key of held) if (!wanted.has(key)) game.input.set(key, 0);
  for (const key of wanted) if (!held.has(key)) game.input.set(key, 1);
  held.clear();
  for (const key of wanted) held.add(key);
  for (const [at, left, up] of demo.looks ?? []) if (time >= at && time < at + 0.05) turn(game, left, up);
}

async function start(): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;

  systems.register({ id: 'dev/range', order: SystemOrder.vehicles + 60, create: () => new Range() });
  const game = new Game({ systems: systems.list() });
  game.camera.camera.far = 1000;
  await game.start();
  const { world } = game;
  installOverlay(game);

  const demo = DEMOS[query.get('demo') ?? ''];
  if (demo) teleportPlayer({ x: demo.at[0], y: 0, z: demo.at[1] });
  else teleportPlayer(START);
  armoury.hold(demo?.weapon ?? query.get('weapon') ?? 'pistol');

  let time = 0;
  /** The game has cameras of its own, which come on top of the one that was asked for. */
  let stayOnTop: (() => void) | undefined;
  const held = new Set<string>();
  const advance = (dt: number): void => {
    if (demo) play(game, demo, (time += dt), held);
  };
  const view = query.get('view') ?? '';
  if (demo) {
    // Skips into it without drawing, so everything has settled and the picture is always the same.
    const release = graphics.setDraw(() => undefined);
    const steps = Math.round(Number(query.get('from') ?? 0) * 60);
    for (let i = -45; i <= steps; i++) {
      if (i >= 0) advance(1 / 60);
      else actors.of(world.player)?.view?.look(demo.at[2], demo.at[3]);
      game.frame(1000 + ((i + 45) * 1000) / 60);
    }
    release();
    const side = SIDES[view];
    if (side) {
      const [at, to, fov] = side;
      const point = new Vector3();
      const beside: CameraView = {
        update: (own) => {
          const actor = actors.of(world.player);
          if (!actor) return;
          const { x, y, z } = actor.object.position;
          const yaw = demo.at[2];
          const place = ([right, up, ahead]: readonly [number, number, number], out: Vector3): Vector3 =>
            out.set(x + right * Math.cos(yaw) - ahead * Math.sin(yaw), y + up, z - right * Math.sin(yaw) - ahead * Math.cos(yaw));
          place(at, own.position);
          own.lookAt(place(to, point));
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
