import { Quaternion, Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameEvents } from '../../../src/engine/events.ts';
import { sounds } from '../../../src/engine/sounds.ts';
import type { Vehicle } from '../../../src/engine/vehicles.ts';
import { CABINS } from '../../../src/vehicles/interaction/cabins.ts';
import { HANDLING } from '../../../src/vehicles/physics/handling.ts';
import { Doors } from './scene.ts';

const F = 'KeyF';
const MODELS = ['hatchback', 'saloon', 'van', 'golf-buggy', 'supermini', 'estate', 'suv', 'executive', 'sports', 'hot-hatch', 'taxi', 'police-car', 'bus', 'double-decker', 'box-lorry', 'flatbed', 'articulated-lorry', 'motorbike', 'ambulance'] as const;
let doors: Doors | undefined;
afterEach(() => {
  doors?.dispose();
  doors = undefined;
});
async function open(ground = true): Promise<Doors> {
  doors = await Doors.create(ground);
  return doors;
}

/** The names of the events, in order. */
function listen(own: Doors): (keyof GameEvents)[] {
  const heard: (keyof GameEvents)[] = [];
  for (const name of ['vehicleEntered', 'vehicleExited', 'crime'] as const) own.world.events.on(name, () => heard.push(name));
  return heard;
}

const drives = (own: Doors) => () => own.boarding.stage === 'drive';
const onFoot = (own: Doors) => () => own.boarding.stage === 'foot';

/** The player in the vehicle's space. */
function seen(own: Doors, vehicle: Vehicle): Vector3 {
  return new Vector3().copy(own.actor.object.position).sub(vehicle.position).applyQuaternion(new Quaternion().copy(vehicle.rotation).invert());
}

/** Free to go, on the ground, and not in anything. */
function standsFree(own: Doors): void {
  expect(own.boarding.stage).toBe('foot');
  expect(own.actor.held).toBe(false);
  const { x, y, z } = own.motor.body.position;
  expect(y).toBeGreaterThan(-0.05);
  expect(own.actor.fits({ x, y: y + 0.03, z })).toBe(true);
}

async function drive(model: string, own?: Doors): Promise<{ own: Doors; car: Vehicle }> {
  const scene = own ?? (await open());
  const car = scene.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
  scene.stand(2.5, 0.5, Math.PI / 2);
  scene.run(0.5);
  scene.tap(F);
  expect(scene.run(10, drives(scene))).toBe(true);
  return { own: scene, car };
}

