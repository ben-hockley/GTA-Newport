/** Which recordings make up the sound of an engine at a moment. Plain arithmetic, so it runs without a browser. */
import type { SoundFile } from '../../tools/audio/sounds.ts';
import { clamp, smoothstep } from './hearing.ts';

export interface Layer {
  readonly sound: SoundFile;
  /** How fast the engine in the recording turns. The game's engine plays it faster or slower to match. */
  readonly rpm: number;
}

/** A four-cylinder engine fires twice in each turn. */
const firing = (hertz: number): number => hertz * 30;

export const LAYERS = [
  { sound: 'engine-idle', rpm: firing(28.6) },
  { sound: 'engine-diesel', rpm: firing(28.33) },
  { sound: 'engine-pull-low', rpm: firing(50) },
  { sound: 'engine-pull-mid', rpm: firing(105) },
  { sound: 'engine-pull-high', rpm: firing(148) },
  { sound: 'engine-coast', rpm: firing(105) },
] as const satisfies readonly Layer[];

export interface EngineMix {
  /** Volume and speed of each layer, in the order of `LAYERS`. */
  readonly volumes: Float32Array;
  readonly rates: Float32Array;
  /** Of the whole. */
  volume: number;
  /** Hertz above which the exhaust and the bonnet swallow the sound. */
  cutoff: number;
}

export const createEngineMix = (): EngineMix => ({ volumes: new Float32Array(LAYERS.length), rates: new Float32Array(LAYERS.length), volume: 0, cutoff: 1000 });

/** Diesels do not rev high. */
export const isDiesel = (redline: number): boolean => redline < 4800;

/** Shares of two neighbours that add up to the same volume all the way. */
const up = (from: number, to: number, value: number): number => Math.sin((smoothstep(from, to, value) * Math.PI) / 2);
const down = (from: number, to: number, value: number): number => Math.cos((smoothstep(from, to, value) * Math.PI) / 2);

/** `load` is how hard it works, from 0 to 1. Writes to `out`. */
export function mixEngine(rpm: number, redline: number, load: number, out: EngineMix): void {
  const { volumes, rates } = out;
  const diesel = isDiesel(redline);
  LAYERS.forEach((layer, i) => { rates[i] = clamp(rpm / layer.rpm, 0.25, 4); });

  const [low, mid, high] = [up(950, 1450, rpm) * down(1900, 2700, rpm), up(1900, 2700, rpm) * down(3400, 4300, rpm), up(3400, 4300, rpm)];
  // Without throttle the engine is pulled along by the car, and sounds hollow.
  const pull = 0.35 + 0.65 * load;
  const coast = up(1500, 2300, rpm) * (1 - load) * 0.7;
  const idle = down(950, 1700, rpm);
  volumes[0] = diesel ? 0 : idle;
  // The clatter of a diesel stays.
  volumes[1] = diesel ? Math.max(idle, 0.55 * down(2200, 3800, rpm)) : 0;
  volumes[2] = low * pull;
  volumes[3] = mid * pull;
  volumes[4] = high * pull;
  volumes[5] = coast;

  const speed = clamp(rpm / redline, 0, 1.1);
  out.volume = 0.42 + 0.33 * speed + 0.25 * load;
  out.cutoff = (diesel ? 1100 : 1500) + 3800 * speed * speed + 3200 * load * (0.3 + 0.7 * speed);
}

/** What the gauge would show in a car that only follows a line, whose engine is not simulated. */
export function cruisingRpm(speed: number, redline: number): number {
  const idle = isDiesel(redline) ? 800 : 850;
  const fast = Math.abs(speed);
  // Metres per second for each thousand rpm, by gear.
  for (const gear of [2.4, 4.2, 6.2, 8.4]) {
    const rpm = (fast / gear) * 1000;
    if (rpm < redline * 0.48) return Math.max(idle, rpm);
  }
  return Math.min(redline, Math.max(idle, (fast / 10.5) * 1000));
}
