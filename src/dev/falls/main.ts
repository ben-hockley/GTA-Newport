/**
 * /dev/falls: a road where people are hit by cars, bullets, bats and blasts, and fall off a roof.
 *
 * `demo` is one of the names in HITS and plays it once, as the page loads. `from` skips the first seconds, which makes it
 * work with the shot tool: `npm run shot -- --page "/dev/falls?demo=car-60&from=0.6&panel=0"`.
 * `view` is `side` (default), `wide`, `close`, `low`, `front`, `top` or `game`. `who=player` hits the player instead, and `seed` picks
 * another person. With `follow=1` the camera goes along with them.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, Mesh, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import '../../audio/audio.system.ts';
import '../../characters/animation/animation.system.ts';
import '../../characters/people/people.system.ts';
import '../../characters/player/player.system.ts';
import '../../characters/ragdoll/ragdoll.system.ts';
import { actors } from '../../engine/actors.ts';
import { runInBrowser } from '../../engine/browser.ts';
import '../../engine/camera/shake.system.ts';
import type { CameraView, DamageHit, EntityId, System, World } from '../../engine/contracts.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { collisionGroups } from '../../engine/layers.ts';
import { type MaterialName, materials } from '../../engine/materials.ts';
import { people, type Person } from '../../engine/people.ts';
import { ragdolls } from '../../engine/ragdolls.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { armoury } from '../../engine/weapons.ts';
import '../../gameplay/health/health.system.ts';
import '../../gameplay/weapons/weapons.system.ts';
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
import { giveEveryWeapon } from '../weapons.ts';

/** Where the person stands, and the player. */
const SPOT = new Vector3(0, 0, 0);
const START = new Vector3(5.5, 0, 5);
const ROOF = new Vector3(-10, 6, -4);
/** Middle and half size. */
const BOXES: readonly (readonly [MaterialName, readonly [number, number, number], readonly [number, number, number], surface?: string])[] = [
  ['asphalt', [0, -0.5, -20], [60, 0.5, 90], 'asphalt'],
  ['paving-slabs', [8, 0.06, -20], [3.5, 0.06, 60], 'paving'],
  ['red-brick', [11.8, 1.2, -20], [0.2, 1.2, 60]],
  ['red-brick', [ROOF.x - 2, ROOF.y / 2, ROOF.z], [2.4, ROOF.y / 2, 3]],
];
/** Seconds that a dead person lies before another takes the place. */
const LIES = 6;

type Hit = (world: World, who: EntityId, at: Readonly<Vector3>) => void;
const cars: Vehicle[] = [];

const car = (kmh: number, model = 'hatchback'): Hit => (world, _, at) => {
  for (const old of cars.splice(0)) vehicles.remove(old.entity);
  const vehicle = vehicles.spawn(model, { x: at.x - 0.25, y: 0, z: at.z + 3 + kmh / 8 }, 0);
  vehicle.body.setLinvel({ x: 0, y: 0, z: -kmh / 3.6 }, true);
  cars.push(vehicle);
  // Brakes too late.
  const stop = world.events.on('damage', ({ hit }) => {
    if (hit.type !== 'collision') return;
    stop();
    vehicle.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: false });
  });
};
const blow = (hit: Pick<DamageHit, 'amount' | 'type'> & Partial<DamageHit>, push: number, height: number, up = 0): Hit => (world, who, at) => {
  world.get(who, 'damageable')?.applyDamage({ source: null, point: { x: at.x, y: at.y + height, z: at.z + 0.15 }, impulse: { x: 0, y: up, z: -push }, ...hit });
};
const HITS: Readonly<Record<string, Hit>> = {
  'car-15': car(15),
  'car-30': car(30),
  'car-60': car(60),
  'van-30': car(30, 'van'),
  'van-60': car(60, 'van'),
  punch: blow({ amount: 14, type: 'melee', bodyPart: 'head' }, 60, 1.6),
  bat: blow({ amount: 46, type: 'melee', bodyPart: 'torso' }, 260, 1.3),
  shot: blow({ amount: 200, type: 'bullet', bodyPart: 'torso' }, 7, 1.35),
  shotgun: blow({ amount: 200, type: 'bullet', bodyPart: 'torso' }, 130, 1.3),
  blast: blow({ amount: 60, type: 'explosion' }, 380, 0.8, 330),
  roof: (_, who) => {
    ragdolls.drop(who, { velocity: { x: 2.6, y: 0.5, z: 0 } });
  },
};
/** Where the camera is and looks. */
const VIEWS: Readonly<Record<string, readonly [at: readonly [number, number, number], to: readonly [number, number, number], fov: number]>> = {
  side: [[6.2, 1.7, -1.5], [0, 0.9, -3], 55],
  wide: [[9.5, 2.2, -7], [0, 1, -7.5], 62],
  close: [[2.7, 1.3, -1.2], [0, 0.6, -0.6], 45],
  low: [[3.1, 1.5, 0.6], [0, 0.45, 0], 45],
  front: [[1.6, 1.4, -9], [0, 0.8, 0], 40],
  top: [[1.5, 6, -2], [0, 0, -2.4], 50],
};

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const status = find('#status', HTMLParagraphElement);

