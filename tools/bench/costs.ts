/**
 * What each part of the picture costs: switches one off and on again while the player stands still, and compares. The
 * functions run in the page. Playwright copies them there as text, so they use nothing from outside their bodies.
 */
import type { Preset, Quality } from '../../src/render/pipeline/quality.ts';
import type { Recording } from './watch.ts';

/** `slow` ones build the whole picture again, which takes a while to settle. */
export const COSTS: Readonly<Record<string, { does: string; slow?: boolean; wet?: boolean }>> = {
  'steady-buffers': { does: 'sends triangle lists only when they change' },
  'no-shadow-ground': { does: 'leaves the ground out of the shadow maps' },
  'no-shadow-vehicles': { does: 'leaves vehicles out of the shadow maps' },
  'no-shadow-people': { does: 'leaves people out of the shadow maps' },
  'no-shadow-landmarks': { does: 'leaves landmarks out of the shadow maps' },
  'no-shadow-props': { does: 'leaves street furniture and trees out of the shadow maps' },
  'no-people': { does: 'does not draw people' },
  'no-vehicles': { does: 'does not draw vehicles' },
  'no-water': { does: 'does not draw the river' },
  'scale-0.75': { does: 'draws at 810 rows instead of 900' },
  'scale-0.67': { does: 'draws at 720 rows instead of 900' },
  'no-shadows': { does: 'no sun or moon shadows', slow: true },
  'two-cascades': { does: 'two shadow maps for the sun instead of three', slow: true },
  'shadows-1536': { does: 'shadow maps of 1536 instead of 2048 pixels', slow: true },
  'no-lamp-shadows': { does: 'no shadows from lamps', slow: true, wet: true },
  'lamps-96': { does: 'at most 96 lamps instead of 192', slow: true, wet: true },
  'no-occlusion': { does: 'no darkening in corners', slow: true },
  'no-reflections': { does: 'no reflections on wet streets', slow: true, wet: true },
  'no-bounce': { does: 'no bounced light', slow: true },
  'no-bloom': { does: 'no glow around bright things', slow: true },
};

/** Switches one of them on or off. */
export async function setCost({ name, on }: { name: string; on: boolean }): Promise<void> {
  const world = window.__watch?.world;
  if (!world) throw new Error('The game has not started');
  const load = (file: string): Promise<unknown> => import(/* @vite-ignore */ file);
  const { scene } = world;
  const page = window as unknown as { __undo?: (() => void)[] };
  if (!on) {
    for (const undo of page.__undo ?? []) undo();
    page.__undo = [];
    return;
  }
  const undo: (() => void)[] = (page.__undo = []);
  interface Drawn { name: string; castShadow: boolean; layers: { mask: number }; geometry?: { index: Buffer | null; attributes: Record<string, Buffer> } }
  interface Buffer { usage: number }
  const each = (visit: (object: Drawn) => void): void => {
    scene.traverse((object) => {
      visit(object);
    });
  };
  const kinds: Record<string, RegExp> = {
    ground: /^terrain-lod/, vehicles: /^vehicles-/, people: /^crowd$/, landmarks: /^landmarks shadow/, props: /^props-/, water: /^river-/,
  };
  const [, shadow] = /^no-shadow-(\w+)$/.exec(name) ?? [];
  const [, hidden] = /^no-(people|vehicles|water)$/.exec(name) ?? [];
  const [, scale] = /^scale-([\d.]+)$/.exec(name) ?? [];
  if (name === 'steady-buffers') {
    const [STATIC, DYNAMIC] = [35044, 35048];
    each(({ name: object, geometry }) => {
      if (!geometry || !/^(terrain|crowd|landmarks|districts)/.test(object)) return;
      for (const buffer of [geometry.index, ...Object.values(geometry.attributes)]) {
        if (buffer?.usage !== DYNAMIC) continue;
        buffer.usage = STATIC;
        undo.push(() => {
          buffer.usage = DYNAMIC;
        });
      }
    });
  } else if (shadow !== undefined) {
    each((object) => {
      if (!kinds[shadow]?.test(object.name) || !object.castShadow) return;
      object.castShadow = false;
      undo.push(() => {
        object.castShadow = true;
      });
    });
  } else if (hidden !== undefined) {
    each((object) => {
      if (!kinds[hidden]?.test(object.name)) return;
      const { mask } = object.layers;
      object.layers.mask = 0;
      undo.push(() => {
        object.layers.mask = mask;
      });
    });
  } else if (scale !== undefined) {
    const graphics = world.settings.graphics as { resolutionScale: number };
    const before = graphics.resolutionScale;
    graphics.resolutionScale = before * (Number(scale) / (900 / 1080));
    undo.push(() => {
      graphics.resolutionScale = before;
    });
  } else {
    const changes: Record<string, Partial<Quality>> = {
      'no-shadows': { cascades: 0 }, 'two-cascades': { cascades: 2 }, 'shadows-1536': { shadowSize: 1536 }, 'no-lamp-shadows': { shadowLamps: 0 },
      'lamps-96': { lamps: 96 }, 'no-occlusion': { occlusion: 0 }, 'no-reflections': { reflections: 0 }, 'no-bounce': { bouncedLight: false }, 'no-bloom': { bloom: false },
    };
    const change = changes[name];
    if (!change) throw new Error(`Nothing is called ${name}`);
    const { PRESETS } = (await load('/src/render/pipeline/quality.ts')) as { PRESETS: Record<Preset, Quality> };
    const graphics = world.settings.graphics as { preset: Preset };
    const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => {
      resolve();
    }));
    const original = PRESETS.medium;
    // The picture is built again when the preset changes, so it goes by way of a copy under another name.
    PRESETS.high = { ...original, ...change };
    graphics.preset = 'high';
    undo.push(() => {
      graphics.preset = 'medium';
    });
    await frame();
  }
}

