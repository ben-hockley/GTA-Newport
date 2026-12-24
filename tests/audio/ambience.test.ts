import { describe, expect, it } from 'vitest';
import { type Conditions, type Levels, levelsOf, type Place, trafficAt } from '../../src/audio/ambience.ts';
import { City, createNearest } from '../../src/audio/city.ts';
import { impactOf } from '../../src/audio/traffic.ts';

const city = new City();
const placeAt = (x: number, z: number): Place => ({ character: city.characterAt(x, z), roads: city.roadNoiseAt(x, z), river: city.riverFrom(x, z, createNearest()).distance });
const levels = (place: Place, conditions: Partial<Conditions> = {}, inside = 0, roof = 0): Levels =>
  levelsOf({ hours: 13, weather: 'clear', rain: 0, ...conditions }, place, inside, roof, { 'gulls': 0, 'crowd': 0, 'traffic': 0, 'wind': 0, 'rain': 0, 'rain-roof': 0 });

const [centre, docks, caerleon] = [placeAt(-70, 110), placeAt(-250, 1330), placeAt(540, -640)];

describe('City', () => {
  it('knows the river, its banks and the railway', () => {
    const near = createNearest();
    expect(city.riverFrom(105, 0, near).distance).toBe(0);
    // The river is 130 m wide here.
    expect(city.riverFrom(5, 0, near).distance).toBeGreaterThan(20);
    expect(near.distance).toBeLessThan(45);
    expect(city.railFrom(-190, -90, near).distance).toBeLessThan(60);
  });

  it('is loudest at the motorway', () => {
    expect(city.roadNoiseAt(0, -380)).toBeGreaterThan(city.roadNoiseAt(540, -640) * 1.5);
  });
});

describe('levelsOf', () => {
  it('sounds different in every district', () => {
    expect(levels(centre).crowd).toBeGreaterThan(0.1);
    expect(levels(docks).crowd).toBe(0);
    expect(levels(docks).gulls).toBeGreaterThan(levels(caerleon).gulls * 1.4);
    expect(levels(docks).wind).toBeGreaterThan(levels(centre).wind);
  });

  it('goes to sleep at night', () => {
    const [day, night] = [levels(centre), levels(centre, { hours: 3 })];
    for (const bed of ['crowd', 'gulls', 'traffic'] as const) expect(night[bed]).toBeLessThan(day[bed] * 0.5);
  });

  it('rains on the roof of a car, but not in a tunnel', () => {
    const rain = { rain: 1, weather: 'heavyRain' } as const;
    expect(levels(centre, rain)['rain-roof']).toBe(0);
    expect(levels(centre, rain, 1)['rain-roof']).toBeGreaterThan(0.3);
    expect(levels(centre, rain, 1, 1)['rain-roof']).toBe(0);
    expect(levels(centre, rain).crowd).toBeLessThan(levels(centre).crowd);
  });
});

describe('trafficAt', () => {
  it('has a rush hour in the morning and in the evening', () => {
    expect(trafficAt(8.3)).toBeGreaterThan(trafficAt(12));
    expect(trafficAt(17.2)).toBeGreaterThan(trafficAt(12));
    expect(trafficAt(3)).toBeLessThan(0.25);
  });
});

describe('impactOf', () => {
  it('ignores braking and kerbs, and grows with the crash', () => {
    // As hard as a car can brake, in one step.
    expect(impactOf(0, 0, 12 / 60)).toBe(0);
    expect(impactOf(0, 2, 0)).toBe(0);
    expect(impactOf(3, 0, 0)).toBeGreaterThan(0);
    expect(impactOf(12, 0, 0)).toBeGreaterThan(impactOf(6, 0, 0));
  });
});
