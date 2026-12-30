import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { ProvingGround } from '../../vehicles/physics/proving-ground.ts';
import { addRailway, railway, SolidTrain } from './site.ts';

/** Where the cars stand, as a distance along the southern track. */
const SPOT = railway.map.from + 900;

describe.each(['hatchback', 'saloon', 'van', 'bus', 'motorbike', 'articulated-lorry'] as const)('a %s on the track', (model) => {
  it.each([0, 0.6, Math.PI / 2])('is thrown out of the way, turned by %f', async (turned) => {
    const ground = await ProvingGround.create('grass', 0, -60);
    addRailway(ground.physics);
    const place = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    const train = new SolidTrain(ground.physics, { kind: 'passenger', way: 1 }, SPOT - 70);
    const { path } = train.train;
    path.at(SPOT, place);
    ground.physics.step();
    const car = ground.fleet.spawn(model, { x: place.x, y: place.y + 0.6, z: place.z }, Math.atan2(-place.tx, -place.tz) + turned);
    const from = new Vector3().copy(car.position);
    let [fastest, highest, inside, before] = [0, 0, 0, -1];
    const at = new Vector3();
    ground.run(9, (t) => {
      // The car stands there before the train comes.
      if (t > 1.5) {
        if (before < 0) before = train.train.speed;
        train.step();
      }
      const speed = Math.hypot(car.velocity.x, car.velocity.y, car.velocity.z);
      if (t > 1.5) fastest = Math.max(fastest, speed);
      highest = Math.max(highest, car.position.y - from.y);
      const middle = car.body.worldCom();
      train.cars.forEach((_, i) => {
        at.copy(train.into(i, middle));
        if (Math.abs(at.x) < 0.9 && at.y > 0.9 && at.y < 3.4 && Math.abs(at.z) < 9) inside++;
      });
      return true;
    });
    expect(before).toBeGreaterThan(20);
    // It flies, but not into the sky, and the train goes on as if nothing had happened, without it inside.
    expect(fastest).toBeGreaterThan(15);
    expect(fastest).toBeLessThan(45);
    expect(highest).toBeLessThan(16);
    expect(inside).toBe(0);
    expect(train.train.speed).toBeGreaterThan(before);
  }, 30_000);
});
