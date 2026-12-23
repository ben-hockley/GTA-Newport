import { Scene } from 'three/webgpu';
import { expect, test } from 'vitest';
import { ViewStackRig } from '../../src/engine/camera-rig.ts';
import type { Interactable, Transform } from '../../src/engine/contracts.ts';
import { DEFAULT_BINDINGS } from '../../src/engine/input/bindings.ts';
import { Input } from '../../src/engine/input/input.ts';
import { createPhysicsWorld } from '../../src/engine/physics.ts';
import { settings } from '../../src/engine/settings.ts';
import { GameWorld } from '../../src/engine/world.ts';

const transform: Transform = {
  position: { x: 1, y: 2, z: 3 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
};

const door: Interactable = {
  position: transform.position,
  radius: 1,
  prompt: 'Open the door',
  canInteract: () => true,
  interact: () => undefined,
};

async function createWorld(): Promise<GameWorld> {
  return new GameWorld({
    input: new Input(DEFAULT_BINDINGS, settings),
    camera: new ViewStackRig(settings),
    settings,
    scene: new Scene(),
    physics: await createPhysicsWorld(),
  });
}

test('components can be attached, found, replaced and detached', async () => {
  const world = await createWorld();
  const entity = world.createEntity();
  world.attach(entity, 'transform', transform);
  world.attach(entity, 'interactable', door);
  expect(world.get(entity, 'transform')).toBe(transform);

  const other = { ...door, prompt: 'Close the door' };
  world.attach(entity, 'interactable', other);
  expect(world.get(entity, 'interactable')).toBe(other);
  expect(world.count('interactable')).toBe(1);

  world.detach(entity, 'interactable');
  expect(world.get(entity, 'interactable')).toBeUndefined();
  expect(world.get(entity, 'transform')).toBe(transform);
});

test('destroying an entity detaches everything, even while visiting', async () => {
  const world = await createWorld();
  const entities = [world.createEntity(), world.createEntity(), world.createEntity()];
  for (const entity of entities) world.attach(entity, 'transform', transform);

  const visited: number[] = [];
  world.each('transform', (component, entity) => {
    expect(component).toBe(transform);
    visited.push(entity);
    world.destroyEntity(entity);
  });
  expect(visited).toEqual(entities);
  expect(world.count('transform')).toBe(0);
  expect(world.entityCount).toBe(1); // The player.
});

test('the player always exists, and destroyed entities stay gone', async () => {
  const world = await createWorld();
  expect(() => {
    world.destroyEntity(world.player);
  }).toThrow('player');

  const entity = world.createEntity();
  world.destroyEntity(entity);
  expect(() => {
    world.attach(entity, 'transform', transform);
  }).toThrow('does not exist');
  expect(world.createEntity()).not.toBe(entity);
});

test('a destroyed entity leaves the map', async () => {
  const world = await createWorld();
  const shop = world.createEntity();
  world.attach(shop, 'mapMarker', { kind: 'shop', label: 'Shop', position: transform.position });
  expect(world.count('mapMarker')).toBe(1);
  world.destroyEntity(shop);
  expect(world.count('mapMarker')).toBe(0);
});
