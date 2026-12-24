/**
 * A drive through Newport that nobody has to wait for: the real game, without pictures, with its sound recorded faster
 * than real time.
 */
import { AudioEngine } from '../../audio/audio-engine.ts';
import { type Bank, loadBank } from '../../audio/bank.ts';
import type { System, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { Game } from '../../engine/game.ts';
import { lightning, rainState } from '../../engine/rain.ts';
import { loadSystems, type SystemDefinition, SystemOrder, systems } from '../../engine/registry.ts';
import { GameStateMachine } from '../../engine/state.ts';
import { sounds } from '../../engine/sounds.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { currentClimate, holdWeather } from '../../render/weather/weather.system.ts';
import { clock } from '../../render/sky/clock.ts';
import { HANDLING } from '../../vehicles/physics/handling.ts';
import { ChaseView } from '../track/chase.ts';
import { Follower, Racer, Way } from './autopilot.ts';
import { judge, toWav, type Verdict } from './judge.ts';

const RATE = 48_000;
const FRAME = 1 / 60;
/** Everything that moves. What draws needs a graphics card, and the road surface is enough. */
const NEEDED: readonly string[] = ['world/ground', 'world/roads', 'render/clock', 'render/weather', 'vehicles/physics', 'vehicles/results'];
/** Two minutes each. */
const WEATHERS: readonly Weather[] = ['clear', 'heavyRain', 'brokenCloud', 'storm', 'overcast'];

export interface DriveOptions {
  readonly seconds: number;
  readonly car: string;
  /** Other cars on the way. */
  readonly traffic: number;
  /** A lane in `data/generated/nav/lanes.json`. */
  readonly start: string;
  readonly progress?: (share: number) => void;
}

export interface DriveReport {
  readonly verdict: Verdict;
  /** Main-thread time of the sound in one frame, in milliseconds. */
  readonly cost: { readonly average: number; readonly slowest1Percent: number; readonly worst: number };
  /** Sounds at the same time, without vehicles and ambience. */
  readonly mostVoices: number;
  readonly metres: number;
  readonly rescues: number;
  /** Ten times a second. */
  readonly log: readonly { at: number; rpm: number; gear: number; load: number; mph: number; tunnel: number; roof: number }[];
  readonly wav: Blob;
}

export async function recordDrive(options: DriveOptions): Promise<DriveReport> {
  const { seconds, traffic, progress } = options;
  await loadSystems();
  const context = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const bank: Bank = await loadBank(context);

  let engine: AudioEngine | undefined;
  let racer: Racer | undefined;
  let time = 0;
  let steps = 0;
  const others: Follower[] = [];

  const driver: System = {
    init(world: World) {
      const way = new Way(options.start, 5);
      const spot = way.at(0, { x: 0, y: 0, z: 0, heading: 0 });
      const car = vehicles.spawn(options.car, spot, spot.heading);
      car.occupants[0] = world.player;
      world.attach(world.player, 'transform', car);
      racer = new Racer(car, way);
      const view = new ChaseView(world);
      view.vehicle = car;
      view.size = HANDLING.get(options.car)?.size ?? view.size;
      world.camera.pushView(view);
      const models = vehicles.models;
      for (let i = 0; i < traffic; i++) {
        // The same way at another speed, so that the car meets them again and again.
        const place = new Way(options.start, 5);
        const at = place.at(40 + i * 90, { x: 0, y: 0, z: 0, heading: 0 });
        others.push(new Follower(vehicles.spawn(models[i % models.length] ?? options.car, at, at.heading), place, 40 + i * 90, 0.8 + (i % 4) * 0.12));
      }
    },
    fixedUpdate(dt) {
      steps++;
      racer?.drive(steps * dt, dt);
      for (const other of others) other.drive(dt);
    },
    dispose: () => undefined,
  };
  const listening: System = {
    init(world: World) {
      engine = new AudioEngine(context, world, bank, 3);
      sounds.provide(engine);
    },
    fixedUpdate() { engine?.fixedUpdate(); },
    update(dt) { engine?.update(dt); },
    dispose: () => undefined,
  };
  const own: SystemDefinition[] = [
    // After the vehicles exist, and before they move.
    { id: 'dev/driver', order: SystemOrder.vehicles + 60, create: () => driver },
    { id: 'dev/listening', order: SystemOrder.audio, create: () => listening },
  ];
  const game = new Game({ systems: [...systems.list().filter(({ id }) => NEEDED.includes(id)), ...own], state: new GameStateMachine() });
  await game.start();
  clock.set(8);

  const cost: number[] = [];
  const log: { at: number; rpm: number; gear: number; load: number; mph: number; tunnel: number; roof: number }[] = [];
  let [mostVoices, metres, frames] = [0, 0, 0];
  const timing = game.timings.systems.find(({ id }) => id === 'dev/listening');
  const frame = (): void => {
    if (frames % (120 / FRAME) === 0) holdWeather(WEATHERS[(frames * FRAME) / 120] ?? 'clear');
    // What the pictures of the rain would do.
    rainState.rain.value = currentClimate().rain;
    if (currentClimate().weather === 'storm' && frames % (15 / FRAME) === 0) lightning.count++;
    const second = frames * FRAME;
    // Things that happen on the way.
    const car = racer?.car;
    if (car && frames % (50 / FRAME) === 30 / FRAME) sounds.play('car-horn', { at: car.position }).stop(0.4);
    if (car && frames % (140 / FRAME) === 100 / FRAME) game.world.events.emit('explosion', { position: { x: car.position.x + 30, y: car.position.y, z: car.position.z + 20 }, radius: 8, damage: 0, source: null });
    game.frame(1000 + second * 1000);
    if (frames > 0 && timing) cost.push(timing.ms);
    mostVoices = Math.max(mostVoices, engine?.voices.active ?? 0);
    if (car) {
      metres += Math.abs(car.speed) * FRAME;
      if (frames % 6 === 0) {
        const { rpm, gear, load } = car.engine;
        log.push({ at: second, rpm, gear, load, mph: car.speed * 2.237, tunnel: engine?.surroundings.tunnel ?? 0, roof: engine?.surroundings.roof ?? 0 });
      }
    }
    frames++;
  };

  const recording = await new Promise<Float32Array[]>((resolve, reject) => {
    // The recording stops before every frame, and goes on after it.
    const plan = (): void => {
      time += FRAME;
      if (time >= seconds - 0.01) return;
      context.suspend(time).then(() => {
        try {
          frame();
          if (frames % 300 === 0) progress?.(time / seconds);
          plan();
          void context.resume();
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }, reject);
    };
    frame();
    plan();
    context.startRendering().then((buffer) => {
      resolve([buffer.getChannelData(0), buffer.getChannelData(1)]);
    }, reject);
  });
  sounds.provide(undefined);
  engine?.dispose();
  game.dispose();

  const sorted = cost.toSorted((a, b) => a - b);
  const last = sorted.slice(Math.floor(sorted.length * 0.99));
  const average = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
  return {
    verdict: judge(recording, RATE),
    cost: { average: average(cost), slowest1Percent: average(last), worst: sorted.at(-1) ?? 0 },
    mostVoices,
    metres,
    rescues: racer?.rescues ?? 0,
    log,
    wav: toWav(recording, RATE),
  };
}
