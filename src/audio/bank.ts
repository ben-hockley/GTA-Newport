/** Loads the sound files. */
import { MARGIN, type SoundFile, type SoundRecipe, SOUNDS } from '../../tools/audio/sounds.ts';

const files = import.meta.glob<string>('../../assets/audio/*.ogg', { query: '?url', import: 'default', eager: true });

export interface Clip {
  readonly buffer: AudioBuffer;
  /** Goes round between `start` and `start + seconds`. */
  readonly loop: boolean;
  /** Where the loop, or the first take, begins in the buffer. */
  readonly start: number;
  /** Length of the loop, or of one take. */
  readonly seconds: number;
  readonly takes: number;
}

export type Bank = Readonly<Record<SoundFile, Clip>>;

/** How long the end of a loop blends into what comes before its start. */
const BLEND = 0.01;

/**
 * Compression leaves the end and the start of a loop slightly different, which makes a tick in every round. The file
 * also has what comes before the start, so the end can become exactly that.
 */
export function joinLoop(channel: Float32Array, start: number, length: number, blend: number): void {
  for (let i = 1; i <= blend; i++) {
    const at = start + length - i;
    const share = 1 - i / (blend + 1);
    channel[at] = (channel[at] ?? 0) * (1 - share) + (channel[start - i] ?? 0) * share;
  }
}

async function load(context: BaseAudioContext, name: SoundFile): Promise<Clip> {
  const url = files[`../../assets/audio/${name}.ogg`];
  if (url === undefined) throw new Error(`assets/audio/${name}.ogg is missing. Run npm run assets`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load the sound ${name}: ${String(response.status)}`);
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  const recipe: SoundRecipe = SOUNDS[name];
  if (recipe.kind === 'loop') {
    const samples = (seconds: number): number => Math.round(seconds * buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) joinLoop(buffer.getChannelData(c), samples(MARGIN), samples(recipe.seconds), samples(BLEND));
    return { buffer, loop: true, start: MARGIN, seconds: recipe.seconds, takes: 1 };
  }
  return { buffer, loop: false, start: MARGIN, seconds: recipe.slot, takes: recipe.kind === 'shot' ? recipe.takes.length : recipe.seeds.length };
}

export async function loadBank(context: BaseAudioContext): Promise<Bank> {
  const names = Object.keys(SOUNDS) as SoundFile[];
  const clips = await Promise.all(names.map(async (name) => [name, await load(context, name)] as const));
  return Object.fromEntries(clips) as Record<SoundFile, Clip>;
}

/** A player for a loop, connected and started somewhere inside it, so that two of the same never run in step. */
export function startLoop(context: BaseAudioContext, clip: Clip, target: AudioNode, along: number): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = clip.buffer;
  source.loop = true;
  source.loopStart = clip.start;
  source.loopEnd = clip.start + clip.seconds;
  source.connect(target);
  source.start(0, clip.start + along * clip.seconds);
  return source;
}
