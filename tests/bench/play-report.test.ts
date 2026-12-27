import { describe, expect, it } from 'vitest';
import { compare } from '../../tools/bench/costs.ts';
import { summarisePlay } from '../../tools/bench/play-report.ts';
import { readProfile } from '../../tools/bench/profile.ts';
import { readScenes } from '../../tools/bench/scenes.ts';
import type { FrameRecord } from '../../tools/bench/watch.ts';

const frame = (ms: number, more: Partial<FrameRecord> = {}): FrameRecord => ({
  ms, cpu: ms / 2, draw: ms / 4, steps: 2, drawCalls: 100, triangles: 1000, uploaded: 1, compiled: [], chunks: 0, collected: false, ...more,
});

describe('summarisePlay', () => {
  const frames = [...Array.from({ length: 96 }, () => frame(40)), frame(50), frame(51), frame(60), frame(200, { compiled: ['brick'] })];
  const results = summarisePlay({
    frames, systems: { a: 100, b: 300 }, uploads: {}, passes: { shadow: 20, scene: 60 }, timed: 10, gpuSpan: [30], gpuBusy: [20],
  }, { gpu: 1, renderer: 2 });

  it('says which share of the frames is faster than 20 fps', () => {
    expect(results.above20Fps).toBe(97);
    expect(results.medianMs).toBe(40);
  });

  it('gives costs per frame, the largest first', () => {
    expect(Object.entries(results.systems)).toEqual([['b', 3], ['a', 1]]);
    expect(results.passes).toEqual({ scene: 6, shadow: 2 });
    expect(results.gpuProcessMs).toBe(10);
  });

  it('describes the slowest frame first', () => {
    expect(results.slowest[0]).toMatchObject({ ms: 200, compiled: ['brick'] });
    expect(results.freezes).toBe(1);
    expect(results.built).toEqual([{ atSeconds: 4.2, name: 'brick' }]);
  });
});

describe('readProfile', () => {
  it('adds up functions, and counts recursion once', () => {
    const call = (functionName: string) => ({ functionName, url: '', lineNumber: 0 });
    const functions = readProfile({
      nodes: [{ id: 1, callFrame: call('root'), children: [2] }, { id: 2, callFrame: call('walk'), children: [3] }, { id: 3, callFrame: call('walk') }],
      samples: [2, 3], timeDeltas: [1000, 3000],
    }, 2);
    expect(functions.find(({ name }) => name === 'walk')).toEqual({ name: 'walk', own: 2, total: 2 });
  });
});

describe('readScenes', () => {
  const scenes = readScenes(process.cwd());

  it('has two scenes for each place', () => {
    expect(Object.keys(scenes)).toEqual(['old-green-stand', 'old-green-drive', 'upper-dock-stand', 'upper-dock-drive', 'commercial-stand', 'commercial-drive']);
  });

  it('joins lanes to loops without gaps', () => {
    for (const name of ['old-green-drive', 'upper-dock-drive']) {
      const way = scenes[name]?.way ?? [];
      expect(way.length).toBeGreaterThan(20);
      way.forEach(({ x, z }, i) => {
        const before = way.at(i - 1);
        expect(Math.hypot(x - (before?.x ?? Infinity), z - (before?.z ?? 0))).toBeLessThan(8);
      });
    }
  });
});

describe('compare', () => {
  const short = (frameMs: number, gpuMs: number | null = 10) => ({ frameMs, cpuMs: 5, gpuMs, gpuProcessMs: 1 });

  it('says what is saved, and how steady the frame time was', () => {
    const cost = compare('no-bloom', [short(40), short(42), short(44)], [short(36), short(38)]);
    expect(cost).toMatchObject({ frameMs: 5, usualMs: 42, spreadMs: 4, cpuMs: 0, gpuMs: 0 });
  });

  it('leaves out the graphics card where it cannot be measured', () => {
    expect(compare('no-bloom', [short(40, null)], [short(36)]).gpuMs).toBeNull();
  });
});
