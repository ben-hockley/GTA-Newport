/**
 * /dev/gym: a hall with stairs, slopes, gaps, walls, ladders and a pool, to try out how the player moves.
 *
 * `at` is one of the places in the panel. `panel=0` hides it. `demo` moves the player without anyone at the keys, and
 * `from` skips the first seconds of it, which makes it work with the shot tool:
 * `npm run shot -- --page "/dev/gym?demo=vault&from=1.4&panel=0"`. `view=side` looks from the side.
 * `time`, `season` and `weather` work as in the game.
 */
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BoxGeometry, type BufferGeometry, CanvasTexture, DoubleSide, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, SRGBColorSpace, Vector3, WebGPURenderer,
} from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import '../../characters/animation/animation.system.ts';
import '../../characters/player/player.system.ts';
import '../../audio/audio.system.ts';
import { runInBrowser } from '../../engine/browser.ts';
import '../../engine/camera/shake.system.ts';
import type { DamageHit, System, World } from '../../engine/contracts.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { DEFAULT_BINDINGS } from '../../engine/input/bindings.ts';
import { materials, type MaterialName } from '../../engine/materials.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import '../../render/materials/materials.system.ts';
import '../../render/pipeline/pipeline.system.ts';
import { clock } from '../../render/sky/clock.ts';
import '../../render/sky/sky.system.ts';
import { holdWeather } from '../../render/weather/weather.system.ts';
import { installOverlay } from '../overlay.ts';
import { buildCourse, LABELS, LADDERS, PIECES, POOL, START } from './course.ts';
import { type Demo, DEMOS } from './demos.ts';

const PLACES: Readonly<Record<string, readonly [x: number, y: number, z: number]>> = {
  Start: [START.x, START.y, START.z],
  Stairs: [11.5, 0, -4],
  Slopes: [-20, 0, -5],
  'Walls to vault': [-4, 0, 6],
  'Blocks to climb': [-1, 0, 0.5],
  Gaps: [19.5, 3, 18],
  Ladders: [27, 0, -5],
  'Highest tower': [27, 10.4, -24],
  Pool: [-20, 0, 10],
  Alley: [-4.25, 0, -15],
  'Low passage': [0.5, 0, -17],
  Room: [17, 0, -22],
  Rubble: [-18, 0, -21],
};
const HEALTH = 200;
const MEASURED = 12;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const status = find('#status', HTMLParagraphElement);

function createLabel(text: string): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.font = '600 60px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.lineWidth = 12;
    pen.strokeStyle = '#11161a';
    pen.fillStyle = '#f6f4ec';
    pen.strokeText(text, 256, 68);
    pen.fillText(text, 256, 68);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(2.4, 0.45), new MeshStandardNodeMaterial({ map, transparent: true, alphaTest: 0.3, roughness: 1, side: DoubleSide }));
}

/** The hall, and someone's health so that falls hurt. */
class Gym implements System {
  health = HEALTH;
  readonly maxHealth = HEALTH;
  #world: World | undefined;

  async init(world: World): Promise<void> {
    this.#world = world;
    buildCourse(world.physics);
    const kinds = new Map<MaterialName, BufferGeometry[]>();
    for (const { material, corners } of PIECES) kinds.set(material, [...(kinds.get(material) ?? []), new ConvexGeometry([...corners])]);
    for (const [name, shapes] of kinds) {
      const mesh = new Mesh(mergeGeometries(shapes), await materials.get(name, { mapping: 'world' }));
      mesh.castShadow = mesh.receiveShadow = true;
      world.scene.add(mesh);
    }
    const metal = new MeshStandardNodeMaterial({ color: 0x4a5257, metalness: 0.7, roughness: 0.5 });
    for (const { x, z, bottom, top, outX, outZ } of LADDERS) {
      const bars = [-0.21, 0.21].map((side) => new BoxGeometry(0.05, top - bottom + 0.95, 0.05).translate(side, (top + bottom + 0.95) / 2, 0));
      for (let y = bottom + 0.15; y < top; y += 0.29) bars.push(new BoxGeometry(0.4, 0.03, 0.03).translate(0, y, 0));
      const mesh = new Mesh(mergeGeometries(bars), metal);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = Math.atan2(outX, outZ);
      mesh.castShadow = true;
      world.scene.add(mesh);
    }
    for (const { text, at } of LABELS) {
      const mesh = createLabel(text);
      mesh.position.set(...at);
      world.scene.add(mesh);
    }
    const { west, east, north, south, water } = POOL;
    const surface = new Mesh(new PlaneGeometry(east - west, south - north).rotateX(-Math.PI / 2), new MeshPhysicalNodeMaterial({ color: 0x2b5a5e, roughness: 0.08, transparent: true, opacity: 0.72 }));
    surface.position.set((west + east) / 2, water, (north + south) / 2);
    world.scene.add(surface);

    world.attach(world.player, 'damageable', this);
    const lever = world.createEntity();
    world.attach(lever, 'interactable', {
      position: { x: START.x + 2, y: 1, z: START.z - 3 },
      radius: 1.8,
      prompt: 'Heal',
      canInteract: () => this.health < HEALTH,
      interact: () => {
        this.health = HEALTH;
      },
    });
  }

