import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { controls, drift, KMH, lean, ProvingGround } from './proving-ground.ts';

const MODELS = ['hatchback', 'saloon', 'van', 'supermini', 'estate', 'suv', 'executive', 'sports', 'hot-hatch', 'taxi', 'police-car', 'bus', 'double-decker', 'box-lorry', 'flatbed', 'articulated-lorry', 'ambulance'] as const;
/** Degrees that they lean at least in a bend, for those that are built to stay flat. */
const FIRM: Readonly<Record<string, number>> = { 'sports': 2.2, 'hot-hatch': 2.4, 'police-car': 3, 'bus': 2, 'double-decker': 2, 'box-lorry': 2, 'flatbed': 1.8, 'articulated-lorry': 1.8 };
/** Too long and heavy to spin round: their tail only steps out, by this many degrees at least. */
const HEAVY: Readonly<Record<string, number>> = { 'bus': 12, 'double-decker': 12, 'box-lorry': 20, 'flatbed': 20, 'articulated-lorry': 20 };
const ORIGIN = { x: 0, y: 0, z: 0 };

async function moving(model: string, speed: number, surface = 'asphalt'): Promise<{ ground: ProvingGround; car: RoadVehicle }> {
  const ground = await ProvingGround.create(surface);
  const car = ground.fleet.spawn(model, ORIGIN, 0);
  car.setControls(controls({ throttle: 1 }));
  ground.run(60, () => car.speed < speed);
  return { ground, car };
}

describe.each(MODELS)('the %s at rest', (model) => {
  it('stands on its wheels without a tremor, and goes to sleep', async () => {
    const ground = await ProvingGround.create();
    const car = ground.fleet.spawn(model, ORIGIN, 0.7);
    ground.run(1);
    const from = new Vector3().copy(car.position);
    let furthest = 0;
    ground.run(4, () => {
      furthest = Math.max(furthest, from.distanceTo(car.position));
      return undefined;
    });
    expect(furthest).toBeLessThan(0.002);
    expect(Math.abs(car.position.y)).toBeLessThan(0.01);
    expect(lean(car)).toBeLessThan(0.1);
    expect(car.body.isSleeping()).toBe(true);
  });

  it('stays where it is on a steep hill, with and without the handbrake', async () => {
    for (const handbrake of [false, true]) {
      const ground = await ProvingGround.create('asphalt', 12 * (Math.PI / 180));
      // Across the slope, so that brakes and tyres both have to hold it.
      const car = ground.fleet.spawn(model, ORIGIN, 0.8);
      car.setControls(controls({ handbrake }));
      ground.run(2);
      const from = new Vector3().copy(car.position);
      ground.run(10);
      expect(from.distanceTo(car.position)).toBeLessThan(0.02);
    }
  });

  it('wakes up for the throttle', async () => {
    const ground = await ProvingGround.create();
    const car = ground.fleet.spawn(model, ORIGIN, 0);
    ground.run(3);
    expect(car.body.isSleeping()).toBe(true);
    car.setControls(controls({ throttle: 1 }));
    ground.run(2);
    expect(car.speed).toBeGreaterThan(model in HEAVY ? 4 : 5);
    expect(car.position.z).toBeLessThan(model in HEAVY ? -3 : -4);
  });
});

