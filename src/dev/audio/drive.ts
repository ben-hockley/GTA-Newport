/**
 * A drive through Newport that nobody has to wait for: the real game, without pictures, with its sound recorded faster
 * than real time.
 */
import { AudioEngine } from '../../audio/audio-engine.ts';
import { type Bank, type Clip, loadBank } from '../../audio/bank.ts';
import type { System, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import { Game } from '../../engine/game.ts';
import { lightning, rainState } from '../../engine/rain.ts';
import { loadSystems, type SystemDefinition, SystemOrder, systems } from '../../engine/registry.ts';
import { GameStateMachine } from '../../engine/state.ts';
import { type SoundHandle, sounds } from '../../engine/sounds.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { currentClimate, holdWeather } from '../../render/weather/weather.system.ts';
import { clock } from '../../render/sky/clock.ts';
import { HANDLING } from '../../vehicles/physics/handling.ts';
import { ChaseView } from '../track/chase.ts';
import { Follower, Racer, Way } from './autopilot.ts';
import { findClicks, judge, toWav, type Verdict } from './judge.ts';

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
  /**
   * Plays pure tones instead of the recordings. Nothing covers a click then, so this finds the smallest that starting,
   * stopping, fading and swapping sounds could make. It says nothing about the recordings.
   */
  readonly tones?: boolean;
  readonly progress?: (share: number) => void;
}

export interface DriveReport {
  readonly verdict: Verdict;
  /** Loops that tick where their end meets their start. */
  readonly ticks: readonly string[];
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

/** The same bank with a smooth tone in place of each recording. */
function toTones(context: BaseAudioContext, bank: Bank): Bank {
  const names = Object.keys(bank) as (keyof Bank)[];
  const clips = names.map((name, n): [keyof Bank, Clip] => {
    const clip = bank[name];
    const { length, numberOfChannels, sampleRate } = clip.buffer;
    const buffer = context.createBuffer(numberOfChannels, length, sampleRate);
    // A whole number of waves in a loop.
    const waves = Math.round((90 + n * 7) * clip.seconds);
    const tone = Float32Array.from({ length }, (_, i) => {
      const along = (i / sampleRate - clip.start) / clip.seconds;
      return 0.17 * Math.sin(2 * Math.PI * waves * along) * (clip.loop ? 1 : 2 * Math.sin(Math.PI * along) ** 2);
    });
    for (let c = 0; c < numberOfChannels; c++) buffer.copyToChannel(tone, c);
    return [name, { ...clip, buffer }];
  });
  return Object.fromEntries(clips) as unknown as Bank;
}

/** Loops that tick where their end meets their start. */
function findTicks(bank: Bank): string[] {
  return Object.entries(bank).filter(([, { loop, buffer, start, seconds }]) => {
    if (!loop) return false;
    const half = Math.round((buffer.sampleRate * Math.min(seconds, 0.5)) / 2);
    const [from, to] = [Math.round(start * buffer.sampleRate), Math.round((start + seconds) * buffer.sampleRate)];
    const channel = buffer.getChannelData(0);
    const around = Float32Array.from({ length: 2 * half }, (_, i) => channel[i < half ? to - half + i : from + i - half] ?? 0);
    return findClicks(around, buffer.sampleRate, 0.0005, 3).some(({ at }) => Math.abs(at * buffer.sampleRate - half) < 8);
  }).map(([name]) => name);
}

export async function recordDrive(options: DriveOptions): Promise<DriveReport> {
  const { seconds, traffic, tones = false, progress } = options;
  await loadSystems();
  const context = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const loaded = await loadBank(context);
  const bank = tones ? toTones(context, loaded) : loaded;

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
  /** Whether something is due that happens every so many seconds. */
  const due = (every: number, first: number): boolean => frames % Math.round(every / FRAME) === Math.round(first / FRAME);
  let horn: SoundHandle | undefined;
  const frame = (): void => {
    const second = frames * FRAME;
    if (due(120, 0)) holdWeather(WEATHERS[Math.round(second / 120)] ?? 'clear');
    // What the pictures of the rain would do.
    rainState.rain.value = currentClimate().rain;
    if (currentClimate().weather === 'storm' && due(15, 5)) lightning.count++;

    // Things that happen on the way.
    const car = racer?.car;
    if (car) {
      const { x, y, z } = car.position;
      if (due(50, 30)) horn = sounds.play('car-horn', { at: car.position });
      if (due(50, 30.6)) horn?.stop();
      if (due(140, 100)) game.world.events.emit('explosion', { position: { x: x + 30, y, z: z + 20 }, radius: 8, damage: 0, source: null });
      // More at once than there are voices, all around the car.
      if ((second + 25) % 60 < 0.5) {
        for (let i = 0; i < 2; i++) {
          const [angle, away] = [frames + i * Math.PI, 4 + (frames % 30)];
          sounds.play('crash-heavy', { at: { x: x + Math.cos(angle) * away, y, z: z + Math.sin(angle) * away } });
        }
      }
    }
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
    verdict: judge(recording, RATE, tones ? 0.002 : undefined),
    ticks: findTicks(loaded),
    cost: { average: average(cost), slowest1Percent: average(last), worst: sorted.at(-1) ?? 0 },
    mostVoices,
    metres,
    rescues: racer?.rescues ?? 0,
    log,
    wav: toWav(recording, RATE),
  };
}
