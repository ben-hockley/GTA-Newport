/**
 * /dev/track: a place to try out how vehicles drive, with sliders for their handling.
 *
 * `place=newport` puts the car on the real streets instead. `car` is a name from `data/handling/`.
 * `wet` goes from 0 to 1. `panel=0` hides the panel. `demo` lets the car drive itself: `slide`,
 * `slalom`, `jump`, `kerb`, `brake` or `still`; `from` skips the first seconds of it and `view` is the
 * camera, 0 to 2, which makes it work with the shot tool:
 * `npm run shot -- --page "/dev/track?car=saloon&demo=slide&from=6&panel=0"`.
 * `time`, `season`, `weather` and `graphics` work as in the game.
 */
import { WebGPURenderer } from 'three/webgpu';
import nav from '../../../data/generated/nav/lanes.json';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { runInBrowser } from '../../engine/browser.ts';
import type { DriveControls, System, Vec3, World } from '../../engine/contracts.ts';
import { Game } from '../../engine/game.ts';
import { graphics } from '../../engine/graphics.ts';
import { loadSystems, SystemOrder, systems } from '../../engine/registry.ts';
import { settings } from '../../engine/settings.ts';
import { gameState } from '../../engine/state.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { surfaceState } from '../../render/materials/surface.ts';
import { clock } from '../../render/sky/clock.ts';
import { readControls } from '../../vehicles/physics/driver.ts';
import { HANDLING, type Handling } from '../../vehicles/physics/handling.ts';
import { RoadVehicle } from '../../vehicles/physics/vehicle.ts';
import { streaming } from '../../world/streaming/index.ts';
import { installOverlay } from '../overlay.ts';
import { CarModel } from './car-model.ts';
import { ChaseView } from './chase.ts';
import { Course, START } from './course.ts';
import { TyreMarks } from './marks.ts';
import { showTuning } from './tuning.ts';

type Spot = Readonly<Vec3> & { readonly heading: number };

/** Seconds of the speed test, after two in which the cars get going. */
const TEST_SECONDS = 6;
const TEST_CARS = 40;
/** Grip on a soaked road, as a part of that on a dry one. */
const SOAKED = 0.68;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const inTown = query.get('place') === 'newport';
const status = find('#status', HTMLParagraphElement);
const wet = find('#wet', HTMLInputElement);
const course = new Course();

/** The car's part of a demo. Returns what the driver does after `time` seconds. */
type Demo = { at: Spot; drive(time: number, car: Vehicle): Partial<DriveControls> };
const DEMOS: Readonly<Record<string, Demo>> = {
  slide: { at: START, drive: (time) => (time < 4.2 ? { throttle: 1 } : time < 5 ? { steer: 1, handbrake: true } : { throttle: 0.9, steer: 0.55 }) },
  slalom: {
    at: START,
    drive: (_, car) => {
      // Round the cones, one on each side.
      const target = Math.sin(((car.position.z - 8 - 50) / 18) * Math.PI + Math.PI / 2) * 2.6;
      const facing = Math.asin(Math.min(1, Math.max(-1, 2 * (car.rotation.y * car.rotation.w))));
      return { throttle: car.speed < 13 ? 0.7 : 0.1, steer: Math.min(1, Math.max(-1, (target - car.position.x) * 0.45 + facing * 2.2)) };
    },
  },
  jump: { at: { x: 86, y: 0, z: 100, heading: 0 }, drive: () => ({ throttle: 1 }) },
  kerb: { at: { x: -41, y: 0, z: 90, heading: 0 }, drive: (time) => ({ throttle: 0.5, steer: time > 5 && time < 5.6 ? 0.5 : 0 }) },
  brake: { at: START, drive: (time) => (time < 6 ? { throttle: 1 } : { brake: 1 }) },
  still: { at: START, drive: () => ({}) },
};
const demo = DEMOS[query.get('demo') ?? ''];