class Falls implements System {
  #world: World | undefined;
  person: Person | undefined;
  #seed = Number(query.get('seed') ?? 11);
  #dead = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    for (const [material, at, half, surface] of BOXES) {
      const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at));
      if (surface) body.userData = { surface };
      world.physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(collisionGroups('static')), body);
      const mesh = new Mesh(new BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2), await materials.get(material, { mapping: 'world' }));
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      world.scene.add(mesh);
    }
    vehicles.spawn('van', { x: -4, y: 0, z: 14 }, 0);
    vehicles.spawn('hatchback', { x: 4, y: 0, z: 14 }, 0);
  }

  /** Someone who stands there, unhurt. */
  stand(at: Readonly<Vector3>): Person {
    const old = this.person;
    if (old && !old.held && this.#world?.get(old.entity, 'damageable')?.health === 100) {
      old.place(at, this.#heading);
      return old;
    }
    old?.dispose();
    const person = people.create({ seed: this.#seed++, level: 0 });
    person.place(at, this.#heading);
    person.solid = true;
    this.person = person;
    this.#dead = 0;
    return person;
  }

  get #heading(): number {
    return Number(query.get('heading') ?? 1.2);
  }

  hit(name: string, player: boolean): void {
    const [world, hit] = [this.#world, HITS[name]];
    if (!world || !hit) return;
    const at = name === 'roof' ? ROOF : SPOT;
    if (player) hit(world, world.player, new Vector3().copy(actors.of(world.player)?.feet ?? START));
    else hit(world, this.stand(at).entity, at);
  }

  fixedUpdate(dt: number): void {
    const { person } = this;
    if (!person || this.#world?.get(person.entity, 'damageable')?.health !== 0) return;
    this.#dead += dt;
    if (this.#dead > LIES) this.stand(SPOT);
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

  const falls = new Falls();
  systems.register({ id: 'dev/falls', order: SystemOrder.vehicles + 60, create: () => falls });
  const game = new Game({ systems: systems.list() });
  game.camera.camera.far = 1000;
  await game.start();
  installOverlay(game);

  const demo = query.get('demo');
  const onPlayer = query.get('who') === 'player';
  teleportPlayer(onPlayer ? SPOT : START);
  giveEveryWeapon();
  armoury.hold(query.get('weapon') ?? 'fists');
  if (demo) {
    // Skips into it without drawing, so everything has settled and the picture is always the same.
    const release = graphics.setDraw(() => undefined);
    const steps = Math.round(Number(query.get('from') ?? 0) * 60);
    if (!onPlayer) falls.stand(demo === 'roof' ? ROOF : SPOT);
    for (let i = -60; i <= steps; i++) {
      if (i === 0) falls.hit(demo, onPlayer);
      game.frame(1000 + ((i + 60) * 1000) / 60);
    }
    release();
  } else falls.stand(SPOT);
  const view = VIEWS[query.get('view') ?? (demo ? 'side' : 'game')];
  if (view) {
    const [at, to, fov] = view;
    // Where the person went.
    const follow = query.get('follow') === '1';
    const beside: CameraView = {
      update: (own) => {
        const object = follow ? actors.of(onPlayer ? game.world.player : (falls.person?.entity ?? game.world.player))?.object : undefined;
        const z = object?.position.z ?? 0;
        const x = object?.position.x ?? (demo === 'roof' ? ROOF.x + 2 : 0);
        own.position.set(at[0] + x, at[1], at[2] + z + (demo === 'roof' && !follow ? ROOF.z : 0));
        own.lookAt(to[0] + x, to[1], to[2] + z + (demo === 'roof' && !follow ? ROOF.z : 0));
        own.fov = fov;
        own.near = 0.05;
      },
    };
    game.camera.pushView(beside);
  }
  runInBrowser(game, canvas, (error) => {
    fail(error);
  });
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
  for (const [id, player] of [['#people', false], ['#player', true]] as const) {
    for (const name of Object.keys(HITS)) {
      if (player && name === 'roof') continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name.replace('-', ' ');
      button.addEventListener('click', () => {
        button.blur();
        falls.hit(name, player);
      });
      find(id, HTMLDivElement).append(button);
    }
  }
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
