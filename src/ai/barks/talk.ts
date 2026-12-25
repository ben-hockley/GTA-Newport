/** Who talks at the moment. Decides whether someone may, plays it from where they are, and shows the subtitle. */
import type { BarkSource, Occasion } from '../../engine/barks.ts';
import type { EntityId, Transform, Vec3, World } from '../../engine/contracts.ts';
import type { Weather } from '../../engine/events.ts';
import type { Person, PersonRole } from '../../engine/people.ts';
import type { SoundHandle, SpeechOptions } from '../../engine/sounds.ts';
import { type Line, OCCASIONS, type VoiceName, VOICES } from '../../../tools/voices/lines.ts';
import { AGAIN, CALM_AGAIN, Memory, voiceOf } from './choice.ts';

/** Metres from the ear within which it is worth saying, and within which it is written down as well. */
const REACH = { calm: 13, loud: 34 } as const;
const READ = { calm: 9, loud: 24 } as const;
/** From here on it is about the player, who has to hear of it: guards and officers. */
const DUTY = 6;
/** How many talk at the same time when something happens. Otherwise it is one. */
const MOST = 4;
/** Seconds of peace between two pieces of small talk: at least, and at most. */
const PEACE = [4, 10] as const;
/** Metres above the feet. */
const MOUTH = 1.55;
const RAINY: ReadonlySet<Weather> = new Set(['drizzle', 'heavyRain', 'storm']);

const JOBS: Readonly<Partial<Record<PersonRole, string>>> = {
  shopWorker: 'Shop worker', dockWorker: 'Dock worker', security: 'Security guard', police: 'Officer', armedPolice: 'Officer', paramedic: 'Paramedic', motorcyclist: 'Motorcyclist',
};

/** Finds and plays a clip. Undefined if there is none. */
export interface Speech {
  /** Seconds, or undefined if there is no clip. */
  length(voice: VoiceName, line: Line): number | undefined;
  play(voice: VoiceName, line: Line, options: SpeechOptions): Promise<SoundHandle | undefined>;
}

interface Talk {
  readonly who: EntityId;
  readonly matters: number;
  readonly body: Transform;
  left: number;
  sound: SoundHandle | undefined;
  over: boolean;
}

export class Talks implements BarkSource {
  readonly #world: World;
  readonly #speech: Speech;
  readonly #random: () => number;
  readonly #memory: Memory;
  readonly #all: Talk[] = [];
  /** When anyone may talk about each thing again. */
  readonly #rested = new Map<Occasion, number>();
  readonly #mouth = { x: 0, y: 0, z: 0 };
  readonly #moment = { seconds: 0, hour: 12, raining: false, x: 0, z: 0 };
  #peace = 0;
  /** The subtitle on the screen: how much it matters, and until when it is there. */
  #written = { matters: 0, until: 0 };

  constructor(world: World, speech: Speech, random: () => number) {
    this.#world = world;
    this.#speech = speech;
    this.#random = random;
    this.#memory = new Memory(random);
  }

  set hour(hour: number) {
    this.#moment.hour = hour;
  }

  set weather(weather: Weather) {
    this.#moment.raining = RAINY.has(weather);
  }

  /** How many are talking. */
  get count(): number {
    return this.#all.length;
  }

  say(who: EntityId, about: Occasion): boolean {
    const body = this.#world.get(who, 'transform');
    if (!body) return false;
    const { matters, chance, rest, loud = false, speaker, hours } = OCCASIONS[about];
    const moment = this.#moment;
    const { seconds, hour } = moment;
    const duty = matters >= DUTY;
    const calm = matters === 1;
    const { position } = body;
    const ear = this.#world.camera.camera.position;
    const far = Math.hypot(position.x - ear.x, position.y - ear.y, position.z - ear.z);
    if (!duty && far > (loud ? REACH.loud : REACH.calm)) return false;
    if (hours && (hour < (hours[0] ?? 0) || hour >= (hours[1] ?? 24))) return false;
    if ((this.#rested.get(about) ?? 0) > seconds) return false;
    // Small talk waits until it is quiet.
    if (calm && (this.#all.length > 0 || this.#peace > seconds)) return false;
    if (chance < 1 && this.#random() >= chance) return false;

    const own = this.#all.find((talk) => talk.who === who);
    if (own && own.matters >= matters) return false;
    let least: Talk | undefined = own;
    if (!own && this.#all.length >= MOST) {
      least = this.#all.reduce((a, b) => (b.matters < a.matters ? b : a));
      if (least.matters >= matters) return false;
    }

    // Vehicles have a transform too, and their drivers are not always drawn.
    const { role, woman } = body as Partial<Person>;
    const voice = voiceOf(who, role, woman);
    moment.x = position.x;
    moment.z = position.z;
    const line = this.#memory.choose(voice, about, moment, duty, calm ? CALM_AGAIN : AGAIN);
    if (!line) return false;
    // Someone who starts to shout interrupts everybody's small talk.
    for (const talk of this.#all) if (talk === least || talk.matters === 1) this.#end(talk);

    const length = this.#speech.length(voice, line);
    // As long as it takes to read, if nobody says it.
    const lasts = length ?? 1 + line.text.length / 15;
    const talk: Talk = { who, matters, body, left: lasts, sound: undefined, over: false };
    this.#all.push(talk);
    this.#rested.set(about, seconds + rest);
    if (length !== undefined) {
      // People who share a voice still differ a little.
      const rate = 0.95 + ((who * 0.618) % 1) * 0.1;
      this.#speech.play(voice, line, { at: this.#above(talk), loud, rate }).then((sound) => {
        if (talk.over) sound?.stop();
        else talk.sound = sound;
      }, (error: unknown) => { console.error('Someone has lost their voice.', error); });
    }
    if (duty || far < (loud ? READ.loud : READ.calm)) this.#write(speaker ?? JOBS[role ?? 'civilian'] ?? VOICES[voice].speaker, line, matters, lasts);
    return true;
  }

  #write(speaker: string, { text, english }: Line, matters: number, lasts: number): void {
    const { seconds } = this.#moment;
    if (this.#written.until > seconds && this.#written.matters > matters) return;
    const shown = Math.max(1.8, lasts + 0.7);
    this.#written = { matters, until: seconds + lasts };
    this.#world.events.emit('subtitle', { speaker, text: english === undefined ? text : `${text} (${english})`, seconds: shown });
  }

  #above({ body: { position } }: Talk): Readonly<Vec3> {
    this.#mouth.x = position.x;
    this.#mouth.y = position.y + MOUTH;
    this.#mouth.z = position.z;
    return this.#mouth;
  }

  /** In every fixed step, so nothing moves on while the game is paused. */
  step(dt: number): void {
    const { seconds } = this.#moment;
    this.#moment.seconds = seconds + dt;
    for (let i = this.#all.length - 1; i >= 0; i--) {
      const talk = this.#all[i];
      if (!talk) continue;
      talk.left -= dt;
      if (talk.left > 0 && !talk.over) {
        talk.sound?.move(this.#above(talk));
        continue;
      }
      talk.over = true;
      this.#all.splice(i, 1);
      this.#peace = seconds + PEACE[0] + this.#random() * (PEACE[1] - PEACE[0]);
    }
  }

  #end(talk: Talk): void {
    talk.over = true;
    talk.sound?.stop(0.08);
  }

  /** Whoever dies stops in the middle of a word. */
  hush(who: EntityId): void {
    for (const talk of this.#all) if (talk.who === who) this.#end(talk);
  }

  dispose(): void {
    for (const talk of this.#all.splice(0)) this.#end(talk);
  }
}
