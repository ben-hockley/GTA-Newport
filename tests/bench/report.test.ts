import { describe, expect, it } from 'vitest';
import { summarise, type Samples } from '../../tools/bench/report.ts';

const samples: Samples = {
  // 198 frames of 20 ms and 2 of 100 ms.
  frameMs: [...Array<number>(198).fill(20), 100, 100],
  cpuMs: [4, 6],
  gpuMs: [],
  drawCalls: [100, 300],
  triangles: [1000, 2000],
  textureBytes: 250_000_000,
  gpuBytes: 300_000_000,
  heapBytes: 50_000_000,
};

describe('summarise', () => {
  it('works out the frame rate from the total time, and the 1% low from the slowest frames', () => {
    // 200 frames in 4.16 s.
    expect(summarise(samples).fps).toEqual({ average: 48.1, low1Percent: 10 });
  });

  it('gives averages, extremes and megabytes', () => {
    expect(summarise(samples)).toMatchObject({
      frames: 200,
      cpuMs: { average: 5, p99: 6 },
      drawCalls: { average: 200, most: 300 },
      textureMB: 250,
      heapMB: 50,
    });
  });

  it('gives null when GPU time cannot be measured', () => {
    expect(summarise(samples).gpuMs).toBeNull();
    expect(summarise({ ...samples, gpuMs: [10, 20] }).gpuMs).toEqual({ average: 15, p99: 20 });
  });

  it('fails without frames', () => {
    expect(() => summarise({ ...samples, frameMs: [] })).toThrow('No frames');
  });
});
