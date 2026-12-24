import { Group, Scene, Vector3 } from 'three/webgpu';
import { beforeEach, expect, test, vi } from 'vitest';
import type { Person as Drawn } from '../../../src/characters/appearance/person.ts';
import { createSkeleton } from '../../../src/characters/appearance/skeleton.ts';
import { PersonBody } from '../../../src/characters/people/body.ts';
import { actors } from '../../../src/engine/actors.ts';
import type { CameraRig, InputState, Settings } from '../../../src/engine/contracts.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { people } from '../../../src/engine/people.ts';
import { CastHit, castRay, createPhysicsWorld } from '../../../src/engine/physics.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import { clips } from '../animation/people.ts';

const PEOPLE = queryGroups('characters');
const still = new Vector3();
let world: GameWorld;
let body: PersonBody;

beforeEach(async () => {
  world = new GameWorld({ input: {} as InputState, camera: {} as CameraRig, settings: {} as Settings, scene: new Scene(), physics: await createPhysicsWorld() });
  const skeleton = createSkeleton('male', 0);
  const object = new Group();
  const [hips] = skeleton.bones;
  if (hips) object.add(hips);
  const drawn = { object, skeleton, dispose: () => { object.removeFromParent(); } } as unknown as Drawn;
  body = new PersonBody(world, drawn, clips, 1, 'civilian');
});

/** Who a ray from the west meets at chest height. */
function met(x: number): unknown {
  const hit = new CastHit();
  world.physics.step();
  castRay(world.physics, { x: x - 3, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 }, 6, PEOPLE, hit);
  return (hit.collider?.parent()?.userData as { entity?: unknown } | undefined)?.entity;
}

test('goes where the owner says, and is drawn between two steps', () => {
  body.place({ x: 0, y: 0, z: 0 }, 0);
  body.move({ x: 1, y: 0, z: 0 }, 0.5, still);
  body.draw(0.5);
  expect(body.drawn.object.position.x).toBeCloseTo(0.5);
  expect(world.get(body.entity, 'transform')?.position.x).toBe(1);
  expect(actors.of(body.entity)?.heading).toBe(0.5);
});

test('is solid only when asked, and never while someone holds them', () => {
  body.place({ x: 5, y: 0, z: 0 }, 0);
  expect(met(5)).toBeUndefined();
  body.solid = true;
  expect(met(5)).toBe(body.entity);
  body.move({ x: 7, y: 0, z: 0 }, 0, still);
  world.physics.step();
  expect(met(7)).toBe(body.entity);

  const released = vi.fn();
  body.onRelease = released;
  body.actor.hold();
  expect(met(7)).toBeUndefined();
  body.move({ x: 9, y: 0, z: 0 }, 0, still);
  body.actor.release({ feet: { x: 2, y: 0, z: 0 }, heading: 1 });
  expect(released).toHaveBeenCalledOnce();
  expect(body.position.x).toBe(2);
  expect(met(2)).toBe(body.entity);
});

test('leaves nothing behind, also when nobody will look after them', () => {
  body.solid = true;
  const { entity } = body;
  people.adopt(body);
  expect(actors.of(entity)).toBeUndefined();
  expect(world.get(entity, 'transform')).toBeUndefined();
  expect(world.physics.bodies.len()).toBe(0);
  expect(world.scene.children).toHaveLength(0);
});
