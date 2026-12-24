/**
 * Cuts the recordings into what `sounds.ts` asks for. `npm run assets` calls this. It needs FFmpeg, which reads the
 * recordings and writes Ogg Opus.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { inside, rawFolder } from '../assets/manifest.ts';
import type { SoundEntry } from '../assets/schema.ts';
import { closeLoop, evenOut, filter, followPitch, peak, randomFrom, RATE, rms, samples, soften, steadyPitch, weaveLoop } from './signal.ts';
import { type Filters, type LoopRecipe, MARGIN, type RumbleRecipe, type ShotRecipe, type SoundRecipe, SOUNDS } from './sounds.ts';

/** Volume of loops, as the root mean square, and the highest peak of anything. */
const [LOOP_LEVEL, LOUDEST] = [0.12, 0.89];

function ffmpeg(args: readonly string[], input?: Uint8Array): Buffer {
  const { error, status, stdout, stderr } = spawnSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 2 ** 30 });
  if (error) throw new Error('FFmpeg is needed to build sounds. Install it from https://ffmpeg.org/download.html', { cause: error });
  if (status !== 0) throw new Error(`FFmpeg failed: ${stderr.toString()}`);
  return stdout;
}

function read(file: string, stereo: boolean): Float32Array[] {
  const count = stereo ? 2 : 1;
  const data = ffmpeg(['-i', file, '-ac', String(count), '-ar', String(RATE), '-f', 'f32le', '-']);
  const all = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return Array.from({ length: count }, (_, c) => Float32Array.from({ length: all.length / count }, (_unused, i) => all[i * count + c] ?? 0));
}

function clean(channels: readonly Float32Array[], { highpass, lowpass }: Filters): void {
  for (const channel of channels) {
    if (highpass !== undefined) filter(channel, 'highpass', highpass);
    // Twice, for a steeper slope.
    if (lowpass !== undefined) for (let i = 0; i < 2; i++) filter(channel, 'lowpass', lowpass);
  }
}

const scale = (channels: readonly Float32Array[], gain: number): void => {
  for (const channel of channels) for (let i = 0; i < channel.length; i++) channel[i] = (channel[i] ?? 0) * gain;
};

/** The loop itself, without its margins. */
export function makeLoop(recipe: LoopRecipe, recording: readonly Float32Array[]): Float32Array[] {
  const { pitch, grain, level, soft, from, slack = pitch ? 0.5 / pitch.hertz : 0, seed = 7 } = recipe;
  const [length, seam] = [samples(recipe.seconds), samples(recipe.seam)];
  const parts = from.map(([start, end]) => {
    const [first] = recording;
    if (pitch && first) return [steadyPitch(first, followPitch(first, pitch.guide, start, end), start, end, pitch.hertz)];
    return recording.map((channel) => channel.slice(samples(start), samples(end)));
  });
  if (level !== undefined) for (const part of parts) evenOut(part, level);
  if (soft !== undefined) for (const part of parts) for (let i = 0; i < 3; i++) soften(part, soft);
  // Parts from different moments may differ in volume.
  for (const part of parts) scale(part, LOOP_LEVEL / Math.max(1e-6, rms(part[0] ?? new Float32Array())));
  const loop = grain === undefined
    ? closeLoop(parts[0] ?? [], length, seam)
    : [weaveLoop(parts.map(([only]) => only ?? new Float32Array()), length, samples(grain), seam, samples(slack), randomFrom(seed))];
  const loud = Math.max(...loop.map(rms));
  scale(loop, Math.min(LOOP_LEVEL / loud, LOUDEST / peak(loop)));
  return loop;
}

const withMargins = (loop: Float32Array): Float32Array => {
  const margin = samples(MARGIN);
  return Float32Array.from({ length: loop.length + 2 * margin }, (_, i) => loop[(i - margin + loop.length) % loop.length] ?? 0);
};

