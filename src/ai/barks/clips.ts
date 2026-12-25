/** The recorded voices. Each has one file with all of its clips, which stay compressed until they are heard. */
import index from '../../../assets/audio/voices/index.json';
import { type SoundHandle, sounds, type SpeechOptions } from '../../engine/sounds.ts';
import { type Line, VOICE_NAMES, type VoiceIndex, type VoiceName } from '../../../tools/voices/lines.ts';
import type { Speech } from './talk.ts';

const files = import.meta.glob<string>('../../../assets/audio/voices/*.bin', { query: '?url', import: 'default', eager: true });
// The JSON's lists are wider than the types, which a test checks.
const PLACES = index as unknown as VoiceIndex;

export class Clips implements Speech {
  readonly #packs = new Map<VoiceName, ArrayBuffer>();

  /** Loads all voices, one after the other. Whoever talks before theirs is there, or if it is missing, has subtitles only. */
  async load(): Promise<void> {
    for (const voice of VOICE_NAMES) {
      const url = files[`../../../assets/audio/voices/${voice}.bin`];
      const response = url === undefined ? undefined : await fetch(url).catch(() => undefined);
      if (response?.ok) this.#packs.set(voice, await response.arrayBuffer());
      else console.warn(`The voice "${voice}" is missing. Its lines are subtitles only.`);
    }
  }

  length(voice: VoiceName, { text }: Line): number | undefined {
    return this.#packs.has(voice) ? PLACES[voice]?.[text]?.[2] : undefined;
  }

  async play(voice: VoiceName, { text }: Line, options: SpeechOptions): Promise<SoundHandle | undefined> {
    const place = PLACES[voice]?.[text];
    const pack = this.#packs.get(voice);
    return place && pack ? sounds.speak(pack.slice(place[0], place[0] + place[1]), options) : undefined;
  }
}