/** The nearest place on a lane, facing the way it goes. */
function nearestLane(x: number, z: number): Spot {
  let best: Spot = { x: 0, y: 0, z: 0, heading: 0 };
  let nearest = Infinity;
  for (const { use, points } of nav.lanes) {
    if (use !== 'car') continue;
    for (let i = 1; i < points.length; i++) {
      const [ax = 0, ay = 0, az = 0] = points[i - 1] ?? [];
      const [bx = 0, by = 0, bz = 0] = points[i] ?? [];
      const middle = { x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2 };
      const distance = Math.hypot(middle.x - x, middle.z - z);
      if (distance >= nearest) continue;
      nearest = distance;
      best = { ...middle, heading: Math.atan2(bx - ax, az - bz) };
    }
  }
  return best;
}

/** Drives the player's car, and draws all cars. */
class Drive implements System {
  #world: World | undefined;
  #chase: ChaseView | undefined;
  readonly #marks = new TyreMarks();
  readonly #controls: DriveControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  readonly #models = new Map<Vehicle, CarModel>();
  readonly #crowd: Vehicle[] = [];
  #time = 0;
  /** Fixed steps so far. A slow computer runs fewer than 60 a second. */
  steps = 0;
  car: Vehicle | undefined;

  init(world: World): void {
    this.#world = world;
    this.#chase = new ChaseView(world);
    this.#chase.view = Number(query.get('view') ?? 0) || 0;
    world.camera.pushView(this.#chase);
    world.scene.add(this.#marks.object);
  }

  get start(): Spot {
    return inTown ? nearestLane(0, 40) : (demo?.at ?? START);
  }

  get #own(): World {
    if (!this.#world) throw new Error('The game has not started');
    return this.#world;
  }

  #add(model: string, spot: Spot, beams: boolean): Vehicle {
    const vehicle = vehicles.spawn(model, spot, spot.heading);
    const handling = HANDLING.get(model);
    if (handling) {
      const drawn = new CarModel(vehicle, handling, [...HANDLING.keys()].indexOf(model) + Math.floor(this.#models.size / 3), beams);
      this.#own.scene.add(drawn.object);
      this.#models.set(vehicle, drawn);
    }
    return vehicle;
  }

  #remove(vehicle: Vehicle): void {
    this.#models.get(vehicle)?.dispose();
    this.#models.delete(vehicle);
    vehicles.remove(vehicle.entity);
  }

  /** Swaps the player's car for another in the same place. */
  use(model: string): void {
    const { player, events } = this.#own;
    const old = this.car;
    let spot = this.start;
    if (old) {
      spot = this.#spotOf(old);
      events.emit('vehicleExited', { vehicle: old.entity, occupant: player, seat: 0 });
      this.#remove(old);
    }
    const car = this.#add(model, spot, true);
    car.occupants[0] = player;
    car.lights.head = clock.hours < 7 || clock.hours > 17;
    this.car = car;
    this.#own.attach(player, 'transform', car);
    events.emit('vehicleEntered', { vehicle: car.entity, occupant: player, seat: 0 });
    if (this.#chase) {
      this.#chase.vehicle = car;
      this.#chase.size = HANDLING.get(model)?.size ?? this.#chase.size;
    }
    if (!old) this.#chase?.jump();
  }

  #spotOf(car: Vehicle): Spot {
    const { x, y, z, w } = car.rotation;
    return { x: car.position.x, y: car.position.y + 0.1, z: car.position.z, heading: -Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) };
  }