describe('getting in', () => {
  it('has a cabin for every vehicle', () => {
    expect(Object.keys(CABINS).toSorted()).toEqual([...HANDLING.keys()].toSorted());
    for (const [model, { seats }] of Object.entries(CABINS)) expect(seats.length, model).toBe(HANDLING.get(model)?.seats ?? seats.length);
  });

  it.each(MODELS)('works from 100 random places round the %s', async (model) => {
    let n = 7;
    const random = (): number => (n = (n * 16807) % 2147483647) / 2147483647;
    let entered = 0;
    let slowest = 0;
    const caught: number[] = [];
    const own = await open();
    // A wall behind it and a post beside it make some of the ways longer.
    const half = (HANDLING.get(model)?.size.length ?? 5) / 2;
    own.box([0.15, 1, 0.15], [half > 3 ? -3.1 : -2.1, 1, 1.4]);
    // Behind the trailer, if it has one.
    const wall = model === 'articulated-lorry' ? 12.4 : Math.max(4.4, half + 1.8);
    own.box([2, 1.5, 0.2], [0.8, 1.5, wall]);
    own.world.physics.step();
    for (let i = 0; i < 100; i++) {
      const car = own.fleet.spawn(model, { x: 0, y: 0, z: 0 }, random() * 0.3 - 0.15);
      // `fits` only knows the trailer once the world has taken a step.
      if (car.trailer) own.world.physics.step();
      do {
        const angle = random() * Math.PI * 2;
        const far = 1.6 + random() * 3.6;
        const { x: halfX, z: halfZ } = model === 'golf-buggy' ? { x: 0.75, z: 1.3 } : { x: 1.1, z: half > 3 ? half + 0.6 : Math.min(2.7, half + 0.6) };
        own.stand(Math.sin(angle) * (halfX + far - 1), Math.cos(angle) * (halfZ + far - 1), random() * Math.PI * 2);
      } while (!own.actor.fits({ x: own.motor.body.position.x, y: 0.03, z: own.motor.body.position.z }));
      own.run(0.3);
      own.tap(F);
      const startZ = own.motor.body.position.z;
      let steps = 0;
      own.run(20, () => ++steps > 0 && (own.boarding.stage === 'drive' || own.boarding.stage === 'foot'));
      const { stage } = own.boarding;
      expect(['drive', 'foot'], `number ${String(i)}`).toContain(stage);
      if (stage === 'drive') {
        entered++;
        slowest = Math.max(slowest, steps / 60);
        expect(car.occupants[0]).toBe(own.world.player);
        expect(seen(own, car).x).toBeGreaterThan(model === 'motorbike' ? -0.1 : 0.2);
        own.tap(F);
        expect(own.run(10, onFoot(own)), `number ${String(i)} gets out`).toBe(true);
      }
      // Nobody gets into a car that is behind a wall.
      else if (startZ <= wall + 0.2) caught.push(i);
      standsFree(own);
      expect(car.occupants[0]).toBeNull();
      own.fleet.remove(car.entity);
      own.world.physics.step();
    }
    // The way round a long one is long enough to be caught by the post now and then.
    expect(caught.length, caught.join()).toBeLessThanOrEqual(half > 3 ? 2 : 0);
    // Beside a long one, more of the places are behind the wall.
    expect(entered).toBeGreaterThan(half > 3 ? 80 : 90);
    expect(slowest).toBeLessThan(10);
  }, 120_000);

  it('tells others once, and in order', async () => {
    const own = await open();
    const heard = listen(own);
    const car = own.fleet.spawn('hatchback', { x: 0, y: 0, z: 0 }, 0);
    own.stand(2.5, 0.5, Math.PI / 2);
    own.tap(F);
    own.run(10, drives(own));
    expect(heard).toEqual(['crime', 'vehicleEntered']);
    own.tap(F);
    own.run(10, onFoot(own));
    expect(heard).toEqual(['crime', 'vehicleEntered', 'vehicleExited']);
    expect(car.occupants).toEqual(car.occupants.map(() => null));
    // Their own by now.
    own.run(0.3);
    own.tap(F);
    own.run(10, drives(own));
    expect(heard.slice(3)).toEqual(['vehicleEntered']);
  });

  it('uses the passenger door when the driver side is blocked, and slides over', async () => {
    const own = await open();
    own.box([0.2, 1.5, 4], [1.35, 1.5, 0]);
    own.world.physics.step();
    const car = own.fleet.spawn('saloon', { x: 0, y: 0, z: 0 }, 0);
    own.stand(-3, 2, 0);
    own.run(0.3);
    own.tap(F);
    let slid = false;
    expect(own.run(12, () => ((slid ||= own.boarding.stage === 'slide'), own.boarding.stage === 'drive'))).toBe(true);
    expect(slid).toBe(true);
    expect(car.occupants[0]).toBe(own.world.player);
    own.tap(F);
    expect(own.run(12, onFoot(own))).toBe(true);
    standsFree(own);
    expect(own.motor.body.position.x).toBeLessThan(-0.9);
  });

  it('breaks the window of a locked car', async () => {
    const own = await open();
    const heard = listen(own);
    const car = own.fleet.spawn('saloon', { x: 0, y: 0, z: 0 }, 0);
    car.locked = true;
    own.stand(3, 0, Math.PI / 2);
    own.tap(F);
    const stages = new Set<string>();
    expect(own.run(12, () => (stages.add(own.boarding.stage), own.boarding.stage === 'drive'))).toBe(true);
    expect(stages.has('smash')).toBe(true);
    expect(car.locked).toBe(false);
    expect(heard).toEqual(['crime', 'vehicleEntered']);
  });

  it.each(MODELS)('pulls the driver out of the %s', async (model) => {
    const own = await open();
    const heard = listen(own);
    const car = own.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
    const driver = own.driver(car);
    own.stand(-3, 1, 0);
    own.tap(F);
    expect(own.run(14, drives(own))).toBe(true);
    expect(car.occupants[0]).toBe(own.world.player);
    expect(heard).toEqual(['crime', 'vehicleExited', 'vehicleEntered']);
    expect(own.run(8, () => !driver.held)).toBe(true);
    const at = driver.object.position;
    expect(Math.abs(at.y)).toBeLessThan(0.1);
    expect(Math.hypot(at.x, at.z)).toBeGreaterThan(1);
  });

  it('takes less long without a door, and makes no sound of one', async () => {
    const own = await open();
    const play = vi.spyOn(sounds, 'play');
    const times = (['hatchback', 'golf-buggy'] as const).map((model) => {
      const car = own.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
      own.stand(1.9, 0.2, Math.PI / 2);
      own.run(0.3);
      own.tap(F);
      let steps = 0;
      expect(own.run(10, () => (steps++, own.boarding.stage === 'drive'))).toBe(true);
      own.tap(F);
      expect(own.run(10, () => (steps++, own.boarding.stage === 'foot'))).toBe(true);
      standsFree(own);
      const heard = play.mock.calls.filter(([name]) => name.startsWith('car-door')).length;
      play.mockClear();
      own.fleet.remove(car.entity);
      own.world.physics.step();
      return { seconds: steps / 60, heard };
    });
    play.mockRestore();
    expect(times[0]?.heard).toBe(4);
    expect(times[1]?.heard).toBe(0);
    expect(times[1]?.seconds).toBeLessThan((times[0]?.seconds ?? 0) - 1);
  });

  it('gives up when the player walks off', async () => {
    const own = await open();
    own.fleet.spawn('hatchback', { x: 0, y: 0, z: 0 }, 0);
    own.stand(-5, 0, 0);
    own.tap(F);
    own.run(0.4);
    expect(own.boarding.stage).toBe('walk');
    own.press('KeyA');
    own.run(0.4);
    expect(own.boarding.stage).toBe('foot');
    own.run(0.6);
    expect(own.motor.body.position.x).toBeLessThan(-4);
    standsFree(own);
  });

  it('does nothing far from a car, or when no door can be reached', async () => {
    const own = await open();
    own.fleet.spawn('hatchback', { x: 0, y: 0, z: 0 }, 0);
    own.stand(12, 0);
    own.tap(F);
    expect(own.boarding.stage).toBe('foot');
    own.box([0.2, 1.5, 4], [1.25, 1.5, 0]);
    own.box([0.2, 1.5, 4], [-1.25, 1.5, 0]);
    own.world.physics.step();
    own.stand(0, 4);
    own.tap(F);
    expect(own.boarding.stage).toBe('foot');
  });

  it('lets go when the vehicle is gone', async () => {
    const { own, car } = await drive('hatchback');
    own.fleet.remove(car.entity);
    own.run(0.2);
    standsFree(own);
  });
});

