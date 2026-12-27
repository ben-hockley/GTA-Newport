/** Runs inside the page. Playwright copies `measure` there as text, so it uses nothing from outside. */
import type { CameraPose } from '../shot/pose.ts';
import '../shot/expose.ts';
import type { Samples } from './report.ts';

interface Run {
  poses: CameraPose[];
  seconds: number;
  /** Seconds spent at the start of the route first, while shaders compile and assets load. */
  warmup: number;
}

export async function measure({ poses, seconds, warmup }: Run): Promise<Samples> {
  const { __frames: frames, __game: game } = window;
  if (!frames || !game) throw new Error('The page has no window.__game');
  const memory = (performance as { memory?: { usedJSHeapSize: number } }).memory;

  const samples: Samples = {
    frameMs: [],
    cpuMs: [],
    gpuMs: [],
    drawCalls: [],
    triangles: [],
    textureBytes: 0,
    gpuBytes: 0,
    heapBytes: 0,
  };
  // Reused for every frame, so that the benchmark adds little garbage of its own.
  const pose: CameraPose = { position: [0, 0, 0], target: [0, 0, 0] };
  const follow = (along: number): void => {
    const place = along * (poses.length - 1);
    const index = Math.min(Math.floor(place), poses.length - 2);
    const from = poses[index];
    const to = poses[index + 1];
    if (!from || !to) return;
    for (const axis of [0, 1, 2] as const) {
      const t = place - index;
      pose.position[axis] = from.position[axis] + (to.position[axis] - from.position[axis]) * t;
      pose.target[axis] = from.target[axis] + (to.target[axis] - from.target[axis]) * t;
    }
    game.look(pose);
  };

  // Loads the start of the route. After that the camera flies, as moving there again in every frame would replace
  // the whole crowd each time.
  follow(0);
  await game.teleport(pose);

  const pending: Promise<void>[] = [];
  await new Promise<void>((resolve) => {
    let first: number | undefined;
    let previous: number | undefined;
    let began = 0;
    let measuring = false;

    frames.before = (now) => {
      first ??= now;
      const elapsed = (now - first) / 1000 - warmup;
      if (elapsed >= seconds) {
        frames.before = null;
        frames.after = null;
        resolve();
        return;
      }
      measuring = elapsed >= 0;
      if (measuring) {
        if (previous !== undefined) samples.frameMs.push(now - previous);
        previous = now;
        game.gpuTimer.begin();
      }
      follow(Math.max(elapsed, 0) / seconds);
      began = performance.now();
    };

    frames.after = () => {
      if (!measuring) return;
      samples.cpuMs.push(performance.now() - began);
      pending.push(
        game.gpuTimer.end().then((time) => {
          if (time) samples.gpuMs.push(time.delta);
        }),
      );
      const stats = game.stats();
      samples.drawCalls.push(stats.drawCalls);
      samples.triangles.push(stats.triangles);
      samples.textureBytes = Math.max(samples.textureBytes, stats.textureBytes);
      samples.gpuBytes = Math.max(samples.gpuBytes, stats.gpuBytes);
      samples.heapBytes = Math.max(samples.heapBytes, memory?.usedJSHeapSize ?? 0);
    };
  });
  // The last results come back a few frames later.
  await Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, 5000))]);
  return samples;
}

/** What the page can tell about the computer. */
export async function describeComputer(): Promise<{
  gpu: string;
  software: boolean;
  onBattery: boolean | null;
  browser: string;
}> {
  const info = (await navigator.gpu.requestAdapter())?.info;
  const getBattery = (navigator as { getBattery?: () => Promise<{ charging: boolean }> }).getBattery;
  const battery = await getBattery?.call(navigator);
  const gpu = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ');
  return {
    gpu: gpu || 'unknown',
    software: /swiftshader|basic render/i.test(gpu),
    onBattery: battery ? !battery.charging : null,
    browser: navigator.userAgent,
  };
}
