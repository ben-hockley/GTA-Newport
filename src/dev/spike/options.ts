/** What the test page can switch, how that is written in its address, and the benchmark's list of runs. */

/** The first choice of each is the default, and together they are the benchmark's starting point. */
export const CHOICES = {
  /** Height of the picture before upscaling to 1080. */
  resolution: ['720', '540', '900', '1080'],
  /** How the buildings are drawn. */
  world: ['batched', 'separate', 'instanced'],
  buildings: ['600', '1800'],
  cascades: ['3', '0', '1', '2', '4'],
  /** `staggered` redraws the second cascade every 2nd frame, the third every 4th and so on. */
  refresh: ['every', 'staggered'],
  ao: ['on', 'off'],
  /** Temporal upscaling. Without it the picture is stretched. */
  taau: ['on', 'off'],
  lights: ['on', 'off'],
  bloom: ['off', 'on'],
  /** The lamps are lit at night only, and the moon casts shadows, so night costs the most. */
  time: ['night', 'day'],
} as const;

export type Options = { [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };
export type OptionName = keyof Options;

export const OPTION_NAMES = Object.keys(CHOICES) as OptionName[];

/** Unknown values are errors, so that a mistyped address cannot give misleading figures. */
export function parseOptions(search: URLSearchParams): Options {
  const entries = OPTION_NAMES.map((name) => {
    const choices: readonly string[] = CHOICES[name];
    const value = search.get(name) ?? choices[0] ?? '';
    if (!choices.includes(value)) {
      throw new Error(`No ${name} "${value}". Choose from: ${choices.join(', ')}`);
    }
    return [name, value];
  });
  return Object.fromEntries(entries) as Options;
}

export interface Run {
  name: string;
  changes: Partial<Options>;
  seconds: number;
}

const SECONDS = 15;
const run = (name: string, changes: Partial<Options>, seconds = SECONDS): Run => ({
  name,
  changes,
  seconds,
});

/** Each run differs from the baseline only by `changes`. The cuts add up, cheapest loss first. */
export const RUNS: readonly Run[] = [
  run('baseline', {}, 60),
  run('day', { time: 'day' }),
  run('540p', { resolution: '540' }),
  run('900p', { resolution: '900' }),
  run('1080p', { resolution: '1080' }),
  run('separate meshes', { world: 'separate' }),
  run('instanced meshes', { world: 'instanced' }),
  run('1800 buildings', { buildings: '1800' }),
  run('1800 buildings, separate meshes', { buildings: '1800', world: 'separate' }),
  run('no shadows', { cascades: '0' }),
  run('2 cascades', { cascades: '2' }),
  run('4 cascades', { cascades: '4' }),
  run('no ambient occlusion', { ao: 'off' }),
  run('no temporal upscaling', { taau: 'off' }),
  run('no night lights', { lights: 'off' }),
  run('with bloom', { bloom: 'on' }),
  run('cut 1: staggered shadows', { refresh: 'staggered' }),
  run('cut 2: and 2 cascades', { refresh: 'staggered', cascades: '2' }),
  run('cut 3: and no ambient occlusion', { refresh: 'staggered', cascades: '2', ao: 'off' }),
  run('cut 4: and 540p', { refresh: 'staggered', cascades: '2', ao: 'off', resolution: '540' }),
  // Slower than the first time means that the laptop got hot, and that later runs are too low.
  run('baseline again', {}),
];