  /** Back on its wheels: where it is, or on the nearest road in town. */
  recover(): void {
    const { car } = this;
    if (!car) return;
    const spot = inTown ? nearestLane(car.position.x, car.position.z) : { ...this.#spotOf(car), y: 0.3 };
    car.place({ x: spot.x, y: spot.y + 0.1, z: spot.z }, spot.heading);
  }

  restart(): void {
    const { start } = this;
    this.car?.place(start, start.heading);
    this.#chase?.jump();
    this.#time = 0;
    if (!inTown) course.reset();
  }

  crowd(on: boolean): void {
    for (const vehicle of this.#crowd.splice(0)) this.#remove(vehicle);
    if (!on) return;
    const models = [...HANDLING.keys()];
    const near = this.car?.position ?? START;
    for (let i = 0; i < TEST_CARS - 1; i++) {
      const [column, row] = [(i % 8) - 3.5, Math.floor(i / 8)];
      const spot = inTown ? nearestLane(near.x + column * 45, near.z + (row - 2) * 45) : { x: column * 15, y: 0, z: -10 - row * 24, heading: 0 };
      const vehicle = this.#add(models[i % models.length] ?? '', spot, false);
      vehicle.setControls({ throttle: 0.55, brake: 0, steer: i % 2 === 0 ? 0.8 : -0.8, handbrake: false });
      this.#crowd.push(vehicle);
    }
  }

  fixedUpdate(dt: number): void {
    const { input } = this.#own;
    const { car } = this;
    if (!car) return;
    this.#time += dt;
    this.steps++;
    if (demo) car.setControls({ throttle: 0, brake: 0, steer: 0, handbrake: false, ...demo.drive(this.#time, car) });
    else car.setControls(readControls(input, car.speed, this.#controls));
    if (input.pressed('reload')) this.recover();
    if (input.pressed('headlights')) car.lights.head = !car.lights.head;
    if (input.pressed('changeCamera')) this.#chase?.next();
    this.#marks.add(car);
  }

  update(_dt: number, alpha: number): void {
    for (const model of this.#models.values()) model.update(alpha);
    if (this.car) showDials(this.car);
  }

  dispose(): void {
    // The page goes with it.
  }
}

const drive = new Drive();
const [speedDial, gearDial, rpmDial, detailDial] = [find('#speed', HTMLElement), find('#gear', HTMLSpanElement), find('#rpm', HTMLMeterElement), find('#detail', HTMLSpanElement)];

function showDials({ speed, engine, wheels }: Vehicle): void {
  speedDial.textContent = `${String(Math.round(Math.abs(speed) * 2.23694))} mph`;
  gearDial.textContent = `Gear ${engine.gear < 0 ? 'R' : String(engine.gear)}, ${String(Math.round(engine.rpm / 50) * 50)} rpm`;
  rpmDial.value = engine.rpm / engine.redline;
  const sliding = wheels.filter(({ slip }) => slip > 1.6).length;
  const air = wheels.filter(({ grounded }) => !grounded).length;
  detailDial.textContent = `On ${wheels[0]?.surface ?? ''}. Sliding: ${String(sliding)}. In the air: ${String(air)}.`;
}

function setWet(world: World, wetness: number): void {
  surfaceState.wetness.value = wetness;
  world.events.emit('weatherChanged', { weather: wetness > 0.5 ? 'drizzle' : 'brokenCloud', wetness, roadGrip: 1 - (1 - SOAKED) * wetness, visibility: 5000 });
}

/** Measures what 40 cars cost, with the game running as usual. */
async function speedTest(game: Game, button: HTMLButtonElement): Promise<void> {
  const result = find('#speed-test', HTMLParagraphElement);
  button.disabled = true;
  result.hidden = false;
  result.textContent = 'Measuring for 8 seconds. Keep this window in front.';
  drive.crowd(true);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  let [frames, vehicleMs, physicsMs] = [0, 0, 0];
  const began = performance.now();
  const first = drive.steps;
  while (performance.now() - began < TEST_SECONDS * 1000) {
    await new Promise(requestAnimationFrame);
    frames++;
    for (const { id, ms } of game.timings.systems) {
      if (id.startsWith('vehicles/')) vehicleMs += ms;
      else if (id === 'engine/physics') physicsMs += ms;
    }
  }
  const seconds = (performance.now() - began) / 1000;
  const steps = Math.max(1, drive.steps - first);
  drive.crowd(false);
  result.textContent = `${String(TEST_CARS)} cars took ${((vehicleMs + physicsMs) / steps).toFixed(2)} ms per step: ${(vehicleMs / steps).toFixed(2)} for the vehicles and ${(physicsMs / steps).toFixed(2)} for the physics world. The limit is 4 ms. ${String(Math.round(frames / seconds))} fps.`;
  button.disabled = false;
}

function connectPanel(game: Game): void {
  const { world } = game;
  const place = find('#place', HTMLSelectElement);
  place.value = inTown ? 'newport' : 'track';
  place.addEventListener('change', () => {
    query.set('place', place.value);
    location.search = query.toString();
  });
  wet.addEventListener('input', () => { setWet(world, Number(wet.value)); });
  wet.addEventListener('change', () => { wet.blur(); });

  const choice = find('#car', HTMLSelectElement);
  const tuning = find('#tuning', HTMLDivElement);
  let handling: Handling | undefined;
  const apply = (): void => {
    if (handling && drive.car instanceof RoadVehicle) drive.car.retune(handling);
  };
  const tune = (): void => {
    const original = HANDLING.get(choice.value);
    if (!original) return;
    // A copy, so that the original can be brought back.
    handling = structuredClone(original);
    showTuning(tuning, handling, apply);
    apply();
  };
  choice.replaceChildren(...[...HANDLING].map(([model, { name }]) => new Option(`${name} (${model})`, model)));
  const first = query.get('car');
  if (first !== null && HANDLING.has(first)) choice.value = first;
  drive.use(choice.value);
  tune();
  choice.addEventListener('change', () => {
    drive.use(choice.value);
    tune();
    choice.blur();
  });

  const click = (id: string, action: (button: HTMLButtonElement) => void): void => {
    const button = find(id, HTMLButtonElement);
    button.addEventListener('click', () => {
      // Otherwise the handbrake key would press it again.
      button.blur();
      action(button);
    });
  };
  click('#restart', () => { drive.restart(); });
  click('#undo', tune);
  click('#many', (button) => { speedTest(game, button).catch(fail); });
  click('#copy', () => {
    navigator.clipboard.writeText(JSON.stringify(handling, null, 2)).then(() => { status.textContent = 'Copied.'; }, fail);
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
  if (!inTown) systems.register({ id: 'dev/course', order: SystemOrder.world, create: () => course });
  systems.register({ id: 'dev/drive', order: SystemOrder.vehicles, create: () => drive });
  // The track has no town around it.
  const game = new Game({ systems: systems.list().filter(({ id }) => inTown || !/^(world|ui)\//.test(id)) });
  const { camera } = game.camera;
  camera.far = 6000;
  const { x, y, z } = drive.start;
  camera.position.set(x, y + 3, z + 8);
  camera.updateProjectionMatrix();
  await game.start();
  if (inTown) await (await import('../../street-lamps.ts')).lightStreets();
  connectPanel(game);
  wet.value = query.get('wet') ?? '0';
  setWet(game.world, Number(wet.value));
  installOverlay(game);

  // Skips into a demo without drawing it.
  const skipped = Number(query.get('from') ?? 0);
  if (skipped > 0) {
    Object.assign(graphics, { draw: () => undefined });
    for (let i = 0; i <= skipped * 60; i++) game.frame(1000 + (i * 1000) / 60);
    Reflect.deleteProperty(graphics, 'draw');
  }
  runInBrowser(game, canvas, fail);
  let release: (() => void) | undefined;
  exposeGame({
    renderer,
    setTime: (hours) => { clock.set(hours); },
    teleport: ({ position, target, fov = 60 }) => {
      if (position[0] === 0 && position[2] === 40) return undefined; // The shot tool's default camera.
      release?.();
      release = game.camera.pushView({
        update(own) {
          own.position.set(...position);
          own.lookAt(...target);
          own.fov = fov;
        },
      });
      return inTown ? streaming.arrive(position[0], position[2]) : undefined;
    },
  });
  const quiet = query.get('panel') === '0';
  find('#panel', HTMLDivElement).hidden = quiet;
  find('#dials', HTMLDivElement).hidden = quiet;
  status.textContent = '';
  gameState.onChange((state) => {
    status.textContent = state === 'paused' ? 'Paused. Click the picture to carry on.' : '';
  });
}

function fail(error: unknown): void {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
}

start().catch(fail);
