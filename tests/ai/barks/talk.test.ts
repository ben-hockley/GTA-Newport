import { Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EntityId, World } from '../../../src/engine/contracts.ts';
import { barks, type Occasion } from '../../../src/engine/barks.ts';
import type { PersonRole } from '../../../src/engine/people.ts';
import type { SoundHandle } from '../../../src/engine/sounds.ts';
import { CALM_AGAIN } from '../../../src/ai/barks/choice.ts';
import { type Speech, Talks } from '../../../src/ai/barks/talk.ts';
import { seeded } from '../../../src/ai/crowd/random.ts';
import { VOICE_NAMES, VOICES } from '../../../tools/voices/lines.ts';
import { openStreet, type Street } from '../crowd/street.ts';

const SILENCE: Speech = { length: () => undefined, play: () => Promise.resolve(undefined) };

/** Every line with what it is about. */
const ABOUT = new Map(VOICE_NAMES.flatMap((voice) => Object.entries(VOICES[voice].lines).flatMap(([about, lines]) => lines.map((line) => [line.text, { about: about as Occasion, line }] as const))));
const lookUp = (subtitle: string) => {
  const found = ABOUT.get(subtitle) ?? ABOUT.get(subtitle.replace(/ \([^)]*\)$/, ''));
  if (!found) throw new Error(`Nobody has the line "${subtitle}"`);
  return found;
};

interface Someone { role: PersonRole; woman: boolean; position: { x: number; y: number; z: number } }

/** People who stand round the player, and only talk. */
function gather(speech = SILENCE) {
  const bodies = new Map<EntityId, Someone>();
  const said: { speaker: string; text: string; at: number }[] = [];
  let now = 0;
  const world = {
    camera: { camera: { position: new Vector3() } },
    events: { emit: (_name: string, { speaker, text }: { speaker: string; text: string }) => { said.push({ speaker, text, at: now }); } },
    get: (entity: EntityId) => bodies.get(entity),
  } as unknown as World;
  const talks = new Talks(world, speech, seeded(3));
  return {
    talks, said,
    add: (entity: number, x = 2, role: PersonRole = 'civilian', woman = false): EntityId => {
      bodies.set(entity as EntityId, { role, woman, position: { x, y: 0, z: 0 } });
      return entity as EntityId;
    },
    wait: (seconds: number): void => {
      for (let i = 0; i < seconds * 10; i++) {
        now += 0.1;
        talks.step(0.1);
      }
    },
  };
}

describe('talking', () => {
  it('leaves small talk to one at a time, and lets fear interrupt it', () => {
    const { talks, said, add, wait } = gather();
    const [a, b] = [add(1), add(3)];
    talks.say(a, 'chat');
    expect(talks.say(b, 'chat')).toBe(false);
    expect(talks.say(b, 'theft')).toBe(true);
    wait(0.1);
    // Only the one who shouts is left.
    expect(talks.count).toBe(1);
    expect(said.map(({ text }) => lookUp(text).about)).toEqual(['chat', 'theft']);
    // They have better things to do than to complain about the road.
    expect(talks.say(b, 'crash')).toBe(false);
  });

  it('is only for those close enough to hear, except for guards and officers', () => {
    const { talks, said, add } = gather();
    expect(talks.say(add(1, 20), 'chat')).toBe(false);
    expect(talks.say(add(2, 60), 'theft')).toBe(false);
    expect(talks.say(add(4, 45, 'security'), 'warn')).toBe(true);
    expect(said[0]?.speaker).toBe('Security guard');
  });

  it('never leaves a guard without words', () => {
    const { talks, said, add, wait } = gather();
    const guard = add(4, 5, 'security', true);
    for (let i = 0; i < 6; i++) {
      expect(talks.say(guard, 'warn')).toBe(true);
      wait(8);
    }
    expect(new Set(said.map(({ text }) => text)).size).toBe(3);
  });

  it('says a Welsh line with what it means', () => {
    const { talks, said, add, wait } = gather();
    const old = add(6, 2, 'pensioner', false);
    talks.hour = 15;
    for (let i = 0; i < 12; i++) {
      talks.say(old, 'greet');
      wait(20);
    }
    expect(said.map(({ text }) => text)).toContain('Shwmae, butt! (Alright, mate!)');
  });

  it('stops the sound of whoever dies, even if it has not begun', async () => {
    const stop = vi.fn();
    const handle = { playing: true, stop, move: vi.fn(), setVolume: vi.fn(), setRate: vi.fn() } satisfies SoundHandle;
    const { talks, add, wait } = gather({ length: () => 2, play: () => Promise.resolve(handle) });
    const who = add(1);
    talks.say(who, 'theft');
    talks.hush(who);
    await Promise.resolve();
    expect(stop).toHaveBeenCalled();
    wait(0.1);
    expect(talks.count).toBe(0);
  });
});

describe('ten minutes in Commercial Street', () => {
  let street: Street | undefined;
  afterEach(() => {
    barks.provide(undefined);
    street?.dispose();
  });

  it.each([['drizzle', true], ['clear', false]] as const)('has something to hear, without a line twice in a minute (%s)', async (weather, wet) => {
    const [x, z] = [-66, 275];
    street = await openStreet(x, z);
    const { town, world, talk } = street;
    for (let i = 0; i < 30; i++) street.add(i % 5 === 0 ? 'pensioner' : i % 5 === 1 ? 'student' : 'civilian');
    const ear = new Vector3();
    (world as { camera: unknown }).camera = { camera: { position: ear } };
    town.weather = weather;
    const said: { text: string; at: number }[] = [];
    let now = 0;
    world.events.on('subtitle', ({ text }) => { said.push({ text, at: now }); });
    const talks = new Talks(world, SILENCE, seeded(5));
    talks.hour = town.hour;
    talks.weather = weather;
    barks.provide(talks);
    let next = 0;
    street.run(600, () => {
      now += 1 / 30;
      // Up and down the street, at a walk, and always with company.
      const along = Math.abs(((now * 1.4) % 100) - 50) - 25;
      town.playerVelocity.set(0, 0, 1.4);
      town.player.set(x, 7.3, z + along);
      ear.set(x, 9, z + along + 3);
      if (now > next && street && street.people.length < 30) {
        next = now + 1;
        street.add('civilian');
      }
      talk.step(1 / 30, street?.people ?? []);
      talks.step(1 / 30);
    });
    expect(said.length).toBeGreaterThan(20);
    const last = new Map<string, number>();
    for (const { text, at } of said) {
      expect(at - (last.get(text) ?? -Infinity), text).toBeGreaterThan(CALM_AGAIN - 1);
      last.set(text, at);
      const { line } = lookUp(text);
      if (line.rain === true) expect(wet, text).toBe(true);
      if (line.hours) expect(town.hour >= line.hours[0] && town.hour < line.hours[1], text).toBe(true);
    }
    const about = new Set(said.map(({ text }) => lookUp(text).about));
    expect(about).toContain('greet');
    expect(about).toContain('chat');
    expect(about.has('rain')).toBe(wet);
    for (const each of about) expect(['greet', 'chat', 'phone', 'rain', 'gulls', 'rugby', 'place', 'bump']).toContain(each);
  }, 120_000);
});
