/** Turns what `watch.ts` recorded in one scene into the figures that are saved. */
import type { Recording } from './watch.ts';

/** The owner's limit: nearly every frame must be faster than 20 fps. */
const SLOW_MS = 50;
const FREEZE_MS = 100;
const SLOWEST_SHOWN = 12;
const PARTS_SHOWN = 14;

/** Processor time in seconds that each of the browser's processes used in the scene. */
export interface ProcessSeconds {
  gpu: number;
  renderer: number;
}

export interface PlayResults {
  frames: number;
  averageFps: number;
  /** Frame rate over the slowest 1% of frames. */
  low1Percent: number;
  /** Share of the frames that took no more than 50 ms, in percent. */
  above20Fps: number;
  medianMs: number;
  p95Ms: number;
  /** Averages per frame, in milliseconds. */
  cpuMs: number;
  drawMs: number;
  /** Null if the browser cannot measure it. `gpuSpanMs` has the gaps between passes in it. */
  gpuBusyMs: number | null;
  gpuSpanMs: number | null;
  /** Processor time per frame of Chrome's graphics process, and of the page with its workers. */
  gpuProcessMs: number;
  pageProcessMs: number;
  steps: number;
  drawCalls: { average: number; most: number };
  triangles: { average: number; most: number };
  uploadedMB: number;
  /** The buffers with the most of it. */
  uploads: Record<string, number>;
  systems: Record<string, number>;
  passes: Record<string, number>;
  /** Frames that took over a tenth of a second. */
  freezes: number;
  /** Every shader that had to be built during play. Each can stop the game a little later. */
  built: { atSeconds: number; name: string }[];
  slowest: { atSeconds: number; ms: number; cpu: number; draw: number; compiled: string[]; chunks: number; collected: boolean }[];
}

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));
const average = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const most = (values: readonly number[]): number => values.reduce((a, b) => Math.max(a, b), 0);

/** The largest entries, divided by `by`. */
function largest(totals: Readonly<Record<string, number>>, by: number): Record<string, number> {
  const entries = Object.entries(totals).sort(([, a], [, b]) => b - a).slice(0, PARTS_SHOWN);
  return Object.fromEntries(entries.map(([name, total]) => [name, round(total / by)]));
}

export function summarisePlay(recording: Recording, processes: ProcessSeconds): PlayResults {
  const { frames, systems, uploads, passes, timed, gpuBusy, gpuSpan } = recording;
  if (frames.length === 0) throw new Error('No frames were measured');
  const times = frames.map(({ ms }) => ms);
  const sorted = times.toSorted((a, b) => a - b);
  const at = (share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
  const drawCalls = frames.map((frame) => frame.drawCalls);
  const triangles = frames.map((frame) => frame.triangles);
  let since = 0;
  const placed = frames.map((frame) => ({ ...frame, atSeconds: round((since += frame.ms) / 1000, 1) }));
  return {
    frames: frames.length,
    averageFps: round(1000 / average(times), 1),
    low1Percent: round(1000 / average(sorted.slice(-Math.max(1, Math.floor(sorted.length / 100)))), 1),
    above20Fps: round((times.filter((ms) => ms <= SLOW_MS).length / times.length) * 100, 1),
    medianMs: round(at(0.5), 1),
    p95Ms: round(at(0.95), 1),
    cpuMs: round(average(frames.map(({ cpu }) => cpu))),
    drawMs: round(average(frames.map(({ draw }) => draw))),
    gpuBusyMs: timed > 0 ? round(average(gpuBusy)) : null,
    gpuSpanMs: timed > 0 ? round(average(gpuSpan)) : null,
    gpuProcessMs: round((processes.gpu * 1000) / frames.length),
    pageProcessMs: round((processes.renderer * 1000) / frames.length),
    steps: round(average(frames.map(({ steps }) => steps)), 1),
    drawCalls: { average: Math.round(average(drawCalls)), most: most(drawCalls) },
    triangles: { average: Math.round(average(triangles)), most: most(triangles) },
    uploadedMB: round(average(frames.map(({ uploaded }) => uploaded))),
    uploads: largest(uploads, frames.length),
    systems: largest(systems, frames.length),
    passes: timed > 0 ? largest(passes, timed) : {},
    freezes: times.filter((ms) => ms > FREEZE_MS).length,
    built: placed.flatMap(({ atSeconds, compiled }) => compiled.map((name) => ({ atSeconds, name }))),
    slowest: placed.toSorted((a, b) => b.ms - a.ms).slice(0, SLOWEST_SHOWN).map(({ atSeconds, ms, cpu, draw, compiled, chunks, collected }) =>
      ({ atSeconds, ms: round(ms, 1), cpu: round(cpu, 1), draw: round(draw, 1), compiled, chunks, collected })),
  };
}

/** One line per scene, for the console. */
export function describePlay(name: string, results: PlayResults): string {
  const gpu = results.gpuBusyMs === null ? '-' : results.gpuBusyMs.toFixed(1);
  return `${name.padEnd(34)} ${results.averageFps.toFixed(1).padStart(5)} fps  ${results.above20Fps.toFixed(0).padStart(3)}% above 20 fps  main thread ${results.cpuMs.toFixed(1)} ms  graphics card ${gpu} ms  graphics process ${results.gpuProcessMs.toFixed(1)} ms  ${String(results.drawCalls.average)} draw calls  ${String(results.freezes)} freezes  ${String(results.built.length)} shaders built`;
}
