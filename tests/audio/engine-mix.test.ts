import { describe, expect, it } from 'vitest';
import { createEngineMix, cruisingRpm, LAYERS, mixEngine } from '../../src/audio/engine-mix.ts';

const REDLINE = 6500;
const at = (rpm: number, load: number, redline = REDLINE) => {
  const mix = createEngineMix();
  mixEngine(rpm, redline, load, mix);
  return { ...mix, layers: Object.fromEntries(LAYERS.map(({ sound }, i) => [sound, mix.volumes[i] ?? 0])) };
};

describe('mixEngine', () => {
  it('plays every layer that is heard at the speed that gives the pitch of the engine', () => {
    for (const rpm of [900, 2500, 6000]) {
      const { rates, volumes } = at(rpm, 1);
      LAYERS.forEach((layer, i) => { if ((volumes[i] ?? 0) > 0.001) expect((rates[i] ?? 0) * layer.rpm).toBeCloseTo(rpm, 0); });
    }
  });

  it('stretches no layer that is heard by more than a factor of about two', () => {
    for (let rpm = 750; rpm <= REDLINE; rpm += 50) {
      for (const load of [0, 0.5, 1]) {
        const { volumes, rates } = at(rpm, load);
        volumes.forEach((volume, i) => {
          if (volume > 0.3) expect(Math.abs(Math.log2(rates[i] ?? 0)), `${LAYERS[i]?.sound ?? ''} at ${String(rpm)} rpm`).toBeLessThan(1.1);
        });
      }
    }
  });

  it('has no hole and no jump between idle and the red line', () => {
    for (const load of [0, 1]) {
      let before: number | undefined;
      for (let rpm = 750; rpm <= REDLINE; rpm += 25) {
        const power = Math.sqrt(at(rpm, load).volumes.reduce((sum, volume) => sum + volume * volume, 0));
        expect(power).toBeGreaterThan(0.3);
        if (before !== undefined) expect(Math.abs(power - before)).toBeLessThan(0.06);
        before = power;
      }
    }
  });

  it('is louder and brighter with throttle, and hollow without', () => {
    const [pull, coast] = [at(4000, 1), at(4000, 0)];
    expect(pull.volume).toBeGreaterThan(coast.volume);
    expect(pull.cutoff).toBeGreaterThan(coast.cutoff);
    expect(pull.layers['engine-coast']).toBe(0);
    expect(coast.layers['engine-coast']).toBeGreaterThan(0.5);
  });

  it('gives only diesels their clatter', () => {
    expect(at(900, 0).layers['engine-diesel']).toBe(0);
    expect(at(900, 0, 4500).layers).toMatchObject({ 'engine-idle': 0, 'engine-diesel': 1 });
  });
});

describe('cruisingRpm', () => {
  it('stays between idle and the red line, and drops at a gear change', () => {
    let changes = 0;
    let before = 0;
    for (let speed = 0; speed < 60; speed += 0.1) {
      const rpm = cruisingRpm(speed, REDLINE);
      expect(rpm).toBeGreaterThanOrEqual(850);
      expect(rpm).toBeLessThanOrEqual(REDLINE);
      if (rpm < before) changes++;
      before = rpm;
    }
    expect(changes).toBe(4);
    expect(cruisingRpm(-3, REDLINE)).toBe(cruisingRpm(3, REDLINE));
  });
});
