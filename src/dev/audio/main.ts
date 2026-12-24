/**
 * /dev/audio: every sound by itself, an engine with a throttle, and a test that drives through Newport and listens for
 * faults. `window.recordDrive({ seconds, car, traffic, start })` runs that test from a script.
 */
import { SOUNDS, type SoundFile } from '../../../tools/audio/sounds.ts';
import { type Bank, loadBank, startLoop } from '../../audio/bank.ts';
import { createEngineMix, LAYERS, mixEngine } from '../../audio/engine-mix.ts';
import { Glide } from '../../audio/glide.ts';
import { Mixer } from '../../audio/mixer.ts';
import { settings } from '../../engine/settings.ts';
import { Drivetrain } from '../../vehicles/physics/drivetrain.ts';
import { HANDLING } from '../../vehicles/physics/handling.ts';
import { type DriveOptions, type DriveReport, recordDrive } from './drive.ts';

declare global {
  interface Window {
    recordDrive?: (options: DriveOptions) => Promise<DriveReport>;
  }
}
window.recordDrive = recordDrive;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const status = find('#status', HTMLParagraphElement);
const fail = (error: unknown): void => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
};

const [rpm, load, choice] = [find('#rpm', HTMLInputElement), find('#load', HTMLInputElement), find('#car', HTMLSelectElement)];
choice.replaceChildren(...[...HANDLING].map(([model, { name }]) => new Option(`${name} (${model})`, model)));
const handlingOf = () => {
  const handling = HANDLING.get(choice.value);
  if (!handling) throw new Error(`There is no car ${choice.value}`);
  return handling;
};
const show = (): void => {
  find('#rpm-value', HTMLOutputElement).textContent = `${rpm.value} rpm`;
  find('#load-value', HTMLOutputElement).textContent = `${String(Math.round(Number(load.value) * 100))}%`;
};
const fit = (): void => {
  rpm.max = String(handlingOf().engine.redline);
  show();
};
for (const input of [rpm, load]) input.addEventListener('input', show);
choice.addEventListener('change', fit);
fit();

/** An engine on a stand. */
class Engine {
  readonly #context: AudioContext;
  readonly #output: GainNode;
  readonly #volume: Glide;
  readonly #cutoff: Glide;
  readonly #layers: { source: AudioBufferSourceNode; gain: Glide; rate: Glide }[];
  readonly #mix = createEngineMix();
  #running = true;

