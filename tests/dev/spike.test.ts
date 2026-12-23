import { describe, expect, it } from 'vitest';
import cameras from '../../data/cameras.json' with { type: 'json' };
import { along, placeBuildings, placeCars, placeLamps, placePeople, seeded } from '../../src/dev/spike/city.ts';
import { parseOptions, RUNS } from '../../src/dev/spike/options.ts';
import { encodeChannel, encodeColour } from '../../src/dev/spike/textures.ts';

const route = cameras.routes.centre.points.map(({ position }) => [position[0] ?? 0, position[2] ?? 0] as const);

describe('options', () => {
  it('uses the first choice of each by default', () => {
    expect(parseOptions(new URLSearchParams())).toMatchObject({ resolution: '720', world: 'batched' });
  });

  it('refuses values that do not exist', () => {
    expect(() => parseOptions(new URLSearchParams('resolution=721'))).toThrow('No resolution "721"');
  });

  it('has a different set of options and name for every run, except the repeated baseline', () => {
    const sets = RUNS.map(({ changes }) => JSON.stringify(parseOptions(new URLSearchParams(changes))));
    expect(new Set(sets).size).toBe(RUNS.length - 1);
    expect(new Set(RUNS.map(({ name }) => name)).size).toBe(RUNS.length);
  });
});

describe('city', () => {
  it.each([600, 1800])('places %i buildings, none on the camera route', (count) => {
    const buildings = placeBuildings(count, route);
    expect(buildings).toHaveLength(count);
    for (const { x, z } of buildings) {
      for (const [px, pz] of route) expect(Math.hypot(x - px, z - pz)).toBeGreaterThan(9);
    }
  });

  it('has as many lamps, cars and people as asked for', () => {
    expect(placeLamps(200)).toHaveLength(200);
    expect(placeCars(150, seeded(1))).toHaveLength(150);
    expect(placePeople(80, seeded(1))).toHaveLength(80);
  });

  it('keeps movers inside the city in both directions', () => {
    for (const speed of [-12, 12]) {
      for (let seconds = 0; seconds < 200; seconds += 7) {
        const z = along({ x: 0, start: 300, speed }, seconds);
        expect(z).toBeGreaterThanOrEqual(-110);
        expect(z).toBeLessThan(370);
      }
    }
  });
});

describe('texture compression', () => {
  /** 4 x 4 pixels, dark on the left and light on the right. */
  const ramp = Uint8Array.from({ length: 64 }, (_, i) => (i % 4 === 3 ? 255 : ((i >> 2) % 4) * 80 + 8));

  it('brings back a channel closely', () => {
    const block = new Uint8Array(8);
    encodeChannel(ramp, 0, block, 0);
    const [high = 0, low = 0] = block;
    const bits = block.slice(2).reduceRight((sum, value) => (sum << 8n) | BigInt(value), 0n);
    for (let i = 0; i < 16; i++) {
      const index = Number((bits >> BigInt(i * 3)) & 7n);
      const share = index === 0 ? 0 : index === 1 ? 7 : index - 1;
      expect(Math.abs((high * (7 - share) + low * share) / 7 - (ramp[i * 4] ?? 0))).toBeLessThan(18);
    }
  });

  it('brings back colours closely', () => {
    const block = new Uint8Array(8);
    encodeColour(ramp, block, 0);
    const green = (at: number): number => ((((block[at + 1] ?? 0) << 8) | (block[at] ?? 0)) >> 5) & 63;
    const ends = [green(0), green(2)].map((value) => (value * 255) / 63);
    for (let i = 0; i < 16; i++) {
      const index = ((block[4 + (i >> 2)] ?? 0) >> ((i % 4) * 2)) & 3;
      const share = [0, 1, 1 / 3, 2 / 3][index] ?? 0;
      const value = (ends[0] ?? 0) * (1 - share) + (ends[1] ?? 0) * share;
      expect(Math.abs(value - (ramp[i * 4 + 1] ?? 0))).toBeLessThan(6);
    }
  });
});
