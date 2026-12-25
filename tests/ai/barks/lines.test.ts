import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PersonRole } from '../../../src/engine/people.ts';
import { voiceOf } from '../../../src/ai/barks/choice.ts';
import { OCCASIONS, VOICE_NAMES, type VoiceIndex, VOICES } from '../../../tools/voices/lines.ts';
import index from '../../../assets/audio/voices/index.json';
import places from '../../../data/barks/places.json';

const all = VOICE_NAMES.flatMap((voice) => Object.entries(VOICES[voice].lines).flatMap(([about, lines]) => lines.map((line) => ({ voice, about, line }))));
const ROLES: readonly PersonRole[] = ['civilian', 'police', 'armedPolice', 'paramedic', 'shopWorker', 'dockWorker', 'security', 'student', 'pensioner', 'motorcyclist'];

describe('lines', () => {
  it('are many, short and all different', () => {
    expect(VOICE_NAMES).toHaveLength(8);
    expect(all.length).toBeGreaterThanOrEqual(400);
    expect(new Set(all.map(({ line }) => line.text)).size).toBe(all.length);
    for (const { line } of all) expect(line.text.length, line.text).toBeLessThanOrEqual(95);
    expect(all.filter(({ line }) => line.english !== undefined).length).toBeGreaterThanOrEqual(8);
  });

  it('are about something, and near somewhere, that exists', () => {
    for (const { about, line } of all) {
      expect(OCCASIONS).toHaveProperty(about);
      if (line.near !== undefined) expect(places).toHaveProperty(line.near);
      // Only these are picked for the weather or the place.
      if (about === 'rain') expect(line.rain, line.text).toBe(true);
      if (about === 'place') expect(line.near, line.text).toBeDefined();
    }
  });

  it('are there for everyone, whatever happens to them', () => {
    const forWork = new Set(['warn', 'insist', 'report', 'arrest']);
    for (const role of ROLES) for (const woman of [true, false]) for (let number = 0; number < 12; number++) {
      const voice = VOICES[voiceOf(number, role, woman)];
      expect(voice.woman).toBe(woman);
      expect(voice.roles).toContain(role);
      for (const about of Object.keys(OCCASIONS)) if (!forWork.has(about)) expect(voice.lines, `${role}: ${about}`).toHaveProperty(about);
      if (role === 'security' || role === 'police' || role === 'armedPolice') for (const about of forWork) expect(voice.lines).toHaveProperty(about);
    }
  });

  it('have a clip each, which is an Ogg file of a sensible length', () => {
    const clips = index as unknown as VoiceIndex;
    for (const voice of VOICE_NAMES) {
      const file = `assets/audio/voices/${voice}.bin`;
      expect(existsSync(file), file).toBe(true);
      const pack = readFileSync(file);
      for (const { line: { text } } of all.filter((each) => each.voice === voice)) {
        const [start = -1, bytes = 0, seconds = 0] = clips[voice]?.[text] ?? [];
        expect(pack.subarray(start, start + 4).toString('latin1'), text).toBe('OggS');
        expect(start + bytes).toBeLessThanOrEqual(pack.length);
        expect(seconds, text).toBeGreaterThan(0.3);
        expect(seconds, text).toBeLessThan(9);
      }
    }
  });
});