describe('getting out', () => {
  const PLACES: readonly (readonly [string, (own: Doors) => void])[] = [
    ['a wall on the right', (own) => { own.box([0.2, 1.5, 5], [1.3, 1.5, 0]); }],
    ['a wall on the left', (own) => { own.box([0.2, 1.5, 5], [-1.3, 1.5, 0]); }],
    ['walls on both sides', (own) => { own.box([0.2, 1.5, 5], [1.3, 1.5, 0]); own.box([0.2, 1.5, 5], [-1.3, 1.5, 0]); }],
    ['walls all round', (own) => { for (const [half, at] of [[[0.2, 1.5, 5], [1.3, 1.5, 0]], [[0.2, 1.5, 5], [-1.3, 1.5, 0]], [[3, 1.5, 0.2], [0, 1.5, 2.7]], [[3, 1.5, 0.2], [0, 1.5, -2.9]]] as const) own.box(half, at); }],
    ['a narrow gap on the right', (own) => { own.box([0.2, 1.5, 5], [1.85, 1.5, 0]); }],
    ['a slanting wall', (own) => { own.box([0.2, 1.5, 5], [1.9, 1.5, 0], 0.25); }],
    ['a low wall', (own) => { own.box([0.2, 0.4, 5], [1.4, 0.4, 0]); }],
  ];

  it.each(PLACES)('never ends inside something: %s', async (_, build) => {
    const { own, car } = await drive('hatchback');
    build(own);
    own.world.physics.step();
    own.tap(F);
    const out = own.run(8, onFoot(own));
    // Staying in is right only when there is no way out.
    if (!out) expect(own.boarding.stage).toBe('drive');
    else standsFree(own);
    expect(out).toBe(true);
    own.run(1);
    standsFree(own);
    expect(car.occupants[0]).toBeNull();
  });

  it('works at 60 random places in a maze', async () => {
    let n = 11;
    const random = (): number => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) {
      const { own } = await drive(MODELS[i % MODELS.length] ?? 'van');
      for (let k = 0; k < 7; k++) {
        const angle = random() * Math.PI * 2;
        const [x, z] = [Math.sin(angle) * (1.7 + random() * 1.6), Math.cos(angle) * (3.3 + random())];
        own.box([0.1 + random() * 0.4, 0.3 + random() * 1.4, 0.1 + random() * 0.4], [x, 0.3, z], random() * 3);
      }
      own.world.physics.step();
      own.tap(F);
      const out = own.run(8, onFoot(own));
      if (out) standsFree(own);
      else expect(own.boarding.stage, `number ${String(i)}`).toBe('drive');
      own.dispose();
    }
  }, 60_000);

  it('gets out beside a drop, and off a roof', async () => {
    const own = await open(false);
    own.box([1.2, 0.5, 6], [0, -0.5, 0]);
    own.box([60, 0.5, 60], [0, -8.5, 0]);
    own.world.physics.step();
    const car = own.fleet.spawn('hatchback', { x: 0, y: 0, z: 0 }, 0);
    own.motor.place({ x: 0, y: 0, z: 4 }, 0);
    own.run(0.3);
    own.tap(F);
    // Neither door has ground beside it.
    expect(own.boarding.stage).toBe('foot');
    expect(car.occupants[0]).toBeNull();
  });

  it('climbs out of a car on its roof', async () => {
    const { own, car } = await drive('hatchback');
    car.body.setTranslation({ x: 0, y: 1.6, z: 0 }, true);
    car.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
    own.run(2);
    own.tap(F);
    expect(own.run(8, onFoot(own))).toBe(true);
    standsFree(own);
  });

  it('jumps out of a moving car, which rolls on', async () => {
    const { own, car } = await drive('saloon');
    own.press('KeyW');
    own.run(4);
    own.press('KeyW', false);
    const { speed } = car;
    expect(speed).toBeGreaterThan(12);
    own.tap(F);
    expect(own.boarding.stage).toBe('foot');
    expect(car.occupants[0]).toBeNull();
    own.run(0.5);
    expect(own.motor.stunned).toBe(true);
    expect(car.speed).toBeGreaterThan(speed * 0.8);
    own.run(4);
    standsFree(own);
    expect(own.motor.stunned).toBe(false);
  });
});

