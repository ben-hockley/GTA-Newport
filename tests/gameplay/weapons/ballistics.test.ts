import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { type Bullet, type HitSurface, type Impact, partHit, stray } from '../../../src/gameplay/weapons/ballistics.ts';
import { seeded } from '../../../src/gameplay/weapons/random.ts';
import { Dummy, Stage } from './stage.ts';

const NORTH = new Vector3(0, 0, -1);

describe('a line through someone', () => {
  const at = (x: number, y: number): string | undefined => partHit(1.8, 0, 0, { x, y, z: 5 }, NORTH, { x, y, z: 0.3 });
  it('finds the part of the body', () => {
    expect(at(0, 1.65)).toBe('head');
    expect(at(0, 1.2)).toBe('torso');
    expect(at(0.24, 1.2)).toBe('arm');
    expect(at(0.1, 0.5)).toBe('leg');
  });
  it('goes past an ear and past a shin', () => {
    expect(at(0.2, 1.65)).toBeUndefined();
    expect(at(0.27, 0.4)).toBeUndefined();
  });
});

function fire(stage: Stage, from: Vector3, way = NORTH): { surfaces: HitSurface[]; impacts: Impact[]; distance: number } {
  const bullet: Bullet = { shooter: stage.world.player, origin: from, push: 5, damage: () => 30 };
  const impacts: Impact[] = [];
  const distance = stage.ballistics.fire(bullet, (hit) => impacts.push({ ...hit, point: hit.point.clone(), normal: hit.normal.clone() }), way);
  return { surfaces: impacts.map(({ surface }) => surface), impacts, distance };
}

describe('bullets', () => {
  it('leave marks to suit what they hit', async () => {
    const stage = await Stage.create();
    const surfaces: [string | undefined, HitSurface][] = [['asphalt', 'road'], ['grass', 'earth'], ['metal', 'metal'], [undefined, 'masonry']];
    surfaces.forEach(([surface], i) => {
      const wall = stage.box([0.5, 1, 0.5], [i * 3 + 10, 1, -5]);
      if (surface) wall.userData = { surface };
    });
    stage.world.physics.step();
    for (const [i, [, expected]] of surfaces.entries()) expect(fire(stage, new Vector3(i * 3 + 10, 1, 0)).surfaces).toEqual([expected]);
    expect(fire(stage, new Vector3(-5, 1.5, 0), new Vector3(0, 0.8, -0.6)).distance).toBe(300);
  });

  it('fly on through glass, which breaks', async () => {
    const stage = await Stage.create();
    const { world } = stage;
    const pane = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-5, 1.2, -4));
    const entity = world.createEntity();
    pane.userData = { entity };
    world.physics.createCollider(RAPIER.ColliderDesc.cuboid(1, 1.2, 0.01).setCollisionGroups(collisionGroups('static')), pane);
    const glass = { health: 1, maxHealth: 1, applyDamage: () => {
      glass.health = 0;
      world.physics.removeRigidBody(pane);
    } };
    world.attach(entity, 'damageable', glass);
    const behind = new Dummy(world, -5, -8);
    world.physics.step();
    expect(fire(stage, new Vector3(-5, 1.2, 0)).surfaces).toEqual(['glass', 'flesh']);
    expect(behind.hits).toHaveLength(1);
    expect(behind.hits[0]?.part).toBe('torso');
  });

  it('hit whoever stands behind the one they missed', async () => {
    const stage = await Stage.create();
    const near = new Dummy(stage.world, 0, -5);
    const far = new Dummy(stage.world, 0.2, -9);
    stage.world.physics.step();
    fire(stage, new Vector3(0.2, 1.68, 0));
    expect([near.hits.length, far.hits.length]).toEqual([0, 1]);
    expect(far.hits[0]?.part).toBe('head');
  });

  it('stray evenly inside their cone', () => {
    const random = seeded(3);
    let furthest = 0;
    const middle = new Vector3();
    for (let i = 0; i < 2000; i++) {
      const way = stray(NORTH.clone(), 0.05, random);
      furthest = Math.max(furthest, way.angleTo(NORTH));
      middle.add(way);
    }
    expect(furthest).toBeLessThan(0.0501);
    expect(furthest).toBeGreaterThan(0.045);
    expect(middle.normalize().angleTo(NORTH)).toBeLessThan(0.002);
  });
});
