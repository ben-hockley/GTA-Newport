/** /dev/voices: every line that people can say, by voice and by what it is about. Click one to hear it. */
import { SHOUT_LOOK, SPEECH_LOOK } from '../../audio/catalogue.ts';
import { Mixer } from '../../audio/mixer.ts';
import type { Occasion } from '../../engine/barks.ts';
import { settings } from '../../engine/settings.ts';
import index from '../../../assets/audio/voices/index.json';
import { type Line, OCCASIONS, VOICE_NAMES, type VoiceIndex, type VoiceName, VOICES } from '../../../tools/voices/lines.ts';

const PLACES = index as unknown as VoiceIndex;
const files = import.meta.glob<string>('../../../assets/audio/voices/*.bin', { query: '?url', import: 'default', eager: true });

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const status = find('#status', HTMLParagraphElement);
const choice = find('#voice', HTMLSelectElement);
const all = find('#all', HTMLButtonElement);
const list = find('#lines', HTMLElement);
choice.replaceChildren(...VOICE_NAMES.map((name) => new Option(`${name} (${VOICES[name].speaker}, ${VOICES[name].woman ? 'woman' : 'man'})`, name)));

let sound: { context: AudioContext; mixer: Mixer } | undefined;
let playing: { source: AudioBufferSourceNode; button: HTMLButtonElement } | undefined;
const packs = new Map<VoiceName, Promise<ArrayBuffer>>();

function pack(voice: VoiceName): Promise<ArrayBuffer> {
  let found = packs.get(voice);
  if (!found) {
    const url = files[`../../../assets/audio/voices/${voice}.bin`];
    if (url === undefined) throw new Error(`The voice "${voice}" has no file. Run npm run assets -- voices`);
    found = fetch(url).then((response) => response.arrayBuffer());
    packs.set(voice, found);
  }
  return found;
}

function stop(): void {
  playing?.source.stop();
  playing?.button.setAttribute('aria-pressed', 'false');
  playing = undefined;
}

/** As loud as in the game, from someone right in front of the camera. Resolves when it is over, or something else is played. */
async function play(voice: VoiceName, about: Occasion, { text }: Line, button: HTMLButtonElement): Promise<void> {
  if (!sound) {
    const context = new AudioContext();
    const mixer = new Mixer(context);
    mixer.update(settings.audio, 0, 0, 0);
    sound = { context, mixer };
  }
  const { context, mixer } = sound;
  const place = PLACES[voice]?.[text];
  if (!place) throw new Error('This line has no clip.');
  const buffer = await context.decodeAudioData((await pack(voice)).slice(place[0], place[0] + place[1]));
  stop();
  const [source, volume] = [context.createBufferSource(), context.createGain()];
  source.buffer = buffer;
  volume.gain.value = (OCCASIONS[about].loud === true ? SHOUT_LOOK : SPEECH_LOOK).volume;
  source.connect(volume).connect(mixer.input('voices'));
  source.start();
  playing = { source, button };
  button.setAttribute('aria-pressed', 'true');
  status.textContent = `${text} (${buffer.duration.toFixed(1)} s)`;
  await new Promise((resolve) => { source.onended = resolve; });
  button.setAttribute('aria-pressed', 'false');
}

const fail = (error: unknown): void => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
};

/** All lines of the voice, in the order of the page. */
let queue: (() => Promise<void>)[] = [];

function show(): void {
  stop();
  const voice = choice.value as VoiceName;
  queue = [];
  list.replaceChildren(...(Object.entries(VOICES[voice].lines) as [Occasion, readonly Line[]][]).flatMap(([about, lines]) => {
    const title = document.createElement('h2');
    title.textContent = OCCASIONS[about].loud === true ? `${about}, shouted` : about;
    const buttons = document.createElement('div');
    buttons.className = 'buttons';
    buttons.append(...lines.map((line) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = line.english === undefined ? line.text : `${line.text} (${line.english})`;
      const run = (): Promise<void> => play(voice, about, line, button);
      button.addEventListener('click', () => {
        all.setAttribute('aria-pressed', 'false');
        run().catch(fail);
      });
      queue.push(run);
      return button;
    }));
    return [title, buttons];
  }));
  const count = VOICE_NAMES.reduce((sum, name) => sum + Object.values(VOICES[name].lines).reduce((lines, { length }) => lines + length, 0), 0);
  status.textContent = `${String(count)} lines. Click one to hear it.`;
}

const goesOn = (): boolean => all.getAttribute('aria-pressed') === 'true';

async function playAll(): Promise<void> {
  for (const run of queue) {
    if (!goesOn()) return;
    await run();
  }
  all.setAttribute('aria-pressed', 'false');
}

all.addEventListener('click', () => {
  const on = !goesOn();
  all.setAttribute('aria-pressed', String(on));
  if (on) playAll().catch(fail);
  else stop();
});
choice.addEventListener('change', () => {
  all.setAttribute('aria-pressed', 'false');
  show();
});
show();
