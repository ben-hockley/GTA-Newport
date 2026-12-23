/** Turns the raw measurements of a benchmark run into the figures that are saved. */

export interface Samples {
  /** Time from one frame to the next, in ms. */
  frameMs: number[];
  /** JavaScript time spent in each frame's callbacks, in ms. */
  cpuMs: number[];
  /** Empty if the browser cannot measure GPU time. */
  gpuMs: number[];
  drawCalls: number[];
  triangles: number[];
  /** Most seen during the run. */
  textureBytes: number;
  gpuBytes: number;
  heapBytes: number;
}

export interface Spread {
  average: number;
  /** 99 of 100 frames are at or below this. */
  p99: number;
}

export interface Results {
  frames: number;
  fps: {
    average: number;
    /** Frame rate over the slowest 1% of frames. */
    low1Percent: number;
  };
  /** `requestAnimationFrame` callbacks only. Work in timers, promises and events is not included. */
  cpuMs: Spread;
  gpuMs: Spread | null;
  drawCalls: { average: number; most: number };
  triangles: { average: number; most: number };
  textureMB: number;
  /** Textures, meshes and buffers, as counted by three.js. */
  gpuMemoryMB: number;
  heapMB: number;
}

function round(value: number, digits = 2): number {
  return Number(value.toFixed(digits));
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The slowest 1% of the values, and at least one. Slowest first. */
function slowest(values: number[]): number[] {
  const sorted = values.toSorted((a, b) => b - a);
  return sorted.slice(0, Math.max(1, Math.floor(values.length / 100)));
}

function spread(values: number[]): Spread {
  return { average: round(average(values)), p99: round(slowest(values).at(-1) ?? 0) };
}

function total(values: number[]): { average: number; most: number } {
  return {
    average: Math.round(average(values)),
    most: Math.round(values.reduce((most, value) => Math.max(most, value), 0)),
  };
}

const megabytes = (bytes: number): number => round(bytes / 1_000_000, 1);

export function summarise(samples: Samples): Results {
  const { frameMs, cpuMs, gpuMs } = samples;
  if (frameMs.length === 0) throw new Error('No frames were measured');
  return {
    frames: frameMs.length,
    fps: {
      average: round(1000 / average(frameMs), 1),
      low1Percent: round(1000 / average(slowest(frameMs)), 1),
    },
    cpuMs: spread(cpuMs),
    gpuMs: gpuMs.length > 0 ? spread(gpuMs) : null,
    drawCalls: total(samples.drawCalls),
    triangles: total(samples.triangles),
    textureMB: megabytes(samples.textureBytes),
    gpuMemoryMB: megabytes(samples.gpuBytes),
    heapMB: megabytes(samples.heapBytes),
  };
}
