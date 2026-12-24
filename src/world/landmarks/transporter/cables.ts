/**
 * The bridge's cables and rods as plain lines. Each is drawn as a strip that faces the camera: see `lines.ts`.
 * Everything here is in the bridge's own metres, or the gondola's for its ropes.
 */
import { CABIN, CHAMBERS, DECK, END, GIRDER, LONG, ROAD, ROPES, SOFFIT, TOP, TOWER, TROLLEY, WIDE } from './frame.ts';

export type Point = readonly [x: number, y: number, z: number];

export interface Line {
  readonly from: Point;
  readonly to: Point;
  /** Metres. */
  readonly width: number;
  readonly colour: 'steel' | 'rope';
}

const SADDLE = TOP + 0.9;
/** The lowest point of the main cables. */
const SAG = 57;
/** Boom's top, where hangers and stays are held. */
const HELD = 55.4;
/** Hangers carry the middle of the boom, and stays the rest up to the towers. */
const HUNG = 50;
const PIECES = 28;

/** Height of the main cables above a point of the boom. */
export const cableHeight = (x: number): number => SAG + (SADDLE - SAG) * (x / TOWER) ** 2;

/** Everything that stands still. */
export function bridgeLines(): Line[] {
  const lines: Line[] = [];
  const add = (from: Point, to: Point, width: number, colour: Line['colour'] = 'steel'): void => {
    lines.push({ from, to, width, colour });
  };
  for (const side of [-1, 1]) {
    // Two bundles of cables on each side, one above the other's shoulder.
    for (const [apart, drop] of [[0.32, 0], [-0.32, 0.18]] as const) {
      const z = side * 3.75 + apart;
      for (let i = 0; i < PIECES; i++) {
        const [a, b] = [(2 * i) / PIECES - 1, (2 * (i + 1)) / PIECES - 1].map((t) => t * TOWER) as [number, number];
        add([a, cableHeight(a) - drop, z], [b, cableHeight(b) - drop, z], 0.2);
      }
    }
    const z = side * GIRDER;
    for (let x = -HUNG; x <= HUNG; x += 4) add([x, cableHeight(x), side * 3.75], [x, HELD, z], 0.05);
    for (const end of [-1, 1]) {
      const top: Point = [end * TOWER, SADDLE, side * 3.75];
      // Stays fan out from the top of the tower to the boom, over the river and over the bank.
      for (let away = 10; away <= TOWER - HUNG + 2; away += 6.4) add([end * (TOWER - 1.6), SADDLE - 0.2, side * 3.75], [end * (TOWER - away), HELD, z], 0.075);
      for (const away of [8, 13.5, END - TOWER - 0.6]) add([end * (TOWER + 1.6), SADDLE - 0.2, side * 3.75], [end * (TOWER + away), HELD, z], 0.075);
      const [cx, cy, cz] = CHAMBERS[end < 0 ? 0 : 1];
      // The back stays, four together, held apart by a clamp half way down.
      const held: Point = [cx, cy, cz + side * 3.6];
      const at = (t: number, i: number): Point => {
        const [dy, dz] = [(i & 1 ? 0.3 : -0.3) * (t > 0 && t < 1 ? 1 : 0.55), (i & 2 ? 0.32 : -0.32) * (t > 0 && t < 1 ? 1 : 0.6)];
        const slack = 4 * t * (1 - t) * 1.6;
        return [top[0] + (held[0] - top[0]) * t, top[1] + (held[1] - top[1]) * t - slack + dy, top[2] + (held[2] - top[2]) * t + dz];
      };
      for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) add(at(k / 6, i), at((k + 1) / 6, i), 0.085);
      for (const t of [1 / 3, 2 / 3]) for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) add(at(t, i), at(t, j), 0.11);
      // From the end of the boom to the chamber, which holds it down.
      for (const shift of [-0.25, 0.25]) add([end * END, SOFFIT + 0.4, z + shift], [cx, cy - 0.6, cz + side * 3.6 + shift], 0.075);
    }
  }
  return lines;
}

/** What hangs between the trolley and the gondola, in the gondola's own metres. */
export function gondolaLines(): Line[] {
  const lines: Line[] = [];
  const high = SOFFIT - DECK - 1;
  for (const side of [-1, 1]) {
    for (const [i, x] of ROPES.entries()) {
      const even = (i / (ROPES.length - 1)) * 2 - 1;
      const top = side * GIRDER;
      const low = side * (WIDE - 0.05);
      // Steep ones carry the weight, and crossed ones keep the gondola from swinging.
      lines.push({ from: [even * (TROLLEY - 1), high, top], to: [x, 2.95, low], width: 0.042, colour: 'rope' });
      lines.push({ from: [even * 9, high, top], to: [x, 3.45, side * ROAD], width: 0.034, colour: 'rope' });
      lines.push({ from: [-even * (TROLLEY - 5), high, top], to: [x, 2.95, low], width: 0.034, colour: 'rope' });
    }
    // Across the road, high above the vehicles.
    for (const end of [-1, 1]) lines.push({ from: [end * (TROLLEY - 1), high, side * GIRDER], to: [end * (LONG - 0.45), 3.45, -side * ROAD], width: 0.03, colour: 'rope' });
  }
  // The rungs beside the driver's cabin go all the way up, with the electric cable.
  const [x, z] = CABIN;
  for (const dx of [-0.22, 0.22]) lines.push({ from: [x - 1.9 + dx, 3, z], to: [x - 1.9 + dx, high, z + 0.7], width: 0.035, colour: 'steel' });
  for (let y = 3.6; y < high; y += 1.2) {
    const at = z + (0.7 * (y - 3)) / (high - 3);
    lines.push({ from: [x - 2.12, y, at], to: [x - 1.68, y, at], width: 0.025, colour: 'steel' });
  }
  return lines;
}
