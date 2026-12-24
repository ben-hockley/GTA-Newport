import RAPIER from '@dimforge/rapier3d-compat';
import { Scene, Vector3 } from 'three/webgpu';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type Danger, Perception } from '../../../src/ai/perception/perception.ts';
import { inView, sightRange } from '../../../src/ai/perception/senses.ts';
import type { CameraRig, EntityId, InputState, Settings } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { GameWorld } from '../../../src/engine/world.ts';

const NOBODY = 77 as EntityId;
let world: GameWorld;
let perception: Perception;
let stop: () => void;

beforeEach(async () => {
  world = new GameWorld({ input: {} as InputState, camera: {} as CameraRig, settings: {} as Settings, scene: new Scene(), physics: await createPhysicsWorld() });
  // A wall from west to east, 5 metres north of the middle.
  world.physics.createCollider(RAPIER.ColliderDesc.cuboid(4, 3, 0.1).setTranslation(0, 3, -5).setCollisionGroups(collisionGroups('static')));
  world.physics.step();
  perception = new Perception();
  stop = perception.start(world);
});
afterEach(() => { stop(); });

const at = (x: number, z: number): Vector3 => new Vector3(x, 0, z);

test('people see ahead and to the side, but not behind them, far away or through walls', () => {
  expect(perception.sees(at(0, 0), 0, at(0, -4).setY(1))).toBe(true);
  expect(perception.sees(at(0, 0), 0, at(0, -9).setY(1))).toBe(false);
  expect(perception.sees(at(0, 0), 0, at(10, -9).setY(1))).toBe(true);
  expect(perception.sees(at(0, 0), 0, at(0, 9).setY(1))).toBe(false);
  expect(perception.sees(at(0, 0), Math.PI, at(0, 9).setY(1))).toBe(true);
  expect(perception.sees(at(0, 0), Math.PI, at(0, 300).setY(1))).toBe(false);
  // Someone right behind them.
  expect(inView(at(0, 0), 0, at(0, 2), 50)).toBe(true);
});

test('they see less at night and in fog', () => {
  expect(sightRange(2, 1000)).toBeLessThan(sightRange(12, 1000));
  expect(sightRange(12, 20)).toBe(20);
});

test('shots are heard around corners, and a second one is part of the same danger', () => {
  const noticed = vi.fn();
  perception.notice(noticed);
  const shot = { shooter: NOBODY, weapon: 'pistol', origin: at(0, -20), direction: at(0, 1), audibleRadius: 60 };
  world.events.emit('shotFired', shot);
  perception.step(1);
  world.events.emit('shotFired', { ...shot, origin: at(3, -20) });
  expect(noticed).toHaveBeenCalledTimes(2);
  expect(perception.dangers).toHaveLength(1);
  const [danger] = perception.dangers as [Danger];
  expect(danger).toMatchObject({ kind: 'gunfire', source: NOBODY, crime: 'shooting' });
  expect(perception.hears(at(0, 0), danger)).toBe(true);
  expect(perception.hears(at(0, 50), danger)).toBe(false);
  perception.step(60);
  expect(perception.dangers).toHaveLength(0);
});

test('counts those who see a place, but not the asleep or the one who did it', () => {
  const watcher = (entity: number, x: number, heading: number, awake = true) => ({ entity: entity as EntityId, position: at(x, 0), heading, awake });
  const leave = perception.watch(watcher(1, 0, Math.PI));
  perception.watch(watcher(2, 3, Math.PI));
  perception.watch(watcher(3, 3, Math.PI, false));
  perception.watch(watcher(4, 3, 0));
  expect(perception.see(at(0, 20))).toBe(2);
  expect(perception.see(at(0, 20), 2 as EntityId)).toBe(1);
  leave();
  expect(perception.see(at(0, 20))).toBe(1);
});
