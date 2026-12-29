/** Picks a graphics preset the first time, by drawing the start of the game at medium for a moment. */
import { GPUTimer } from 'three/webgpu';
import type { Settings } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';

type Preset = Settings['graphics']['preset'];

/** Frames that do not count, because shaders and textures are still on their way, and frames that do. */
const [WARM_UP, MEASURED] = [30, 40];
/**
 * Seconds of drawing after which it makes do with what it has. A frame counts for a second at most, because nothing is
 * drawn while the page is hidden.
 */
const [LONGEST, LONGEST_FRAME] = [6, 1];
/**
 * Milliseconds that a frame takes the graphics card at medium. The budget is 28. High costs about two and a half times as
 * much, and rain and lamps at night cost more than the morning on which the game begins.
 */
const [TOO_SLOW, FAST] = [34, 8];
/** If the card cannot be timed: milliseconds from one frame to the next. That never shows that there is time to spare. */
const TOO_SLOW_FRAMES = 40;

export function middle(times: readonly number[]): number | undefined {
  return times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)];
}

/** Without any times, the computer did not even get through the first frames. */
export function presetFor(gpuTimes: readonly number[], frameTimes: readonly number[]): Preset {
  const gpu = middle(gpuTimes);
  if (gpu !== undefined) return gpu > TOO_SLOW ? 'low' : gpu < FAST ? 'high' : 'medium';
  return (middle(frameTimes) ?? Infinity) > TOO_SLOW_FRAMES ? 'low' : 'medium';
}

/** The game must be running, at medium. */
export async function measurePreset(): Promise<Preset> {
  const [gpuTimes, frameTimes]: [number[], number[]] = [[], []];
  const timer = new GPUTimer(graphics.renderer);
  const before = graphics.probe;
  const results: Promise<unknown>[] = [];
  let frames = 0;
  let last = performance.now();
  let spent = 0;
  await new Promise<void>((resolve) => {
    graphics.probe = {
      begin: () => {
        timer.begin();
      },
      end: () => {
        const now = performance.now();
        const counts = ++frames > WARM_UP;
        if (counts) frameTimes.push(now - last);
        spent += Math.min(now - last, LONGEST_FRAME * 1000);
        last = now;
        results.push(timer.end().then((result) => {
          if (counts && result && result.delta > 0) gpuTimes.push(result.delta);
        }, () => undefined));
        if (frames >= WARM_UP + MEASURED || spent > LONGEST * 1000) resolve();
      },
    };
  });
  graphics.probe = before;
  await Promise.all(results);
  return presetFor(gpuTimes, frameTimes);
}