export interface Cost {
  name: string;
  does: string;
  /** Milliseconds per frame that it saves. Negative if it is slower. Medians of the frame time, averages of the rest. */
  frameMs: number;
  cpuMs: number;
  gpuMs: number | null;
  gpuProcessMs: number;
  /** The frame time as the game is, and how far its two measurements were apart. */
  usualMs: number;
  spreadMs: number;
}

export interface Short {
  frameMs: number;
  cpuMs: number;
  gpuMs: number | null;
  gpuProcessMs: number;
}

const average = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

export function shorten({ frames, gpuBusy }: Recording, gpuSeconds: number): Short {
  const times = frames.map(({ ms }) => ms).sort((a, b) => a - b);
  // Without the slowest tenth, which are stutters that have nothing to do with it.
  const usual = times.slice(0, Math.max(1, Math.floor(times.length * 0.9)));
  return {
    frameMs: average(usual),
    cpuMs: average(frames.map(({ cpu }) => cpu)),
    gpuMs: gpuBusy.length > 0 ? average(gpuBusy) : null,
    gpuProcessMs: (gpuSeconds * 1000) / Math.max(1, frames.length),
  };
}

/** `without` lies between the two measurements in `usual`, so that a laptop that gets warmer does not count. */
export function compare(name: string, usual: readonly Short[], without: readonly Short[]): Cost {
  const round = (value: number): number => Math.round(value * 10) / 10;
  const saved = (of: (short: Short) => number): number => round(average(usual.map(of)) - average(without.map(of)));
  const frames = usual.map(({ frameMs }) => frameMs);
  const timed = [...usual, ...without].every(({ gpuMs }) => gpuMs !== null);
  return {
    name,
    does: COSTS[name]?.does ?? '',
    frameMs: saved(({ frameMs }) => frameMs),
    cpuMs: saved(({ cpuMs }) => cpuMs),
    gpuMs: timed ? saved(({ gpuMs }) => gpuMs ?? 0) : null,
    gpuProcessMs: saved(({ gpuProcessMs }) => gpuProcessMs),
    usualMs: round(average(frames)),
    spreadMs: round(Math.max(...frames) - Math.min(...frames)),
  };
}
