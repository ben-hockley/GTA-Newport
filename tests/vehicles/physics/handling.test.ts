import { describe, expect, it } from 'vitest';
import { Drivetrain, engineTorque } from '../../../src/vehicles/physics/drivetrain.ts';
import { readControls } from '../../../src/vehicles/physics/driver.ts';
import { HANDLING, type Handling } from '../../../src/vehicles/physics/handling.ts';
import { gripCurve, surfaceGrip } from '../../../src/vehicles/physics/tyre.ts';
import { controls } from './proving-ground.ts';

const get = (model: string): Handling => {
  const handling = HANDLING.get(model);
  if (!handling) throw new Error(`no ${model}`);
  return handling;
};

describe.each([...HANDLING])('data/handling/%s.json', (_, handling) => {
  it('makes sense', () => {
    const { size, cabin, clearance, wheelbase, centreOfMass, engine, gearbox, track, frontDrive, brakes, shift = 0 } = handling;
    expect(cabin.base).toBeGreaterThan(clearance + 0.2);
    expect(cabin.base).toBeLessThan(size.height - 0.2);
    expect(shift - cabin.front).toBeLessThanOrEqual(size.length / 2);
    expect(cabin.rear - shift).toBeLessThanOrEqual(size.length / 2);
    expect(wheelbase).toBeLessThan(size.length);
    expect(Math.max(track.front, track.rear)).toBeLessThan(size.width);
    for (const share of [centreOfMass.frontShare, frontDrive, brakes.frontShare]) {
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
    const rpms = engine.torque.map(([rpm]) => rpm);
    expect(rpms).toEqual(rpms.toSorted((a, b) => a - b));
    expect(rpms.at(-1)).toBeGreaterThan(engine.redline);
    expect(gearbox.gears).toEqual(gearbox.gears.toSorted((a, b) => b - a));
  });
});

describe('tyres', () => {
  it('grip most at the best slip angle and keep some in a slide', () => {
    expect(gripCurve(0, 0.8)).toBe(0);
    expect(gripCurve(0.5, 0.8)).toBeGreaterThan(0.6);
    expect(gripCurve(1, 0.8)).toBe(1);
    expect(gripCurve(3, 0.8)).toBeLessThan(0.95);
    expect(gripCurve(50, 0.8)).toBeCloseTo(0.8, 2);
  });

  it('lose more on wet grass than on wet asphalt', () => {
    expect(surfaceGrip('asphalt', 1)).toBe(1);
    expect(surfaceGrip('grass', 0.7) / surfaceGrip('grass', 1)).toBeLessThan(surfaceGrip('asphalt', 0.7));
  });
});

describe('the engine and gearbox', () => {
  it('reads torque between the points of the curve', () => {
    expect(engineTorque([[1000, 100], [2000, 200]], 1500)).toBe(150);
    expect(engineTorque([[1000, 100], [2000, 200]], 0)).toBe(100);
    expect(engineTorque([[1000, 100], [2000, 200]], 9000)).toBe(200);
  });

  /** Gears used while the speed of the wheels goes from one value to another. */
  function gears(engine: Drivetrain, from: number, to: number, throttle: number): number[] {
    const used = [engine.gear];
    for (let i = 0; i <= 1200; i++) {
      const speed = from + ((to - from) * i) / 1200;
      engine.step(1 / 60, throttle, false, speed, speed, 1);
      if (engine.gear !== used.at(-1)) used.push(engine.gear);
    }
    return used;
  }

  it('goes up and down through the gears without hunting', () => {
    const engine = new Drivetrain(get('hatchback'));
    expect(gears(engine, 0, 160, 1)).toEqual([1, 2, 3, 4, 5]);
    expect(gears(engine, 160, 0, 0)).toEqual([5, 4, 3, 2, 1]);
    for (const speed of [20, 40, 60, 80, 100]) for (const throttle of [0, 0.5, 1]) {
      gears(engine, speed, speed, throttle);
      expect(gears(engine, speed, speed, throttle)).toHaveLength(1);
    }
  });

  it('does not pull while it changes gear, or with a dead engine', () => {
    const engine = new Drivetrain(get('saloon'));
    expect(engine.step(1 / 60, 1, false, 5, 5, 0)).toBeLessThanOrEqual(0);
    expect(engine.step(1 / 60, 1, false, 5, 5, 1)).toBeGreaterThan(500);
    expect(engine.step(1 / 60, 1, true, 0, 0, 1)).toBe(0);
    for (let i = 0; i < 30; i++) engine.step(1 / 60, 1, true, 0, 0, 1);
    expect(engine.step(1 / 60, 1, true, 0, 0, 1)).toBeLessThan(-500);
  });
});

describe('readControls', () => {
  const keys = (accelerate: number, brake: number) => ({ axis: (axis: string) => (axis === 'accelerate' ? accelerate : axis === 'brake' ? brake : 0), held: () => false });

  it('brakes when moving and reverses when not', () => {
    expect(readControls(keys(0, 1), 10, controls())).toMatchObject({ throttle: 0, brake: 1 });
    expect(readControls(keys(0, 1), 0, controls())).toMatchObject({ throttle: -1, brake: 0 });
    expect(readControls(keys(0, 1), -8, controls())).toMatchObject({ throttle: -1, brake: 0 });
    expect(readControls(keys(1, 1), 0, controls())).toMatchObject({ throttle: 1, brake: 1 });
    expect(readControls(keys(1, 0), -8, controls())).toMatchObject({ throttle: 1, brake: 0 });
  });
});
