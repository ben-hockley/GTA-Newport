/**
 * Runs the whole list of settings, one page load each so that no run can affect the next. The
 * results so far are kept in the tab, and the next run starts by itself.
 */
import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { describeComputer, measure } from '../../../tools/bench/measure.ts';
import { summarise, type Results } from '../../../tools/bench/report.ts';
import type { CameraPose } from '../../../tools/shot/pose.ts';
import { OPTION_NAMES, RUNS, type Options } from './options.ts';

const STORE = 'spike-results';
const WARMUP = 4;
const FIRST_FRAMES = 10;

interface Outcome {
  name: string;
  options?: Options;
  results?: Results;
  error?: string;
}

interface Store {
  started: string;
  outcomes: Outcome[];
}

function read(): Store | undefined {
  const text = sessionStorage.getItem(STORE);
  return text === null ? undefined : (JSON.parse(text) as Store);
}

/** The address says so too, so that opening the page by hand during a run cannot mix up the results. */
export const suiteRunning = (): boolean =>
  read() !== undefined && new URLSearchParams(location.search).has('suite');

function open(index: number): void {
  const run = RUNS[index];
  const search = new URLSearchParams(run?.changes);
  search.set(run ? 'suite' : 'done', '1');
  location.replace(`${location.pathname}?${search.toString()}`);
}

export function startSuite(): void {
  sessionStorage.setItem(STORE, JSON.stringify({ started: new Date().toISOString(), outcomes: [] }));
  open(0);
}

export function stopSuite(): void {
  sessionStorage.removeItem(STORE);
  location.replace(location.pathname);
}

/** Records the current run and opens the next one. */
function record(outcome: Outcome): void {
  const store = read();
  if (!store) return;
  store.outcomes.push(outcome);
  sessionStorage.setItem(STORE, JSON.stringify(store));
  open(store.outcomes.length);
}

export function recordFailure(error: unknown): void {
  const name = RUNS[read()?.outcomes.length ?? 0]?.name ?? 'unknown';
  record({ name, error: error instanceof Error ? error.message : String(error) });
}

/** The same path as `npm run bench` takes, as evenly spaced poses. */
export function flight(points: readonly CameraPose[], count: number): CameraPose[] {
  const curve = (key: 'position' | 'target'): CatmullRomCurve3 => {
    return new CatmullRomCurve3(points.map((point) => new Vector3(...point[key])), false, 'catmullrom', 0.5);
  };
  const [positions, targets] = [curve('position'), curve('target')];
  return Array.from({ length: count + 1 }, (_, i) => ({
    position: positions.getPoint(i / count).toArray(),
    target: targets.getPoint(i / count).toArray(),
  }));
}

export async function measureCurrent(
  options: Options,
  poses: CameraPose[],
  say: (text: string) => void,
): Promise<void> {
  const index = read()?.outcomes.length ?? 0;
  const run = RUNS[index];
  if (!run) return;
  let hidden = false;
  document.addEventListener('visibilitychange', () => {
    hidden = true;
  });
  const progress = `Test ${String(index + 1)} of ${String(RUNS.length)}: ${run.name}.`;
  say(`${progress} Leave this window in front.`);
  // The first frames wait for shaders and textures, which must not use up the warm-up.
  for (let i = 0; i < FIRST_FRAMES; i++) await new Promise(requestAnimationFrame);
  for (;;) {
    const samples = await measure({ poses, seconds: run.seconds, warmup: WARMUP });
    // The browser stops drawing pages it does not show, so those figures would be wrong.
    if (!hidden) {
      record({ name: run.name, options, results: summarise(samples) });
      return;
    }
    hidden = document.hidden;
  }
}

const cell = (value: number | undefined): string => (value === undefined ? '-' : String(value));

/** A table for people, then the full figures. Goes into the issue as it is. */
export async function createReport(): Promise<string> {
  const store = read();
  if (!store) throw new Error('There are no results in this tab. Start the benchmark again.');
  const rows = store.outcomes.map(({ name, results, error }) => {
    if (!results) return `| ${name} | failed: ${error ?? ''} | | | | | |`;
    const { fps, cpuMs, gpuMs, drawCalls, triangles } = results;
    const cells = [fps.average, fps.low1Percent, cpuMs.average, gpuMs?.average, drawCalls.most, triangles.most];
    return `| ${name} | ${cells.map(cell).join(' | ')} |`;
  });
  const { started, outcomes } = store;
  const window_ = `${String(innerWidth)}x${String(innerHeight)} at ${String(devicePixelRatio)}`;
  const about = { started, finished: new Date().toISOString(), window: window_, ...(await describeComputer()) };
  const full = outcomes.map((outcome) => `  ${JSON.stringify(outcome)}`).join(',\n');
  return [
    '| Test | fps | 1% low | CPU ms | GPU ms | Most draw calls | Most triangles |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    '```json',
    `{"about":${JSON.stringify(about)},"options":${JSON.stringify(OPTION_NAMES)},"runs":[\n${full}\n]}`,
    '```',
  ].join('\n');
}

export function describeOutcome(): string {
  const outcomes = read()?.outcomes ?? [];
  const failed = outcomes.filter(({ error }) => error !== undefined).length;
  const fps = outcomes[0]?.results?.fps.average;
  const speed = fps === undefined ? '' : ` The baseline ran at ${String(fps)} frames per second.`;
  return `${String(outcomes.length - failed)} tests worked and ${String(failed)} failed.${speed}`;
}
