import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { collisionGroups, Layer } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { controls, ProvingGround } from './proving-ground.ts';

const MODELS = ['hatchback', 'saloon', 'van', 'golf-buggy', 'supermini', 'estate', 'suv', 'executive', 'sports', 'hot-hatch', 'taxi', 'police-car', 'bus', 'double-decker', 'box-lorry', 'flatbed', 'articulated-lorry', 'motorbike', 'ambulance'] as const;

/** As the player and pedestrians make theirs, in `src/characters/player/body.ts` and `src/characters/people/body.ts`. */
function person({ physics }: ProvingGround, x: number, z: number): RigidBody {
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.95, z));
  physics.createCollider(
    RAPIER.ColliderDesc.capsule(0.6, 0.3)
      .setCollisionGroups(collisionGroups('characters'))
      .setSolverGroups((collisionGroups('characters') & ~Layer.vehicles) >>> 0),
    body,
  );
  return body;
}

describe.each(MODELS)('people against the %s', (model) => {
  it('do not move it by standing in it or walking into it', async () => {
    for (const asleep of [false, true]) {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
      ground.run(asleep ? 3 : 0.4);
      expect(car.body.isSleeping()).toBe(asleep);
      const from = new Vector3().copy(car.position);
      const { width, length } = car.handling.size;
      // One at each front corner, a little inside the bodywork, and one who walks through it from the side.
      for (const side of [-1, 1]) person(ground, side * (width / 2), -length / 2 + 0.2);
      const walker = person(ground, -3, 0);
      let [x, furthest, fastest, hop] = [-3, 0, 0, 0];
      ground.run(4, () => {
        x += 1.5 * FIXED_STEP;
        walker.setNextKinematicTranslation({ x, y: 0.95, z: 0 });
        // From the body itself: `position` stands still while it sleeps.
        const at = car.body.translation();
        furthest = Math.max(furthest, Math.hypot(at.x - from.x, at.z - from.z));
        hop = Math.max(hop, Math.abs(at.y));
        fastest = Math.max(fastest, Math.hypot(car.velocity.x, car.velocity.z));
        return undefined;
      });
      expect(furthest, `asleep ${String(asleep)}`).toBeLessThan(0.01);
      expect(fastest, `asleep ${String(asleep)}`).toBeLessThan(0.05);
      expect(hop, `asleep ${String(asleep)}`).toBeLessThan(0.02);
      // Whoever walked through it has gone, so it rests again.
      ground.run(2);
      expect(car.body.isSleeping()).toBe(true);
    }
  });

  it('are touched but do not stop it', async () => {
    const ground = await ProvingGround.create();
    const car = ground.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
    car.setControls(controls({ throttle: 1 }));
    ground.run(20, () => car.speed < 10);
    const victim = person(ground, car.position.x, car.position.z - 6).collider(0);
    let [touched, slowest] = [false, Infinity];
    ground.run(1, () => {
      ground.physics.contactPairsWith(victim, (other) => { touched ||= other.parent()?.handle === car.body.handle; });
      slowest = Math.min(slowest, car.speed);
      return undefined;
    });
    expect(touched).toBe(true);
    expect(slowest).toBeGreaterThan(9.5);
  });
});

it('vehicles still stop each other', async () => {
  const ground = await ProvingGround.create();
  const parked = ground.fleet.spawn('van', { x: 0, y: 0, z: -30 }, 0);
  const car = ground.fleet.spawn('hatchback', { x: 0, y: 0, z: 0 }, 0);
  car.setControls(controls({ throttle: 1 }));
  ground.run(6);
  expect(parked.position.z).toBeLessThan(-30.5);
  expect(car.position.z).toBeGreaterThan(parked.position.z + 3);
});
