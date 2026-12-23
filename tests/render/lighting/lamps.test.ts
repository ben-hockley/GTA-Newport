import { PerspectiveCamera, type SpotLight } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { Lamps } from '../../../src/engine/lamps.ts';
import { LAMP_REACH, LampChoice } from '../../../src/render/lighting/lamp-choice.ts';
import { LampLights } from '../../../src/render/lighting/lamp-lights.ts';
import { PRESETS } from '../../../src/render/pipeline/quality.ts';

const eye = { x: 0, y: 0, z: 0 };

/** One lamp every 10 m along x. */
function row(count: number): Lamps {
  const lamps = new Lamps();
  for (let i = count; i > 0; i--) lamps.add({ position: [i * 10, 6, 0], colour: '#ffffff', candela: 10, range: 20 });
  return lamps;
}

describe('LampChoice', () => {
  it('takes the closest, and says how far they reach', () => {
    const choice = new LampChoice(3);
    choice.choose(row(8).all, eye, true);
    expect(choice.lamps.slice(0, choice.count).map((lamp) => lamp?.position.x)).toEqual([10, 20, 30]);
    // The first one left out is 40 m away.
    expect(choice.reach).toBeCloseTo(Math.hypot(40, 6));
  });

  it('lights nothing far away, switched off, or by day', () => {
    const lamps = row(30);
    const choice = new LampChoice(100);
    choice.choose(lamps.all, eye, true);
    expect(choice.count).toBeLessThan(30);
    expect(choice.reach).toBe(LAMP_REACH);
    for (const lamp of lamps.all) lamp.on = false;
    const headlight = lamps.add({ position: [5, 1, 0], colour: '#ffffff', candela: 10, range: 20, always: true });
    choice.choose(lamps.all, eye, true);
    expect(choice.count).toBe(1);
    for (const lamp of lamps.all) lamp.on = true;
    choice.choose(lamps.all, eye, false);
    expect(choice.lamps.slice(0, choice.count)).toEqual([headlight]);
  });
});

describe('LampLights', () => {
  const lit = (lights: LampLights): SpotLight[] => lights.object.children.filter((child): child is SpotLight => 'isSpotLight' in child && child.visible && (child as SpotLight).intensity > 0);

  it('lights the lamps at once when it gets dark', () => {
    const lights = new LampLights(PRESETS.medium);
    const camera = new PerspectiveCamera();
    const lamps = row(5);
    lights.update(lamps.all, camera, 0, 1 / 60);
    expect(lit(lights)).toHaveLength(0);
    lights.update(lamps.all, camera, 1, 1 / 60);
    expect(lit(lights).length).toBeGreaterThanOrEqual(5);
  });

  it('keeps the brightness of a lamp while its light moves to one with shadows', () => {
    const lights = new LampLights(PRESETS.medium);
    const camera = new PerspectiveCamera();
    const lamps = row(1);
    for (let i = 0; i < 60; i++) {
      lights.update(lamps.all, camera, 1, 1 / 60);
      expect(lit(lights).reduce((sum, { intensity }) => sum + intensity, 0)).toBeCloseTo(10);
    }
    expect(lit(lights).map(({ castShadow }) => castShadow)).toEqual([true]);
  });
});
