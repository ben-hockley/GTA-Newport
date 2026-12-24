import { PerspectiveCamera } from 'three/webgpu';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Clip } from '../../src/audio/bank.ts';
import { joinLoop } from '../../src/audio/bank.ts';
import type { SoundLook } from '../../src/audio/catalogue.ts';
import { Listener } from '../../src/audio/listener.ts';
import { Mixer } from '../../src/audio/mixer.ts';
import { VOICES, Voices } from '../../src/audio/voices.ts';
import { FakeContext } from './fake-context.ts';

const clip = (loop: boolean): Clip => ({ buffer: {} as AudioBuffer, loop, start: 0.25, seconds: 1, takes: 1 });
const look: SoundLook = { bus: 'world', volume: 1, near: 5, reach: 100, priority: 1 };
const far = { x: 50, y: 0, z: 0 };
const near = { x: 3, y: 0, z: 0 };

let context: FakeContext;
let voices: Voices;
beforeEach(() => {
  context = new FakeContext();
  const listener = new Listener();
  listener.update(new PerspectiveCamera(), 0);
  voices = new Voices(new Mixer(context as unknown as BaseAudioContext), listener, () => 0.5);
});
const wait = (seconds: number): void => {
  context.currentTime += seconds;
  voices.update(seconds);
};

describe('Voices', () => {
  it('gives no voice to a sound that nobody hears', () => {
    expect(voices.play(clip(false), look, { at: { x: 500, y: 0, z: 0 } }).playing).toBe(false);
    expect(context.sources).toHaveLength(0);
  });

  it('never uses more voices than there are', () => {
    for (let i = 0; i < 200; i++) voices.play(clip(false), look, { at: near });
    expect(voices.active).toBe(VOICES);
  });

  it('lets a sound that matters push out one that does not', () => {
    const faint = Array.from({ length: VOICES }, () => voices.play(clip(false), look, { at: far }));
    const loud = voices.play(clip(false), { ...look, priority: 5 }, { at: near });
    expect(loud.playing).toBe(true);
    expect(faint.filter(({ playing }) => playing)).toHaveLength(VOICES - 1);
    expect(voices.play(clip(false), look, { at: { x: 80, y: 0, z: 0 } }).playing).toBe(false);
  });

  it('fades what it pushes out, and does not cut it', () => {
    for (let i = 0; i < VOICES; i++) voices.play(clip(false), look, { at: far });
    voices.play(clip(false), look, { at: near });
    const cut = context.sources.filter(({ stoppedAt }) => stoppedAt !== undefined);
    expect(cut).toHaveLength(1);
    expect(cut[0]?.stoppedAt).toBeGreaterThan(0.02);
  });

  it('brings back a loop that was too far away', () => {
    const siren = voices.play(clip(true), look, { at: { x: 500, y: 0, z: 0 } });
    wait(0.1);
    expect([siren.playing, voices.active]).toEqual([true, 0]);
    siren.move(near);
    wait(0.1);
    expect(voices.active).toBe(1);
    siren.move({ x: 500, y: 0, z: 0 });
    wait(0.1);
    expect([siren.playing, voices.active]).toEqual([true, 0]);
    siren.stop();
    wait(0.1);
    expect(siren.playing).toBe(false);
  });

  it('frees the voice when a sound ends', () => {
    const door = voices.play(clip(false), look, { at: near });
    context.sources[0]?.onended?.();
    expect([door.playing, voices.active]).toEqual([false, 0]);
  });

  it('lets a distant bang arrive late', () => {
    voices.play(clip(false), { ...look, late: true, reach: 1000 }, { at: { x: 343, y: 0, z: 0 } });
    expect(context.sources[0]?.startedAt).toBeCloseTo(1, 1);
  });
});

describe('joinLoop', () => {
  it('leads the end into what comes before the start', () => {
    const channel = Float32Array.from({ length: 300 }, (_, i) => (i < 200 ? 1 : 0.5));
    // The loop goes from 100 to 280.
    joinLoop(channel, 100, 180, 20);
    expect(channel[279]).toBeCloseTo(1, 1);
    expect(channel[259]).toBe(0.5);
  });
});