describe.each(MODELS)('the %s on flat ground', (model) => {
  it('never flips from steering alone', async () => {
    for (const speed of [40, 80, 120]) {
      // One long turn, then side to side in time with the springs.
      for (const period of [Infinity, 2.4, 1.6, 1.2, 0.8]) {
        const { ground, car } = await moving(model, speed * KMH);
        let worst = 0;
        ground.run(10, (time) => {
          const steer = period === Infinity || time % period < period / 2 ? 1 : -1;
          car.setControls(controls({ throttle: 0.6, steer }));
          worst = Math.max(worst, lean(car));
          return undefined;
        });
        expect(worst, `${String(speed)} km/h, ${String(period)} s`).toBeLessThan(12);
      }
    }
  });

  it('leans and dives where you can see it', async () => {
    const { ground, car } = await moving(model, 60 * KMH);
    let roll = 0;
    car.setControls(controls({ throttle: 0.5, steer: 1 }));
    ground.run(2, () => {
      roll = Math.max(roll, lean(car));
      return undefined;
    });
    expect(roll).toBeGreaterThan(FIRM[model] ?? 3.5);
    // Outwards: to the left in a right-hand bend.
    expect(new Vector3(1, 0, 0).applyQuaternion(car.rotation).y).toBeGreaterThan(model in HEAVY ? 0.03 : 0.04);
    // The nose goes down under the brakes and up under power.
    const nose = (): number => new Vector3(0, 0, -1).applyQuaternion(car.rotation).y;
    car.setControls(controls({ throttle: 1 }));
    ground.run(1);
    // Not while it changes gear.
    let highest = -1;
    ground.run(1, () => { highest = Math.max(highest, nose()); return undefined; });
    expect(highest).toBeGreaterThan(model in HEAVY ? 0.001 : 0.004);
    car.setControls(controls({ brake: 1 }));
    ground.run(0.5);
    expect(nose()).toBeLessThan(model in HEAVY ? -0.015 : -0.025);
  });

  it('steers right for right, and back to straight', async () => {
    const { ground, car } = await moving(model, 40 * KMH);
    car.setControls(controls({ throttle: 0.3, steer: 1 }));
    ground.run(1);
    expect(car.position.x).toBeGreaterThan(0.5);
    car.setControls(controls({ throttle: 0.3 }));
    ground.run(2);
    expect(drift(car)).toBeLessThan(2);
  });

  it('spins its tail round on the handbrake', async () => {
    const { ground, car } = await moving(model, 60 * KMH);
    car.setControls(controls({ steer: 1, handbrake: true }));
    let most = 0;
    ground.run(2, () => {
      most = Math.max(most, drift(car));
      return undefined;
    });
    expect(most).toBeGreaterThan(HEAVY[model] ?? 80);
  });

  it('brakes in a straight line, then reverses', async () => {
    const { ground, car } = await moving(model, 100 * KMH);
    const from = car.position.z;
    car.setControls(controls({ throttle: -1 }));
    ground.run(10, () => {
      expect(car.lights.brake).toBe(car.speed > 1.2);
      return car.speed > 1.2;
    });
    expect(from - car.position.z).toBeLessThan(60);
    expect(from - car.position.z).toBeGreaterThan(35);
    expect(Math.abs(car.position.x)).toBeLessThan(0.5);
    ground.run(3);
    expect(car.speed).toBeLessThan(-3);
    expect(car.lights.reverse).toBe(true);
    expect(car.engine.gear).toBe(-1);
  });
});

describe('the three cars', () => {
  it('are clearly different', async () => {
    const seconds: Record<string, number> = {};
    const slides: Record<string, number> = {};
    for (const model of MODELS) {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn(model, ORIGIN, 0);
      car.setControls(controls({ throttle: 1 }));
      seconds[model] = ground.run(60, () => car.speed < 100 * KMH);
      car.setControls(controls());
      ground.run(20, () => car.speed > 55 * KMH);
      car.setControls(controls({ throttle: 1, steer: 1 }));
      let slide = 0;
      ground.run(4, () => {
        slide = Math.max(slide, drift(car));
        return undefined;
      });
      slides[model] = slide;
    }
    const { hatchback = 0, saloon = 0, van = 0 } = seconds;
    expect(saloon).toBeGreaterThan(6);
    expect(hatchback).toBeGreaterThan(saloon + 1.5);
    expect(van).toBeGreaterThan(hatchback + 2);
    expect(van).toBeLessThan(20);
    // Only the rear-drive car hangs its tail out under power, and it can be held there.
    expect(slides.hatchback).toBeLessThan(15);
    expect(slides.van).toBeLessThan(15);
    expect(slides.saloon).toBeGreaterThan(20);
    expect(slides.saloon).toBeLessThan(75);
  });
});