describe('at the wheel', () => {
  it.each(MODELS.filter((name) => name !== 'motorbike'))('keeps both hands on the rim of the %s', async (model) => {
    const { own, car } = await drive(model);
    const { Posture, rimAt, wheelTurn } = await import('../../../src/vehicles/interaction/posture.ts');
    const { LOOKS } = await import('../../../src/vehicles/visual/catalogue.ts');
    const { Object3D } = await import('three/webgpu');
    const posture = new Posture();
    const body = new Object3D();
    let worst = 0;
    let most = 0;
    for (let i = 0; i < 480; i++) {
      own.press('KeyW', i % 240 < 150);
      own.press('KeyA', i % 160 < 60);
      own.press('KeyD', i % 160 >= 80 && i % 160 < 140);
      own.step();
      car.applyBody(body, 1);
      posture.sit(own.actor, car, body, 0, 1 / 60);
      own.walker.animator.update(1 / 60);
      const turn = wheelTurn(car, LOOKS[model]);
      most = Math.max(most, Math.abs(turn));
      if (i < 30) continue;
      for (const [side, name] of [[0, 'LeftHand'], [1, 'RightHand']] as const) {
        const angle = (side === 0 ? Math.PI - 0.42 : 0.42) + turn;
        const rim = rimAt(LOOKS[model], CABINS[model].rim, angle, new Vector3()).applyQuaternion(body.quaternion).add(body.position);
        // The rim goes through the fist, which is as far from the wrist as the palm is long.
        const wrist = own.walker.at(name);
        worst = Math.max(worst, Math.abs(wrist.distanceTo(rim) - 0.102));
      }
    }
    expect(most).toBeGreaterThan(1);
    expect(worst).toBeLessThan(0.02);
  });
});
