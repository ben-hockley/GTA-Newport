/** What each preset draws. Medium follows docs/decisions/001-renderer.md. */
import type { Settings } from '../../engine/contracts.ts';

export interface Quality {
  /** Internal height divided by output height, for the default `resolutionScale`. */
  readonly scale: number;
  /** The output is never taller than this many pixels, however sharp the screen. */
  readonly maxRows: number;
  readonly cascades: number;
  readonly shadowSize: number;
  /** Metres from the camera at which the sun's shadows end. */
  readonly shadowReach: number;
  /** How many lamps cast shadows. */
  readonly shadowLamps: number;
  /** How many lamps are lit at a time. */
  readonly lamps: number;
  /** Samples per pixel. 0 is off, as below. */
  readonly occlusion: number;
  /** Steps along each reflected ray. */
  readonly reflections: number;
  readonly bouncedLight: boolean;
  readonly contactShadows: boolean;
  readonly bloom: boolean;
  readonly upscaling: boolean;
  readonly motionBlur: boolean;
  readonly depthOfField: boolean;
}

export type Preset = Settings['graphics']['preset'];

export const PRESETS: Readonly<Record<Preset, Quality>> = {
  low: {
    scale: 720 / 1080, maxRows: 1080, cascades: 2, shadowSize: 1536, shadowReach: 150, shadowLamps: 0, lamps: 96,
    occlusion: 0, reflections: 0, bouncedLight: true, contactShadows: false, bloom: true, upscaling: true,
    motionBlur: false, depthOfField: false,
  },
  medium: {
    scale: 900 / 1080, maxRows: 1080, cascades: 3, shadowSize: 2048, shadowReach: 220, shadowLamps: 2, lamps: 192,
    occlusion: 12, reflections: 20, bouncedLight: true, contactShadows: false, bloom: true, upscaling: true,
    motionBlur: false, depthOfField: false,
  },
  high: {
    scale: 1, maxRows: 1440, cascades: 3, shadowSize: 3072, shadowReach: 300, shadowLamps: 4, lamps: 255,
    occlusion: 18, reflections: 32, bouncedLight: true, contactShadows: true, bloom: true, upscaling: true,
    motionBlur: false, depthOfField: false,
  },
};

/** `Settings.graphics.resolutionScale` as it is when the player has not touched it. */
const DEFAULT_SCALE = 0.67;

/**
 * Internal height divided by output height. The preset says how sharp the picture is, and moving
 * `resolutionScale` away from its default makes it sharper or softer.
 */
export function internalScale(quality: Quality, resolutionScale: number): number {
  return Math.min(1, Math.max(0.4, quality.scale * (resolutionScale / DEFAULT_SCALE)));
}

/** Names for the address bar, to compare costs and looks one effect at a time. */
const SWITCHES: Readonly<Record<string, (on: boolean, preset: Quality) => Partial<Quality>>> = {
  shadows: (on, { cascades }) => ({ cascades: on ? Math.max(cascades, 2) : 0 }),
  'lamp-shadows': (on, { shadowLamps }) => ({ shadowLamps: on ? Math.max(shadowLamps, 2) : 0 }),
  lamps: (on, { lamps }) => ({ lamps: on ? lamps : 0 }),
  occlusion: (on, { occlusion }) => ({ occlusion: on ? Math.max(occlusion, 12) : 0 }),
  reflections: (on, { reflections }) => ({ reflections: on ? Math.max(reflections, 20) : 0 }),
  bounce: (on) => ({ bouncedLight: on }),
  'contact-shadows': (on) => ({ contactShadows: on }),
  bloom: (on) => ({ bloom: on }),
  upscaling: (on) => ({ upscaling: on }),
  'motion-blur': (on) => ({ motionBlur: on }),
  'depth-of-field': (on) => ({ depthOfField: on }),
};

/** Reads `?with=motion-blur,contact-shadows&without=bloom`. Unknown names are ignored. */
export function readSwitches(query: URLSearchParams): (preset: Quality) => Quality {
  const names = (key: string): string[] => (query.get(key) ?? '').split(',');
  const [on, off] = [names('with'), names('without')];
  return (preset) => {
    let quality = preset;
    for (const name of on) quality = { ...quality, ...SWITCHES[name]?.(true, preset) };
    for (const name of off) quality = { ...quality, ...SWITCHES[name]?.(false, preset) };
    return quality;
  };
}