describe('surfaces', () => {
  async function stoppingDistance(surface: string, roadGrip: number): Promise<number> {
    const { ground, car } = await moving('hatchback', 60 * KMH, surface);
    ground.fleet.roadGrip = roadGrip;
    const from = car.position.z;
    car.setControls(controls({ brake: 1 }));
    ground.run(20, () => car.speed > 0.1);
    return from - car.position.z;
  }

  it('take longer to stop on when wet or soft', async () => {
    const dry = await stoppingDistance('asphalt', 1);
    const wet = await stoppingDistance('asphalt', 0.7);
    const grass = await stoppingDistance('grass', 1);
    expect(wet).toBeGreaterThan(dry * 1.25);
    expect(grass).toBeGreaterThan(dry * 1.25);
    expect(await stoppingDistance('grass', 0.7)).toBeGreaterThan(grass * 1.3);
  });

  it('are reported for each wheel', async () => {
    const ground = await ProvingGround.create('paving');
    ground.box('grass', [10, 0.1, 100], [10, -0.05, 0]);
    ground.physics.step();
    const car = ground.fleet.spawn('hatchback', { x: 0, y: 0.05, z: 0 }, 0);
    ground.run(0.2);
    expect(car.wheels.map(({ surface }) => surface)).toEqual(['paving', 'grass', 'paving', 'grass']);
  });
});

describe('rough ground', () => {
  it('climbs a kerb at an angle and keeps going', async () => {
    for (const model of MODELS) {
      const { ground, car } = await moving(model, 30 * KMH);
      const z = car.position.z;
      ground.box('paving', [30, 0.12, 100], [35, 0, z - 100]);
      car.setControls(controls({ throttle: 0.4, steer: 0.4 }));
      let worst = 0;
      ground.run(4, () => {
        worst = Math.max(worst, lean(car));
        return car.position.x < 12;
      });
      expect(car.position.x, model).toBeGreaterThan(9);
      expect(car.speed, model).toBeGreaterThan(4);
      expect(worst, model).toBeLessThan(20);
    }
  });

  it('lands on its wheels after a drop', async () => {
    for (const model of MODELS) {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn(model, { x: 0, y: 1.5, z: 0 }, 0);
      let lowest = 1;
      ground.run(3, () => {
        lowest = Math.min(lowest, car.position.y);
        return undefined;
      });
      expect(lowest, model).toBeGreaterThan(-0.3);
      expect(lean(car), model).toBeLessThan(0.5);
      expect(Math.abs(car.position.y), model).toBeLessThan(0.02);
    }
  });

  it('can be tilted a little in the air, but not spun', async () => {
    const pitchAfter = async (throttle: number): Promise<number> => {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn('hatchback', { x: 0, y: 40, z: 0 }, 0);
      car.setControls(controls({ throttle: Math.max(0, throttle), brake: Math.max(0, -throttle) }));
      ground.run(1);
      return new Vector3(0, 0, -1).applyQuaternion(car.rotation).y;
    };
    const [down, level, up] = [await pitchAfter(1), await pitchAfter(0), await pitchAfter(-1)];
    expect(down).toBeLessThan(level - 0.1);
    expect(up).toBeGreaterThan(level + 0.1);
    expect(up - down).toBeLessThan(1);
  });
});

