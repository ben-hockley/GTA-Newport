/** People on the real navigation data, without a game round them: bodies that only remember where they are. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Scene, Vector3 } from 'three/webgpu';
import { vi } from 'vitest';
import streets from '../../../data/generated/crowd/streets.json';
import type { CameraRig, InputState, Settings, Vec3 } from '../../../src/engine/contracts.ts';
import type { Person, PersonClip, PersonRole } from '../../../src/engine/people.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { crossings, signals } from '../../../src/engine/signals.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import { seeded } from '../../../src/ai/crowd/random.ts';
import { Navigation } from '../../../src/ai/crowd/navigation.ts';
import { BEAT, Pedestrian } from '../../../src/ai/crowd/pedestrian.ts';
import { SmallTalk } from '../../../src/ai/crowd/small-talk.ts';
import type { Streets } from '../../../src/ai/crowd/streets.ts';
import { Town } from '../../../src/ai/crowd/town.ts';
import { Vitals } from '../../../src/gameplay/health/vitals.ts';
import { perception } from '../../../src/ai/perception/perception.ts';

export const newport = streets as unknown as Streets;

/** Someone without a body. `played` is every clip that they were asked for. */
function nobody(world: GameWorld, role: PersonRole, played: PersonClip[]): Person {
  const position = new Vector3();
  const entity = world.createEntity();
  const set = (feet: Readonly<Vec3>, heading: number): void => {
    position.copy(feet);
    person.heading = heading;
  };
  const person = {
    entity, role, woman: entity % 2 === 0, position, heading: 0, held: false, solid: false, ready: false, visible: true, led: undefined, onRelease: undefined as Person['onRelease'],
    animator: { stance: 'none', crouched: false, lookAt: undefined, play: (name: PersonClip) => { played.push(name); }, stop: vi.fn(), isPlaying: () => false },
    move: set,
    place: set,
    clip: () => ({ last: 30, rate: 30, root: (frame: number, out: { x: number; z: number; turn: number }) => Object.assign(out, { x: 0, z: 0, turn: 0, frame }) }),
    dispose: () => { world.destroyEntity(entity); },
  };
  world.attach(entity, 'transform', person as never);
  world.attach(entity, 'damageable', new Vitals(world, entity, 0, () => undefined));
  return person as unknown as Person;
}

export interface Street {
  readonly world: GameWorld;
  readonly town: Town;
  readonly people: Pedestrian[];
  readonly played: PersonClip[];
  /** Adds someone to a pavement near the middle. */
  add(role?: PersonRole, from?: Readonly<Vec3>): Pedestrian;
  /** How the crowd lets people talk. */
  readonly talk: SmallTalk;
  /** `each` is called after every thought, 30 times a second. */
  run(seconds: number, each?: () => void): void;
  dispose(): void;
}

export async function openStreet(x: number, z: number, seed = 7): Promise<Street> {
  const repo = path.resolve(import.meta.dirname, '../../..');
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(path.join(repo, url))));
  const world = new GameWorld({ input: {} as InputState, camera: {} as CameraRig, settings: {} as Settings, scene: new Scene(), physics: await createPhysicsWorld() });
  world.physics.step();
  const stop = perception.start(world);
  const navigation = await Navigation.load(200);
  await navigation.follow(x, z);
  const town = new Town(world, navigation, newport);
  town.hour = 13;
  const middle = { x, y: 0, z };
  town.look(middle);
  town.player.set(x, -100, z);
  const people: Pedestrian[] = [];
  const played: PersonClip[] = [];
  const notice = perception.notice((danger) => { for (const each of people) each.notice(danger); });
  // As the crowd does.
  const hurt = world.events.on('damage', ({ target, hit }) => people.find(({ entity }) => entity === target)?.hurt(hit));
  const died = world.events.on('death', ({ entity: who }) => people.find(({ entity }) => entity === who)?.die());
  const random = seeded(seed);
  const near = newport.paths.flatMap(({ points, crossing }, i) => {
    const [a, b] = points;
    return crossing === undefined && a && b && Math.hypot(a[0] - x, a[2] - z) < 55 ? [{ path: i, a, b }] : [];
  });
  return {
    world, town, people, played, talk: new SmallTalk(town),
    add(role = 'civilian', from) {
      const each = new Pedestrian(town, nobody(world, role, played), people.length + 1);
      for (let i = 0; i < 40; i++) {
        const joint = from ? town.router.nearest(from.x, from.y, from.z) : undefined;
        const { path: number, a, b } = near[Math.floor(random() * near.length)] ?? { path: 0, a: [0, 0, 0] as const, b: [0, 0, 0] as const };
        const t = random();
        const at = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as const;
        if (!from && people.some(({ position }) => Math.hypot(position.x - at[0], position.z - at[2]) < 1)) continue;
        if (each.start(joint ?? { path: number, before: 1, at })) break;
      }
      people.push(each);
      return each;
    },
    run(seconds, look) {
      for (let i = 0; i < seconds * 30; i++) {
        signals.seconds += BEAT;
        perception.step(BEAT);
        navigation.stand(town.player.y > -50 ? town.player : undefined);
        navigation.step(BEAT);
        for (const each of people) each.think(middle);
        look?.();
        for (const each of people) {
          each.step(BEAT / 2);
          each.step(BEAT / 2);
        }
        for (let k = people.length - 1; k >= 0; k--) if (people[k]?.done) people.splice(k, 1)[0]?.dispose();
      }
    },
    dispose() {
      notice();
      hurt();
      died();
      stop();
      for (const each of people) each.dispose();
      navigation.dispose();
      crossings.clear();
      signals.seconds = 0;
      vi.unstubAllGlobals();
    },
  };
}

export const apart = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => Math.hypot(a.x - b.x, a.z - b.z);