  applyDamage(hit: Readonly<DamageHit>): void {
    const lost = Math.min(this.health, hit.amount);
    this.health -= lost;
    if (this.#world) this.#world.events.emit('damage', { target: this.#world.player, hit, healthLost: lost });
    if (this.health <= 0) this.health = HEALTH; // Nobody dies in the gym.
  }

  dispose(): void {
    // The page goes with it.
  }
}
const gym = new Gym();

/** Presses the keys of a demo. */
function play(game: Game, demo: Demo, time: number, held: Set<string>): void {
  const wanted = new Set(demo.keys.filter(([, from, to]) => time >= from && time < to).map(([key]) => key));
  for (const key of held) if (!wanted.has(key)) game.input.set(key, 0);
  for (const key of wanted) if (!held.has(key)) game.input.set(key, 1);
  held.clear();
  for (const key of wanted) held.add(key);
}

/** Presses W again and again, and measures the time until the picture of the player has moved by a few pixels. */
async function measureDelay(game: Game, show: (text: string) => void): Promise<void> {
  const [forwards] = DEFAULT_BINDINGS.axes.moveY.positive ?? [];
  const person = (): Vector3 | undefined => {
    const at = game.world.get(game.world.player, 'transform')?.position;
    return at ? new Vector3().copy(at) : undefined;
  };
  const frame = (): Promise<number> => new Promise(requestAnimationFrame);
  if (forwards === undefined) return;
  const delays: number[] = [];
  teleportPlayer({ x: START.x, y: 0, z: 28 });
  await new Promise((resolve) => setTimeout(resolve, 800));
  for (let i = 0; i < MEASURED; i++) {
    // At any moment, as a finger would, and not only between frames.
    await new Promise((resolve) => setTimeout(resolve, 500 + Math.random() * 40));
    const from = person();
    const pressed = performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: forwards }));
    for (;;) {
      await frame();
      const at = person();
      if (!from || !at) return;
      if (at.distanceTo(from) > 0.02 || performance.now() - pressed > 1000) break;
    }
    // What is drawn is up to one step behind. Then wait until the graphics card has finished it.
    await frame();
    await (graphics.renderer.backend as unknown as { device: GPUDevice }).device.queue.onSubmittedWorkDone();
    delays.push(performance.now() - pressed);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: forwards }));
  }
  const sorted = delays.toSorted((a, b) => a - b);
  show(`From the key to a picture that has moved: ${String(Math.round(sorted[sorted.length >> 1] ?? 0))} ms, at worst ${String(Math.round(sorted.at(-1) ?? 0))} ms. The limit is 100 ms.`);
}

async function start(): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  graphics.renderer = renderer;

  systems.register({ id: 'dev/gym', order: SystemOrder.world, create: () => gym });
  const game = new Game({ systems: systems.list() });
  const { camera } = game.camera;
  camera.far = 1000;
  await game.start();
  const { world } = game;
  installOverlay(game);

  const demo = DEMOS[query.get('demo') ?? ''];
  const place = PLACES[query.get('at') ?? ''] ?? demo?.at ?? PLACES.Start ?? [0, 0, 0];
  const go = ([x, y, z]: readonly [number, number, number]): void => {
    teleportPlayer({ x, y, z });
  };
  go(place);

  let time = 0;
  const held = new Set<string>();
  const advance = (dt: number): void => {
    if (demo) play(game, demo, (time += dt), held);
  };
  if (demo) {
    // Skips into it without drawing.
    const release = graphics.setDraw(() => undefined);
    const steps = Math.round(Number(query.get('from') ?? 0) * 60);
    for (let i = 0; i <= steps + 12; i++) {
      if (i >= 12) advance(1 / 60);
      game.frame(1000 + (i * 1000) / 60);
    }
    release();
    if (query.get('view') === 'side') {
      const [dx, dy, dz] = demo.side ?? [4.5, 1.1, 0];
      game.camera.pushView({
        update: (own) => {
          const at = world.get(world.player, 'transform')?.position;
          if (!at) return;
          own.position.set(at.x + dx, at.y + dy, at.z + dz);
          own.lookAt(at.x, at.y + 0.95, at.z);
          own.fov = 45;
        },
      });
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
  const places = find('#place', HTMLSelectElement);
  places.replaceChildren(...Object.keys(PLACES).map((name) => new Option(name, name)));
  places.addEventListener('change', () => {
    const chosen = PLACES[places.value];
    if (chosen) go(chosen);
    places.blur();
  });
  const click = (id: string, action: () => void): void => {
    const button = find(id, HTMLButtonElement);
    button.addEventListener('click', () => {
      // Otherwise the jump key would press it again.
      button.blur();
      action();
    });
  };
  const result = find('#result', HTMLParagraphElement);
  click('#delay', () => {
    measureDelay(game, (text) => {
      result.textContent = text;
      result.hidden = false;
    }).catch(fail);
  });
  click('#blast', () => {
    const at = world.get(world.player, 'transform')?.position;
    if (at) world.events.emit('explosion', { position: { x: at.x, y: at.y, z: at.z - 8 }, radius: 6, damage: 0, source: null });
  });
  const state = find('#state', HTMLParagraphElement);
  setInterval(() => {
    const at = world.get(world.player, 'transform')?.position;
    state.textContent = at ? `Health ${String(Math.round(gym.health))} of ${String(HEALTH)}. At ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)}.` : '';
  }, 250);
  let before = performance.now();
  const tick = (now: number): void => {
    advance(Math.min(0.1, (now - before) / 1000));
    before = now;
    if (world.input.pressed('reload')) go(PLACES.Start ?? [0, 0, 0]);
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
