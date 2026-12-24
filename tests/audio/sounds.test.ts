import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_NAMES, sounds } from '../../src/engine/sounds.ts';
import { LAYERS } from '../../src/audio/engine-mix.ts';
import { SOUNDS } from '../../tools/audio/sounds.ts';

describe('sounds', () => {
  it('has a file for every sound that the game knows', () => {
    for (const name of [...SOUND_NAMES, ...LAYERS.map(({ sound }) => sound)]) expect(SOUNDS).toHaveProperty(name);
    for (const name of Object.keys(SOUNDS)) expect(existsSync(`assets/audio/${name}.ogg`), name).toBe(true);
  });

  it('is silent, but does not fail, until there is something to play it on', () => {
    const horn = sounds.play('car-horn', { at: { x: 0, y: 0, z: 0 } });
    horn.move({ x: 1, y: 0, z: 0 });
    horn.stop();
    expect(horn.playing).toBe(false);
    sounds.step({ x: 0, y: 0, z: 0 }, 1, 'paving');
  });
});
