import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import { DOORS } from '../../../src/world/rail/cars.ts';
import { HALTS, platformEdges } from '../../../src/world/rail/halts.ts';
import { addRailway, hill, railway, SolidTrain } from './site.ts';

/** Walks straight to a place. Returns whether it got there. */
function walk(motor: Motor, to: Readonly<Vector3>, step: (intent: Intent) => void, seconds = 40): boolean {
  const intent: Intent = { x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false };
  for (let i = 0; i < seconds / FIXED_STEP; i++) {
    const { x, z } = motor.body.position;
    const [dx, dz] = [to.x - x, to.z - z];
    const away = Math.hypot(dx, dz);
    if (away < 0.25) return true;
    intent.x = dx / away;
    intent.z = dz / away;
    step(intent);
  }
  return false;
}

describe.each(HALTS)('$name', (halt) => {
  /** Metres along the line and to its right, in the world. */
  const at = (along: number, right: number): Vector3 => {
    const place = railway.middle.at(railway.map.from + along, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    return new Vector3(place.x - place.tz * right, place.y, place.z + place.tx * right);
  };
  /** Out on a platform, a metre and a half from its edge. */
  const on = (along: number, side: number, off = 1.5): Vector3 => {
    const [right, left] = platformEdges(railway, railway.map.from + along);
    return at(along, side > 0 ? right + off : left - off);
  };

  it('can be walked from the street to both platforms, over the footbridge', async () => {
    const physics = await createPhysicsWorld();
    addRailway(physics);
    physics.step();
    const motor = new Motor(physics, 1 as EntityId);
    const street = at(...(halt.path.at(-1) ?? expect.fail()));
    motor.place(street.setY(hill(street.x, street.z) + 0.1));
    const step = (intent: Intent): void => {
      motor.step(FIXED_STEP, intent);
      physics.step();
    };
    const { side, entry, bridge } = halt;
    const way = [
      ...halt.path.slice(0, -1).reverse().map(([s, n]) => at(s, n)),
      on(entry, side, 5), on(entry, side), on(bridge - 12, side), on(bridge - 12, side, 3.35), on(bridge, side, 3.35),
      on(bridge, -side, 3.35), on(bridge - 12, -side, 3.35), on(bridge - 12, -side),
    ];
    way.forEach((spot, i) => { expect(walk(motor, spot, step), `leg ${String(i)}, at ${motor.body.position.toArray().map((v) => v.toFixed(1)).join()} on the way to ${spot.toArray().map((v) => v.toFixed(1)).join()}`).toBe(true); });
    expect(motor.body.position.y - (way.at(-1)?.y ?? 0)).toBeCloseTo(1.1, 1);
    expect(motor.rescues).toBe(0);
  }, 60_000);

  it.each([1, -1] as const)('lets people get on and off trains, way %i', async (way) => {
    const physics = await createPhysicsWorld();
    addRailway(physics);
    const first = new SolidTrain(physics, { kind: 'passenger', way });
    const stop = first.train.journey.stops.find(({ name }) => name === halt.name) ?? expect.fail();
    const train = new SolidTrain(physics, { kind: 'passenger', way }, stop.at - 3);
    train.train.speed = 1;
    for (let i = 0; i < 600 && train.train.doors < 1; i++) {
      train.step();
      physics.step();
    }
    expect(train.train.doors).toBe(1);
    const motor = new Motor(physics, 1 as EntityId);
    const step = (intent: Intent): void => {
      train.step({ aboard: true, blocked: Infinity, person: false, doorway: false });
      motor.step(FIXED_STEP, intent);
      physics.step();
    };
    train.cars.forEach((car, i) => {
      const side = train.train.side * (car.turned ? -1 : 1);
      for (const z of DOORS) {
        train.train.wait = 10;
        motor.place(train.out(i, side * 3, 1.4, z));
        expect(motor.body.findGround(1), `car ${String(i)}`).toBe('walkable');
        expect(walk(motor, train.out(i, 0, 0, z), step, 4), `on to car ${String(i)}`).toBe(true);
        expect(train.into(i, motor.body.position).y).toBeCloseTo(1.15, 1);
        train.train.wait = 10;
        expect(walk(motor, train.out(i, side * 3, 0, z), step, 4), `off car ${String(i)}`).toBe(true);
      }
    });
  }, 60_000);
});