  constructor(mixer: Mixer, context: AudioContext, bank: Bank) {
    this.#context = context;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.5;
    this.#output = context.createGain();
    this.#output.gain.value = 0;
    this.#output.connect(filter).connect(mixer.input('vehicles'));
    this.#volume = new Glide(this.#output.gain, 0.05);
    this.#cutoff = new Glide(filter.frequency, 0.05);
    this.#layers = LAYERS.map(({ sound }) => {
      const node = context.createGain();
      node.gain.value = 0;
      node.connect(this.#output);
      const source = startLoop(context, bank[sound], node, Math.random());
      return { source, gain: new Glide(node.gain, 0.04), rate: new Glide(source.playbackRate, 0.03, 0.001) };
    });
    this.#run();
  }

  #run(): void {
    if (!this.#running) return;
    const now = this.#context.currentTime;
    mixEngine(Number(rpm.value), handlingOf().engine.redline, Number(load.value), this.#mix);
    this.#volume.to(this.#mix.volume * 0.8, now);
    this.#cutoff.to(this.#mix.cutoff, now);
    this.#layers.forEach(({ gain, rate }, i) => {
      gain.to(this.#mix.volumes[i] ?? 0, now);
      rate.to(this.#mix.rates[i] ?? 1, now);
    });
    requestAnimationFrame(() => { this.#run(); });
  }

  stop(): void {
    this.#running = false;
    const now = this.#context.currentTime;
    this.#volume.to(0, now);
    for (const { source } of this.#layers) source.stop(now + 0.5);
  }
}

/** Full throttle from a standstill, then off it, with the car's own gearbox. */
function accelerate(done: () => void): void {
  const handling = handlingOf();
  const drivetrain = new Drivetrain(handling);
  let [speed, time, last] = [0, 0, performance.now()];
  const frame = (now: number): void => {
    for (let left = Math.min(0.1, (now - last) / 1000); left > 0; left -= 1 / 60) {
      time += 1 / 60;
      const throttle = time < 14 ? 1 : 0;
      const wheel = speed / handling.wheelRadius;
      const torque = drivetrain.step(1 / 60, throttle, false, wheel, wheel, 1);
      const drag = 0.5 * 1.2 * handling.dragArea * speed * speed + handling.mass * 0.15;
      speed = Math.max(0, speed + ((torque / handling.wheelRadius - drag) / handling.mass) / 60);
    }
    last = now;
    rpm.value = String(drivetrain.rpm);
    load.value = String(drivetrain.load);
    show();
    if (time < 22) requestAnimationFrame(frame);
    else done();
  };
  requestAnimationFrame(frame);
}

function describe({ verdict, ticks, cost, metres, mostVoices }: DriveReport, tones: DriveReport): string {
  const { peak, quietest, middle, loudest } = verdict;
  const clicks = [...verdict.clicks, ...tones.verdict.clicks];
  return [
    `${String(Math.round(metres / 100) / 10)} km driven in ${String(Math.round(verdict.seconds / 60))} minutes.`,
    clicks.length === 0 ? 'No clicks.' : `${String(clicks.length)} possible clicks, the first at ${clicks.slice(0, 8).map(({ at }) => `${at.toFixed(2)} s`).join(', ')}.`,
    ticks.length === 0 ? 'Every loop closes without a tick.' : `These loops tick: ${ticks.join(', ')}.`,
    `Highest peak ${(peak * 100).toFixed(0)}% of the limit. Volume by the second: ${quietest.toFixed(0)} dB at the quietest, ${middle.toFixed(0)} usually and ${loudest.toFixed(0)} at the loudest.`,
    `Main thread: ${cost.average.toFixed(2)} ms per frame, ${cost.slowest1Percent.toFixed(2)} in the slowest 1%. The limit is 1 ms.`,
    `Up to ${String(mostVoices)} voices at once.`,
  ].join('\n');
}

async function start(): Promise<void> {
  const context = new AudioContext();
  const mixer = new Mixer(context);
  mixer.update(settings.audio, 0, 0, 0);
  const bank = await loadBank(context);
  status.textContent = `${String(Object.keys(SOUNDS).length)} sounds loaded.`;

  const toggle = (button: HTMLButtonElement, begin: () => () => void): void => {
    let end: (() => void) | undefined;
    button.addEventListener('click', () => {
      void context.resume();
      if (end) end();
      end = end ? undefined : begin();
      button.setAttribute('aria-pressed', String(end !== undefined));
    });
  };
  const play = (name: SoundFile): (() => void) => {
    const clip = bank[name];
    const gain = context.createGain();
    gain.gain.value = 0.7;
    gain.connect(mixer.input('world'));
    if (clip.loop) {
      const source = startLoop(context, clip, gain, 0);
      return () => { source.stop(); };
    }
    const source = context.createBufferSource();
    source.buffer = clip.buffer;
    source.connect(gain);
    source.start(0, clip.start + Math.floor(Math.random() * clip.takes) * clip.seconds, clip.seconds);
    return () => { source.stop(); };
  };
  for (const name of Object.keys(SOUNDS) as SoundFile[]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    if (bank[name].loop) {
      toggle(button, () => play(name));
      find('#loops', HTMLDivElement).append(button);
    } else {
      button.addEventListener('click', () => {
        void context.resume();
        play(name);
      });
      find('#shots', HTMLDivElement).append(button);
    }
  }

  const engineButton = find('#engine', HTMLButtonElement);
  toggle(engineButton, () => {
    const engine = new Engine(mixer, context, bank);
    return () => { engine.stop(); };
  });
  const gears = find('#gears', HTMLButtonElement);
  gears.addEventListener('click', () => {
    if (engineButton.getAttribute('aria-pressed') === 'false') engineButton.click();
    gears.disabled = true;
    accelerate(() => { gears.disabled = false; });
  });

  const result = find('#result', HTMLParagraphElement);
  const buttons = [find('#drive', HTMLButtonElement), find('#short', HTMLButtonElement)];
  buttons.forEach((button, i) => {
    button.addEventListener('click', () => {
      for (const other of buttons) other.disabled = true;
      const progress = (share: number): void => { result.textContent = `Driving: ${String(Math.round(share * 100))}%`; };
      progress(0);
      const drive = { seconds: i === 0 ? 600 : 60, car: choice.value, traffic: 12, start: 'm4-1/f0' };
      const both = async (): Promise<[DriveReport, DriveReport]> => [
        await recordDrive({ ...drive, progress: (share) => { progress(share / 2); } }),
        await recordDrive({ ...drive, tones: true, progress: (share) => { progress(0.5 + share / 2); } }),
      ];
      both()
        .then(([report, tones]) => {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(report.wav);
          link.download = 'drive.wav';
          link.textContent = 'Download the recording';
          result.textContent = `${describe(report, tones)}\n`;
          result.append(link);
        })
        .catch(fail)
        .finally(() => { for (const other of buttons) other.disabled = false; });
    });
  });
}

start().catch(fail);
