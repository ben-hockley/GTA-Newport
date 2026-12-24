/** The running sounds of one vehicle: engine, tyres and horn. Made once and used for one vehicle after another. */
import type { Vehicle } from '../engine/vehicles.ts';
import { type Bank, startLoop } from './bank.ts';
import { cruisingRpm, createEngineMix, LAYERS, mixEngine } from './engine-mix.ts';
import { Glide } from './glide.ts';
import { clamp, smoothstep } from './hearing.ts';
import type { Heard, Listener } from './listener.ts';
import type { Mixer } from './mixer.ts';
import type { Muffler } from './surroundings.ts';

/** Metres within which a vehicle is at its loudest, and from which it cannot be heard. */
export const CAR_NEAR = 6;
export const CAR_REACH = 110;
const ENGINE_VOLUME = 0.8;
/** Seconds that the starter turns before the engine runs. */
const STARTER = 1.15;
/** Nearer than this to the middle of the car, the ears are inside. */
const INSIDE = 1.7;
/** Volume of the tyres on each surface, and how dull they are, in hertz. */
const SURFACES = {
  asphalt: [1, 5000], paving: [1.1, 4200], concrete: [1.15, 5500], grass: [0.75, 900], ground: [0.85, 1100], other: [0.8, 2500],
} as const;

type Level = { readonly gain: Glide; readonly rate: Glide };

export class CarSound {
  vehicle: Vehicle | undefined;
  readonly muffler: Muffler = { hidden: 0, wanted: 0 };
  readonly #context: BaseAudioContext;
  readonly #bank: Bank;
  readonly #random: () => number;
  readonly #output: StereoPannerNode;
  readonly #volume: Glide;
  readonly #cutoff: Glide;
  readonly #pan: Glide;
  readonly #engineGain: GainNode;
  readonly #engineVolume: Glide;
  readonly #engineCutoff: Glide;
  readonly #tyreFilter: BiquadFilterNode;
  readonly #tyreCutoff: Glide;
  readonly #gains: readonly GainNode[];
  readonly #layers: readonly Level[];
  readonly #tyres: Readonly<Record<'road' | 'wet' | 'squeal', Level>>;
  readonly #tyreGains: readonly GainNode[];
  readonly #mix = createEngineMix();
  readonly #heard: Heard = { distance: 0, volume: 0, cutoff: 0, pan: 0, rate: 1 };
  #sources: AudioBufferSourceNode[] = [];
  #load = 0;
  #rpm = 0;
  #running = false;
  #starting = 0;
  #squeal = 0;
  /** When its last user has faded out. */
  freeAt = 0;