function makeShots({ slot, takes, fadeIn = 0.003, fadeOut }: ShotRecipe, recording: readonly Float32Array[]): Float32Array[] {
  const [size, margin] = [samples(slot), samples(MARGIN)];
  const cuts = takes.map((start) => recording.map((channel) => Float32Array.from({ length: size }, (_, i) => {
    const t = i / RATE;
    return (channel[samples(start) + i] ?? 0) * Math.min(1, t / fadeIn, Math.max(0, (slot - 0.005 - t) / fadeOut));
  })));
  // Every take as loud as the others.
  for (const cut of cuts) scale(cut, LOUDEST / Math.max(1e-6, peak(cut)));
  return recording.map((_, c) => {
    const out = new Float32Array(margin * 2 + size * cuts.length);
    cuts.forEach((cut, i) => { out.set(cut[c] ?? [], margin + i * size); });
    return out;
  });
}

/** Thunder: a crack that rolls away. Noise that gets darker as it fades, in a few uneven swells. */
function makeRumble({ slot, seeds }: RumbleRecipe): Float32Array[] {
  const [size, margin] = [samples(slot), samples(MARGIN)];
  const out = new Float32Array(margin * 2 + size * seeds.length);
  seeds.forEach((seed, take) => {
    const random = randomFrom(seed);
    const swells = Array.from({ length: 7 }, (_, i) => ({ at: i === 0 ? 0.05 : random() * slot * 0.6, long: 0.25 + random() * 0.7, loud: i === 0 ? 1 : 0.35 + random() * 0.5 }));
    const cut = new Float32Array(size);
    let [low, lower, slow] = [0, 0, 0];
    for (let i = 0; i < size; i++) {
      const t = i / RATE;
      let loud = 0;
      for (const { at, long, loud: most } of swells) if (t > at) loud += most * Math.min(1, (t - at) / 0.04) * Math.exp(-(t - at) / long);
      const hertz = 60 + 500 * Math.exp(-t / 0.7);
      const share = 1 - Math.exp((-2 * Math.PI * hertz) / RATE);
      low += (random() * 2 - 1 - low) * share;
      lower += (low - lower) * share;
      slow += (lower - slow) * 0.002;
      cut[i] = (lower - slow) * loud * Math.min(1, (slot - t) / 1.5);
    }
    scale([cut], LOUDEST / peak([cut]));
    out.set(cut, margin + take * size);
  });
  return [out];
}

/** The finished sound, before it is encoded. */
export function makeSound(recipe: SoundRecipe, file: string): Float32Array[] {
  if (recipe.kind === 'rumble') return makeRumble(recipe);
  const recording = read(file, recipe.stereo ?? false);
  clean(recording, recipe);
  return recipe.kind === 'loop' ? makeLoop(recipe, recording).map(withMargins) : makeShots(recipe, recording);
}

function encode(channels: readonly Float32Array[]): Uint8Array {
  const count = channels.length;
  const all = Float32Array.from({ length: (channels[0]?.length ?? 0) * count }, (_, i) => channels[i % count]?.[Math.floor(i / count)] ?? 0);
  return new Uint8Array(ffmpeg([
    '-f', 'f32le', '-ar', String(RATE), '-ac', String(count), '-i', '-',
    // The same bytes every time, without the name of the program.
    '-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1',
    '-c:a', 'libopus', '-b:a', count === 2 ? '112k' : '80k', '-f', 'ogg', '-',
  ], new Uint8Array(all.buffer)));
}

export function buildSound(asset: SoundEntry): Map<string, Uint8Array> {
  const recipe: SoundRecipe = SOUNDS[asset.sound];
  const recording = asset.source.type === 'raw' ? asset.source.files[0] : undefined;
  const file = recording ? inside(rawFolder(asset), recording.path) : '';
  return new Map([[path.posix.basename(asset.output), encode(makeSound(recipe, file))]]);
}
