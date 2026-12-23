/** Where everything in the test city stands. No three.js here, so that it can be tested. */

export const STREET_PITCH = 30;
const BLOCK_PITCH = 96;
const HOUSE_WIDTH = 12;
const HOUSES_PER_BLOCK = 7;
/** From the middle of the street to the front walls. */
const FRONT = 6;
export const HOUSE_DEPTH = 9;
/** Middle of the benchmark's camera route. The city spreads out from here. */
const CENTRE = { x: 0, z: 130 };
/** The camera flies here, so there are no buildings. */
const CLEARANCE = 9;

export interface Place {
  x: number;
  z: number;
  /** About the y axis. At 0 the front faces -z. */
  turn: number;
}

/** mulberry32 */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Flat = readonly [x: number, z: number];

/** Distance from a point to the line from `a` to `b`. */
function distanceTo([x, z]: Flat, a: Flat, b: Flat): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : ((x - a[0]) * dx + (z - a[1]) * dz) / length;
  const near = Math.min(Math.max(t, 0), 1);
  return Math.hypot(x - a[0] - near * dx, z - a[1] - near * dz);
}

function nearest(places: Place[], count: number): Place[] {
  const far = ({ x, z }: Place): number => Math.hypot(x - CENTRE.x, z - CENTRE.z);
  if (places.length < count) throw new Error(`Only ${String(places.length)} places for ${String(count)}`);
  return places.sort((a, b) => far(a) - far(b)).slice(0, count);
}

/** Terraces on both sides of north-south streets, except across the camera's `route`. */
export function placeBuildings(count: number, route: readonly Flat[]): Place[] {
  const places: Place[] = [];
  for (let street = -16; street <= 16; street++) {
    for (let block = -6; block <= 8; block++) {
      for (let house = 0; house < HOUSES_PER_BLOCK; house++) {
        for (const side of [-1, 1]) {
          const x = street * STREET_PITCH + side * (FRONT + HOUSE_DEPTH / 2);
          const z = block * BLOCK_PITCH + FRONT + (house + 0.5) * HOUSE_WIDTH;
          const half = Math.hypot(HOUSE_WIDTH, HOUSE_DEPTH) / 2;
          const blocked = route.some((point, i) => {
            return distanceTo([x, z], point, route[i + 1] ?? point) < CLEARANCE + half;
          });
          // The front looks at the street: a quarter turn makes -z point to -x.
          if (!blocked) places.push({ x, z, turn: (side * Math.PI) / 2 });
        }
      }
    }
  }
  return nearest(places, count);
}

/** On alternate pavements, with the arm over the street. */
export function placeLamps(count: number): Place[] {
  const places: Place[] = [];
  for (let street = -8; street <= 8; street++) {
    for (let i = -14; i <= 24; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      places.push({ x: street * STREET_PITCH + side * 4.4, z: i * 24, turn: (side * Math.PI) / 2 });
    }
  }
  return nearest(places, count);
}

export interface Mover {
  x: number;
  /** Position along the street at the start. */
  start: number;
  /** Metres per second towards +z. */
  speed: number;
}

const FROM = -110;
const LENGTH = 480;

/** Where a mover is after `seconds`. It starts again at the other end of the street. */
export function along({ start, speed }: Mover, seconds: number): number {
  const place = (start + speed * seconds) % LENGTH;
  return FROM + (place + LENGTH) % LENGTH;
}

/** Evenly spaced in lanes, on the left as in Wales. Cars in one lane have the same speed. */
export function placeCars(count: number, random: () => number): Mover[] {
  const lanes = Array.from({ length: 22 }, (_, i) => {
    const direction = i % 2 === 0 ? 1 : -1;
    const street = Math.floor(i / 2) - 5;
    return {
      x: street * STREET_PITCH + direction * 2,
      speed: direction * (8 + random() * 6),
      offset: random() * LENGTH,
    };
  });
  const perLane = Math.ceil(count / lanes.length);
  return Array.from({ length: count }, (_, i) => {
    const lane = lanes[i % lanes.length];
    if (!lane) throw new Error('No lane');
    const start = lane.offset + (Math.floor(i / lanes.length) / perLane) * LENGTH;
    return { x: lane.x, start, speed: lane.speed };
  });
}

/** On the pavements near the camera's route. */
export function placePeople(count: number, random: () => number): Mover[] {
  return Array.from({ length: count }, () => {
    const street = Math.floor(random() * 7) - 3;
    const side = random() < 0.5 ? -1 : 1;
    return {
      x: street * STREET_PITCH + side * (4.9 + random() * 0.7),
      start: 90 + random() * 310,
      speed: (random() < 0.5 ? -1 : 1) * (1.1 + random() * 0.5),
    };
  });
}