  constructor(mixer: Mixer, bank: Bank, random: () => number) {
    const { context } = mixer;
    this.#context = context;
    this.#bank = bank;
    this.#random = random;
    const lowpass = (target: AudioNode): BiquadFilterNode => {
      const node = context.createBiquadFilter();
      node.type = 'lowpass';
      node.Q.value = 0.5;
      node.connect(target);
      return node;
    };
    const gain = (target: AudioNode): GainNode => {
      const node = context.createGain();
      node.gain.value = 0;
      node.connect(target);
      return node;
    };
    this.#output = context.createStereoPanner();
    this.#output.connect(mixer.input('vehicles'));
    this.#pan = new Glide(this.#output.pan, 0.03, 0.02);
    const distance = lowpass(this.#output);
    this.#cutoff = new Glide(distance.frequency, 0.05, 0.02);
    const all = gain(distance);
    this.#volume = new Glide(all.gain, 0.03);
    this.#tyreFilter = lowpass(all);
    this.#tyreCutoff = new Glide(this.#tyreFilter.frequency, 0.08, 0.02);
    const engineFilter = lowpass(all);
    this.#engineCutoff = new Glide(engineFilter.frequency, 0.05, 0.02);
    this.#engineGain = gain(engineFilter);
    this.#engineVolume = new Glide(this.#engineGain.gain, 0.05);
    this.#gains = LAYERS.map(() => gain(this.#engineGain));
    this.#tyreGains = [0, 1, 2].map(() => gain(this.#tyreFilter));
    // The rates are set in `begin`, where the players are made.
    this.#layers = this.#gains.map((node) => ({ gain: new Glide(node.gain, 0.04), rate: undefined as unknown as Glide }));
    const [road, wet, squeal] = this.#tyreGains.map((node) => ({ gain: new Glide(node.gain, 0.06), rate: undefined as unknown as Glide }));
    this.#tyres = { road, wet, squeal } as Readonly<Record<'road' | 'wet' | 'squeal', Level>>;
  }

  /** `running` is whether its engine is on already. */
  begin(vehicle: Vehicle, running: boolean): void {
    this.vehicle = vehicle;
    this.muffler.hidden = this.muffler.wanted = 0;
    this.#running = running;
    this.#starting = 0;
    this.#load = 0;
    this.#squeal = 0;
    this.#rpm = vehicle.engine.rpm;
    const now = this.#context.currentTime;
    this.#volume.jump(0, now);
    this.#engineVolume.jump(0, now);
    const start = (level: Level, clip: Bank[keyof Bank], node: GainNode): void => {
      level.gain.jump(0, now);
      const source = startLoop(this.#context, clip, node, this.#random());
      (level as { rate: Glide }).rate = new Glide(source.playbackRate, 0.03, 0.001);
      this.#sources.push(source);
    };
    this.#layers.forEach((level, i) => {
      const [layer, node] = [LAYERS[i], this.#gains[i]];
      if (layer && node) start(level, this.#bank[layer.sound], node);
    });
    const { road, wet, squeal } = this.#tyres;
    const [roadGain, wetGain, squealGain] = this.#tyreGains;
    if (roadGain) start(road, this.#bank['tyre-road'], roadGain);
    if (wetGain) start(wet, this.#bank['tyre-wet'], wetGain);
    if (squealGain) start(squeal, this.#bank['tyre-squeal'], squealGain);
  }

  /** Lets go of the vehicle. */
  end(): void {
    if (!this.vehicle) return;
    this.vehicle = undefined;
    const now = this.#context.currentTime;
    this.#volume.to(0, now, 0.02);
    this.freeAt = now + 0.15;
    for (const source of this.#sources) source.stop(this.freeAt);
    this.#sources = [];
  }

  /** Whether the engine runs. Returns true when it is being started. */
  power(on: boolean): boolean {
    if (on === this.#running) return false;
    this.#running = on;
    this.#starting = on ? STARTER : 0;
    return on;
  }

  /** `own` is the vehicle that the player sits in, which stays around the listener. */
  update(listener: Listener, own: boolean, wetness: number, dt: number): void {
    const { vehicle } = this;
    if (!vehicle) return;
    const now = this.#context.currentTime;
    const { engine, kinematic, wheels } = vehicle;
    const speed = Math.abs(vehicle.speed);

    const heard = this.#heard;
    listener.hear(vehicle.position, vehicle.velocity, CAR_NEAR, CAR_REACH, own ? 0 : this.muffler.hidden, heard);
    const inside = own ? 1 - smoothstep(INSIDE, INSIDE + 1, heard.distance) : 0;
    this.#volume.to(own ? Math.max(heard.volume, 0.6) : heard.volume, now);
    this.#cutoff.to(own ? 20_000 : heard.cutoff, now);
    this.#pan.to(own ? heard.pan * 0.3 : heard.pan, now);
    const shift = own ? 1 : heard.rate;

    // Engine.
    const rpm = kinematic ? cruisingRpm(speed, engine.redline) : engine.rpm;
    const load = kinematic ? 0.35 : engine.load;
    this.#rpm += (rpm - this.#rpm) * (1 - Math.exp(-dt / 0.03));
    this.#load += (load - this.#load) * (1 - Math.exp(-dt / (load > this.#load ? 0.07 : 0.12)));
    this.#starting = Math.max(0, this.#starting - dt);
    const mix = this.#mix;
    mixEngine(this.#rpm, engine.redline, this.#load, mix);
    this.#engineVolume.to(this.#running && this.#starting === 0 ? ENGINE_VOLUME * mix.volume * (1 - 0.25 * inside) : 0, now, this.#running ? 0.05 : 0.12);
    this.#engineCutoff.to(mix.cutoff * (1 - 0.55 * inside), now);
    this.#layers.forEach(({ gain, rate }, i) => {
      gain.to(mix.volumes[i] ?? 0, now);
      rate.to((mix.rates[i] ?? 1) * shift, now);
    });

    // Tyres: the sum of the wheels.
    let [volume, dull, slip] = [0, 0, 0];
    for (const wheel of wheels) {
      if (!wheel.grounded) continue;
      const [loud, cutoff] = SURFACES[wheel.surface];
      volume += loud / 4;
      dull += cutoff / 4;
      const hard = wheel.surface === 'asphalt' || wheel.surface === 'concrete' || wheel.surface === 'paving';
      // On soft ground a sliding tyre tears it up, which is a rough noise and no squeal.
      if (hard) slip += smoothstep(1.6, 6, wheel.slip) * 0.5;
      else volume += smoothstep(1, 8, wheel.slip) * 0.2;
    }
    const roll = volume * smoothstep(0, 32, speed) ** 0.8;
    const { road, wet, squeal } = this.#tyres;
    this.#tyreCutoff.to(clamp(dull + speed * 60, 700, 9000) * (1 - 0.6 * inside), now);
    road.gain.to(roll * (0.75 + 0.35 * inside), now);
    road.rate.to((0.75 + 0.5 * clamp(speed / 35, 0, 1.4)) * shift, now);
    wet.gain.to(roll * smoothstep(0.15, 0.7, wetness) * 0.8, now);
    wet.rate.to((0.85 + 0.3 * clamp(speed / 35, 0, 1.4)) * shift, now);
    // Wet tyres hiss more than they squeal.
    const wanted = Math.min(1, slip) * (1 - 0.65 * wetness);
    this.#squeal += (wanted - this.#squeal) * (1 - Math.exp(-dt / (wanted > this.#squeal ? 0.05 : 0.1)));
    squeal.gain.to(this.#squeal * 0.75, now);
    squeal.rate.to((0.88 + 0.2 * clamp(speed / 30, 0, 1)) * shift, now);
  }

  dispose(): void {
    this.end();
    this.#output.disconnect();
  }
}
