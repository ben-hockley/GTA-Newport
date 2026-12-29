/** How far loading has got, by how long each step took the last time on this computer. */

const KEY = 'gta-port-city.loading';

type Times = Readonly<Record<string, number>>;

/** Milliseconds, for the first time. Steps that are not here are short. Only their relation to each other matters, and it was measured without a graphics card. */
const TYPICAL: Times = {
  page: 400, renderer: 700, code: 1700,
  'render/materials': 400, 'world/roads': 6000, 'world/props': 1900, 'world/districts': 2300, 'world/landmarks': 6000, 'world/landmarks/riverfront': 200, 'world/landmarks/transporter': 500,
  'world/streaming': 4600, 'ai/traffic': 700, 'ai/crowd': 400, 'ai/police': 250, 'characters/player': 5800, 'gameplay/weapons': 300, 'gameplay/places': 270, 'vehicles/visual': 3000,
  'render/effects': 900, 'render/sky': 1900, 'world/terrain': 1100, 'world/roads-view': 2500, 'world/water-view': 1100, 'world/props-view': 700,
  lamps: 2000, picture: 3000, preset: 4000, title: 4000,
};
const SHORT = 20;
/** A step that takes longer than expected waits here for its end, as a share of itself. */
const ALMOST = 0.9;

/** Where a bar goes next: from here to there, in so many milliseconds. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
  readonly ms: number;
}

export class Progress {
  readonly #expected: Times;
  readonly #now: () => number;
  readonly #took: Record<string, number> = {};
  readonly #show: (stretch: Stretch) => void;
  #steps: readonly string[];
  #current: { readonly step: string; readonly began: number } | undefined;
  #reached = 0;

  /** `past` is what `times` was the last time. */
  constructor(past: Times, show: (stretch: Stretch) => void, now: () => number = () => performance.now()) {
    this.#expected = { ...TYPICAL, ...past };
    this.#show = show;
    this.#now = now;
    this.#steps = Object.keys(this.#expected);
  }

  /** All steps, once they are known. Until then it goes by those of the last time. */
  plan(steps: readonly string[]): void {
    this.#steps = steps;
  }

  /** The step before it is over. */
  begin(step: string): void {
    const now = this.#now();
    this.#finish(now);
    this.#current = { step, began: now };
    const total = this.#steps.reduce((sum, each) => sum + this.#expect(each), this.#steps.includes(step) ? 0 : this.#expect(step));
    const done = this.#steps.reduce((sum, each) => sum + (each in this.#took ? this.#expect(each) : 0), 0);
    // Never back, even if there turns out to be more to do than the last time.
    const from = Math.max(this.#reached, done / total);
    const to = Math.max(from, (done + this.#expect(step) * ALMOST) / total);
    this.#reached = from;
    this.#show({ from, to, ms: this.#expect(step) });
  }

  /** Returns how long everything took, for the next time. */
  end(): Times {
    this.#finish(this.#now());
    this.#current = undefined;
    this.#show({ from: 1, to: 1, ms: 0 });
    return this.#took;
  }

  #expect(step: string): number {
    return this.#expected[step] ?? SHORT;
  }

  #finish(now: number): void {
    if (this.#current) this.#took[this.#current.step] = Math.max(1, Math.round(now - this.#current.began));
  }
}

/** What was kept the last time, or nothing. */
export function readTimes(text: string | null | undefined): Times {
  try {
    const data: unknown = JSON.parse(text ?? '');
    if (typeof data !== 'object' || data === null) return {};
    return Object.fromEntries(Object.entries(data).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0));
  } catch {
    return {};
  }
}

export function recallTimes(): Times {
  try {
    return readTimes(localStorage.getItem(KEY));
  } catch {
    // The browser keeps nothing.
    return {};
  }
}

export function keepTimes(times: Times): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(times));
  } catch {
    // The next time goes by the usual times.
  }
}