describe('following', () => {
  const SPEED = 14;

  /** Follows a road north at a steady speed. Returns the biggest departure from it in height and in one step. */
  function drive(ground: ProvingGround, car: RoadVehicle, seconds: number): { height: number; jump: number } {
    let z = car.position.z;
    const result = { height: 0, jump: 0 };
    for (let i = 0; i < seconds / FIXED_STEP; i++) {
      const before = car.position.z;
      z -= SPEED * FIXED_STEP;
      car.follow({ x: 0, y: 0, z }, { x: 0, y: 0, z: -1 });
      ground.run(FIXED_STEP);
      result.height = Math.max(result.height, Math.abs(car.position.y));
      result.jump = Math.max(result.jump, Math.abs(before - car.position.z - SPEED * FIXED_STEP));
    }
    return result;
  }

  it('turns into full physics at the same speed and height', async () => {
    for (const model of MODELS) {
      const ground = await ProvingGround.create();
      const car = ground.fleet.spawn(model, ORIGIN, 0);
      car.setKinematic(true);
      drive(ground, car, 2);
      expect(drive(ground, car, 1).jump, model).toBeLessThan(0.01);
      expect(car.speed).toBeCloseTo(SPEED, 1);
      car.setKinematic(false);
      car.setControls(controls({ throttle: 0.25 }));
      let [height, tilt, previous] = [0, 0, car.position.z];
      ground.run(1, () => {
        height = Math.max(height, Math.abs(car.position.y));
        tilt = Math.max(tilt, lean(car));
        expect(Math.abs(previous - car.position.z - SPEED * FIXED_STEP)).toBeLessThan(0.03);
        previous = car.position.z;
        return undefined;
      });
      expect(height, model).toBeLessThan(0.02);
      expect(tilt, model).toBeLessThan(1.5);
      expect(car.engine.gear, model).toBeGreaterThan(1);
    }
  });

  it('smooths away the difference when full physics ends', async () => {
    const { ground, car } = await moving('saloon', SPEED);
    car.setControls(controls({ throttle: 0.2, steer: 0.3 }));
    ground.run(0.3);
    const off = Math.abs(car.position.x);
    expect(off).toBeGreaterThan(0.05);
    car.setKinematic(true);
    let previous = car.position.x;
    let z = car.position.z;
    let sideways = 0;
    for (let i = 0; i < 120; i++) {
      z -= SPEED * FIXED_STEP;
      car.follow({ x: 0, y: 0, z }, { x: 0, y: 0, z: -1 });
      ground.run(FIXED_STEP);
      sideways = Math.max(sideways, Math.abs(car.position.x - previous));
      previous = car.position.x;
    }
    expect(sideways).toBeLessThan(0.1);
    expect(car.position.x).toBeCloseTo(0, 2);
    expect(lean(car)).toBeLessThan(0.01);
  });

  it('points up a slope', async () => {
    const ground = await ProvingGround.create();
    const car = ground.fleet.spawn('van', ORIGIN, 0);
    car.setKinematic(true);
    const forward = new Vector3(3, 1, -2).normalize();
    car.follow({ x: 9, y: 3, z: 100 }, forward);
    ground.run(FIXED_STEP);
    expect(new Vector3(0, 0, -1).applyQuaternion(car.rotation).distanceTo(forward)).toBeLessThan(1e-4);
    expect(new Vector3(1, 0, 0).applyQuaternion(car.rotation).y).toBeCloseTo(0, 4);
    expect(car.position.x).toBeCloseTo(9, 4);
  });
});

describe('speed', () => {
  it('steps 40 vehicles in full physics in under 4 ms', async () => {
    const ground = await ProvingGround.create();
    const cars = Array.from({ length: 40 }, (_, i) =>
      ground.fleet.spawn(MODELS[i % 3] ?? 'van', { x: (i % 8) * 14, y: 0, z: Math.floor(i / 8) * 16 }, 0));
    cars.forEach((car, i) => {
      car.setControls(controls({ throttle: 0.7, steer: Math.sin(i) }));
    });
    ground.run(3);
    const times: number[] = [];
    for (let i = 0; i < 300; i++) {
      const began = performance.now();
      ground.run(FIXED_STEP);
      times.push(performance.now() - began);
    }
    expect(cars.some(({ body }) => body.isSleeping())).toBe(false);
    // The middle one, because other tests run on the same processor.
    expect(times.sort((a, b) => a - b)[150]).toBeLessThan(4);
  });
});
