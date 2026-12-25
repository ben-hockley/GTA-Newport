import { describe, expect, it } from 'vitest';
import { rush } from '../../../src/ai/traffic/demand.ts';
import { createDemand, createNetwork, createParking } from './town.ts';

const network = createNetwork();
const demand = createDemand(network);

describe('demand', () => {
  it('has a rush hour on the ring road', () => {
    for (const kind of ['motorway', 'trunk', 'primary']) {
      expect(rush(kind, 8)).toBeGreaterThan(1.5 * rush(kind, 11));
      expect(rush(kind, 17.5)).toBeGreaterThan(1.5 * rush(kind, 12));
      expect(rush(kind, 3)).toBeLessThan(0.15);
    }
    expect(rush('trunk', 24)).toBeCloseTo(rush('trunk', 0));
    expect(rush('trunk', -1)).toBeCloseTo(rush('trunk', 23));
  });

  it('puts cars only on lanes for cars', () => {
    expect(demand.starts.length).toBeGreaterThan(1000);
    for (const { track, s, busy } of demand.starts) {
      expect(track.isJunction || track.bus).toBe(false);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(track.length);
      expect(busy).toBeGreaterThanOrEqual(0);
    }
  });

  it('has its own mix in each district', () => {
    const kinds = (district: string): Set<string> => new Set(Array.from({ length: 200 }, (_, i) => demand.kindAt(district, i / 200)));
    expect([...kinds('docks')].sort()).not.toEqual([...kinds('celtic')].sort());
    expect(demand.kindAt('nowhere', 0.5)).toBe('small-car');
  });
});

describe('parking', () => {
  it('finds bays along a street, further on and never behind', () => {
    const parking = createParking(network);
    const streets = network.tracks.filter((track) => parking.find(track, 0));
    expect(streets.length).toBeGreaterThan(20);
    for (const track of streets) {
      const bay = parking.find(track, 0);
      expect(bay?.track).toBe(track);
      expect(parking.find(track, track.length)).toBeUndefined();
    }
  });
});
