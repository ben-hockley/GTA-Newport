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

async function load(context: BaseAudioContext, name: SoundFile): Promise<Clip> {
  const url = files[`../../assets/audio/${name}.ogg`];
  if (url === undefined) throw new Error(`assets/audio/${name}.ogg is missing. Run npm run assets`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load the sound ${name}: ${String(response.status)}`);
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  const recipe: SoundRecipe = SOUNDS[name];
  if (recipe.kind === 'loop') return { buffer, loop: true, start: MARGIN, seconds: recipe.seconds, takes: 1 };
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
